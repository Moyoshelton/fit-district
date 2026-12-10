import { NextResponse } from "next/server";
import { createAdminClient } from "../../../../../lib/supabase/admin";
import {
  classifyEcoCashOutcome,
  lookupEcoCashTransaction,
} from "../../../../../lib/payments/ecocash";
import { applyEcoCashOutcome } from "../../../../../lib/payments/ecocash-persistence";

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

    return NextResponse.json({ checked, succeeded, failed, stillPending });
  } catch {
    return NextResponse.json({ error: "Payment reconciliation is unavailable." }, { status: 503 });
  }
}
