import { NextResponse } from "next/server";
import { createClient } from "../../../../../lib/supabase/server";
import { createAdminClient } from "../../../../../lib/supabase/admin";
import {
  classifyEcoCashOutcome,
  lookupEcoCashTransaction,
  safeEcoCashResponse,
} from "../../../../../lib/payments/ecocash";
import { applyEcoCashOutcome } from "../../../../../lib/payments/ecocash-persistence";


type VerifyBody = {
  orderId?: unknown;
};

export async function POST(request: Request) {
  const session = await createClient();
  const {
    data: { user },
    error: authError,
  } = await session.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let input: VerifyBody;
  try {
    input = (await request.json()) as VerifyBody;
  } catch {
    return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
  }

  if (typeof input.orderId !== "string") {
    return NextResponse.json({ error: "orderId is required." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: order, error: orderError } = await admin
    .from("orders")
    .select("id, user_id, status")
    .eq("id", input.orderId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (orderError || !order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  const { data: payments, error: paymentError } = await admin
    .from("payments")
    .select("id, status, idempotency_key, provider_reference")
    .eq("order_id", order.id)
    .eq("provider", "ecocash_eip")
    .order("created_at", { ascending: false })
    .limit(1);

  if (paymentError) {
    return NextResponse.json({ error: "Unable to load the payment attempt." }, { status: 500 });
  }
  if (!payments?.[0]) {
    // No payment row is written until before the provider call, so this order
    // has no outstanding EcoCash charge and can safely be retried.
    return NextResponse.json(
      { status: "failed", message: "No EcoCash charge was started for this order. You may try again." },
      { status: 404 },
    );
  }

  const payment = payments[0];
  const wasPreviouslySucceeded = payment.status === "succeeded";
  if (["failed", "cancelled", "partially_refunded", "refunded"].includes(payment.status)) {
    return NextResponse.json({ status: payment.status, orderStatus: order.status });
  }

  const { data: requestEvent, error: eventReadError } = await admin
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

  if (eventReadError || !endUserId || !correlator) {
    return NextResponse.json({ error: "Payment verification details are unavailable." }, { status: 500 });
  }

  let result;
  try {
    result = await lookupEcoCashTransaction({
      endUserId,
      clientCorrelator: correlator,
    });
  } catch {
    return NextResponse.json(
      { status: "processing", message: "EcoCash could not be reached. Try verification again shortly." },
      { status: 202 },
    );
  }

  const outcome = classifyEcoCashOutcome(result.httpStatus, result.body);

  // A previously successful charge is never made retryable by a contradictory
  // or unavailable lookup response. Keep it unresolved until provider lookup
  // confirms success; never downgrade it or invite a duplicate charge.
  if (wasPreviouslySucceeded && outcome !== "succeeded") {
    return NextResponse.json(
      { status: "processing", message: "EcoCash has not reconfirmed the recorded success. This payment is held for reconciliation; do not start another charge." },
      { status: 202 },
    );
  }

  try {
    await applyEcoCashOutcome(admin, {
      paymentId: payment.id,
      orderId: order.id,
      correlator,
      outcome,
      body: result.body,
      eventType: "transaction_lookup",
    });
  } catch {
    return NextResponse.json(
      { status: "processing", message: "The result was received but could not be saved. Retry verification." },
      { status: 202 },
    );
  }

  const response = safeEcoCashResponse(result.body);
  return NextResponse.json(
    { status: outcome, ...response },
    { status: outcome === "pending" ? 202 : outcome === "failed" ? 402 : 200 },
  );
}
