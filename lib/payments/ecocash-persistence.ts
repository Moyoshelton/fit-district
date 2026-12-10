import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getEcoCashReference,
  safeEcoCashResponse,
  type EcoCashOutcome,
} from "./ecocash";

export async function recordEcoCashEvent(
  admin: SupabaseClient,
  input: {
    paymentId: string;
    correlator: string;
    eventType: string;
    body: Record<string, unknown>;
  },
) {
  const response = safeEcoCashResponse(input.body);
  const eventKey = [
    "eip",
    input.correlator,
    input.eventType,
    response.transactionOperationStatus ?? "unknown",
    response.responseCode ?? "none",
  ].join(":");

  const { error } = await admin.from("payment_events").upsert(
    {
      payment_id: input.paymentId,
      provider_event_id: eventKey,
      event_type: input.eventType,
      payload: response,
      processed_at: new Date().toISOString(),
    },
    { onConflict: "provider_event_id", ignoreDuplicates: true },
  );

  if (error) throw new Error("Unable to record the EcoCash payment event.");
}

export async function applyEcoCashOutcome(
  admin: SupabaseClient,
  input: {
    paymentId: string;
    orderId: string;
    correlator: string;
    outcome: EcoCashOutcome;
    body: Record<string, unknown>;
    eventType: string;
  },
) {
  const ecoCashReference = getEcoCashReference(input.body);

  if (input.outcome === "succeeded") {
    if (!ecoCashReference) {
      throw new Error("EcoCash success response did not include a transaction reference.");
    }

    const { error } = await admin.rpc("finalize_paid_ecocash_order", {
      p_payment_id: input.paymentId,
      p_order_id: input.orderId,
      p_provider_reference: ecoCashReference,
    });

    if (error) {
      throw new Error("Unable to atomically finalise the paid order.");
    }
  } else {
    const { error } = await admin
      .from("payments")
      .update({
        status: input.outcome === "failed" ? "failed" : "processing",
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.paymentId)
      .in("status", ["pending", "processing"]);

    if (error) throw new Error("Unable to update the payment record.");
  }

  await recordEcoCashEvent(admin, {
    paymentId: input.paymentId,
    correlator: input.correlator,
    eventType: input.eventType,
    body: input.body,
  });

  return { orderConfirmed: input.outcome === "succeeded", ecoCashReference };
}
