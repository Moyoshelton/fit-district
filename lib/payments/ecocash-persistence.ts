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
  const now = new Date().toISOString();
  const update: Record<string, unknown> = {
    status:
      input.outcome === "succeeded"
        ? "succeeded"
        : input.outcome === "failed"
          ? "failed"
          : "processing",
    updated_at: now,
  };

  const ecoCashReference = getEcoCashReference(input.body);
  if (ecoCashReference) update.provider_reference = ecoCashReference;
  if (input.outcome === "succeeded") update.paid_at = now;

  const { error: paymentError } = await admin
    .from("payments")
    .update(update)
    .eq("id", input.paymentId);

  if (paymentError) throw new Error("Unable to update the payment record.");

  let orderConfirmed = false;
  if (input.outcome === "succeeded") {
    const { data, error: orderError } = await admin
      .from("orders")
      .update({ status: "confirmed", updated_at: now })
      .eq("id", input.orderId)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();

    if (orderError) throw new Error("Payment succeeded, but order confirmation needs reconciliation.");
    orderConfirmed = Boolean(data);

    if (!orderConfirmed) {
      const { data: existingOrder } = await admin
        .from("orders")
        .select("status")
        .eq("id", input.orderId)
        .maybeSingle();
      orderConfirmed = existingOrder?.status === "confirmed";
    }
  }

  await recordEcoCashEvent(admin, {
    paymentId: input.paymentId,
    correlator: input.correlator,
    eventType: input.eventType,
    body: input.body,
  });

  return { orderConfirmed, ecoCashReference };
}
