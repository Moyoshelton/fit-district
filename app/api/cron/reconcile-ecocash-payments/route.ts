import { NextResponse } from "next/server";
import { createAdminClient } from "../../../../lib/supabase/admin";
import {
  classifyEcoCashOutcome,
  classifyEcoCashRefundOutcome,
  lookupEcoCashTransaction,
} from "../../../../lib/payments/ecocash";
import { applyEcoCashOutcome } from "../../../../lib/payments/ecocash-persistence";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const cutoff = new Date(Date.now() - 60_000).toISOString();
    const { data: payments, error } = await admin
      .from("payments")
      .select("id, order_id, idempotency_key, created_at")
      .eq("provider", "ecocash_eip")
      .in("status", ["pending", "processing"])
      .lt("created_at", cutoff)
      .order("created_at", { ascending: true })
      .limit(20);

    if (error) {
      return NextResponse.json({ error: "Unable to load pending payments." }, { status: 503 });
    }

    let checked = 0;
    let succeeded = 0;
    let failed = 0;
    let stillPending = 0;

    for (const payment of payments ?? []) {
      const { data: requestEvent, error: eventError } = await admin
        .from("payment_events")
        .select("payload")
        .eq("payment_id", payment.id)
        .eq("event_type", "charge_requested")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();

      const payload = requestEvent?.payload as Record<string, unknown> | null;
      const endUserId = typeof payload?.endUserId === "string" ? payload.endUserId : null;
      const correlator =
        typeof payload?.clientCorrelator === "string" ? payload.clientCorrelator : null;

      if (eventError || !endUserId || !correlator || !payment.order_id) {
        continue;
      }

      try {
        const result = await lookupEcoCashTransaction({
          endUserId,
          clientCorrelator: correlator,
        });
        const outcome = classifyEcoCashOutcome(result.httpStatus, result.body);

        await applyEcoCashOutcome(admin, {
          paymentId: payment.id,
          orderId: payment.order_id,
          correlator,
          outcome,
          body: result.body,
          eventType: "scheduled_transaction_lookup",
        });

        checked += 1;
        if (outcome === "succeeded") succeeded += 1;
        else if (outcome === "failed") failed += 1;
        else stillPending += 1;
      } catch {
        // Keep unresolved attempts in processing for a later reconciliation run.
        continue;
      }
    }

    const { data: pendingRefunds, error: pendingRefundError } = await admin
      .from("refunds")
      .select("id, payment_id, created_at")
      .eq("status", "pending")
      .lt("created_at", cutoff)
      .order("created_at", { ascending: true })
      .limit(20);

    let refundsChecked = 0;
    let refundsProcessed = 0;
    let refundsFailed = 0;

    if (!pendingRefundError) {
      for (const refund of pendingRefunds ?? []) {
        const { data: refundEvent, error: refundEventError } = await admin
          .from("payment_events")
          .select("payload")
          .eq("payment_id", refund.payment_id)
          .eq("event_type", "refund_requested")
          .order("created_at", { ascending: false })
          .limit(20);

        const requestPayloads = (refundEvent ?? [])
          .map((event) => event.payload as Record<string, unknown>)
          .filter((payload) => payload?.refundId === refund.id);
        const payload = requestPayloads[0];
        const endUserId = typeof payload?.endUserId === "string" ? payload.endUserId : null;
        const correlator =
          typeof payload?.clientCorrelator === "string" ? payload.clientCorrelator : null;

        if (refundEventError || !endUserId || !correlator) continue;

        try {
          const result = await lookupEcoCashTransaction({
            endUserId,
            clientCorrelator: correlator,
          });
          const outcome = classifyEcoCashRefundOutcome(result.httpStatus, result.body);
          const response = {
            transactionOperationStatus:
              typeof result.body.transactionOperationStatus === "string"
                ? result.body.transactionOperationStatus
                : null,
            responseCode:
              typeof result.body.responseCode === "string" || typeof result.body.responseCode === "number"
                ? String(result.body.responseCode)
                : null,
            ecocashReference:
              typeof result.body.ecocashReference === "string"
                ? result.body.ecocashReference
                : null,
            statusMessage:
              typeof result.body.statusMessage === "string"
                ? result.body.statusMessage
                : null,
          };

          await admin.from("payment_events").upsert(
            {
              payment_id: refund.payment_id,
              provider_event_id: `eip:refund-lookup:${refund.id}:${response.responseCode ?? "unknown"}`,
              event_type: "refund_lookup",
              payload: response,
              processed_at: new Date().toISOString(),
            },
            { onConflict: "provider_event_id", ignoreDuplicates: true },
          );

          if (outcome === "succeeded" && response.ecocashReference) {
            const { error: finalizeError } = await admin.rpc("finalize_ecocash_refund", {
              p_refund_id: refund.id,
              p_provider_reference: response.ecocashReference,
            });
            if (finalizeError) continue;
            refundsProcessed += 1;
          } else if (outcome === "failed") {
            await admin.from("refunds").update({ status: "failed" }).eq("id", refund.id);
            refundsFailed += 1;
          }

          refundsChecked += 1;
        } catch {
          continue;
        }
      }
    }

    return NextResponse.json({
      checked,
      succeeded,
      failed,
      stillPending,
      refundsChecked,
      refundsProcessed,
      refundsFailed,
    });
  } catch {
    return NextResponse.json({ error: "Payment reconciliation is unavailable." }, { status: 503 });
  }
}
