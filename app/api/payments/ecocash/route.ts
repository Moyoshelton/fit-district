import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "../../../../lib/supabase/server";
import { createAdminClient } from "../../../../lib/supabase/admin";
import {
  classifyEcoCashOutcome,
  initiateEcoCashCharge,
  normalizeEcoCashNumber,
  safeEcoCashResponse,
} from "../../../../lib/payments/ecocash";
import { applyEcoCashOutcome } from "../../../../lib/payments/ecocash-persistence";


type ChargeBody = {
  orderId?: unknown;
  phoneNumber?: unknown;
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

  let input: ChargeBody;
  try {
    input = (await request.json()) as ChargeBody;
  } catch {
    return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
  }

  if (typeof input.orderId !== "string" || typeof input.phoneNumber !== "string") {
    return NextResponse.json(
      { error: "orderId and phoneNumber are required." },
      { status: 400 },
    );
  }

  let endUserId: string;
  try {
    endUserId = normalizeEcoCashNumber(input.phoneNumber);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid EcoCash number." },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  const { data: order, error: orderError } = await admin
    .from("orders")
    .select("id, order_number, user_id, checkout_session_id, status, currency, total_cents")
    .eq("id", input.orderId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (orderError || !order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  if (!["pending", "confirmed"].includes(order.status)) {
    return NextResponse.json({ error: "This order is not payable." }, { status: 409 });
  }


  if (!order.checkout_session_id) {
    return NextResponse.json({ error: "This order has no active checkout session." }, { status: 409 });
  }

  if (order.status === "pending") {
    const { data: checkoutSession, error: checkoutSessionError } = await admin
      .from("checkout_sessions")
      .select("status, expires_at")
      .eq("id", order.checkout_session_id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (
      checkoutSessionError ||
      !checkoutSession ||
      checkoutSession.status !== "pending" ||
      !checkoutSession.expires_at ||
      new Date(checkoutSession.expires_at).getTime() <= Date.now()
    ) {
      return NextResponse.json(
        { error: "This checkout session has expired. Please create a new order." },
        { status: 409 },
      );
    }
  }
  if (order.currency !== "USD" || !Number.isSafeInteger(order.total_cents) || order.total_cents <= 0) {
    return NextResponse.json({ error: "This order has an unsupported payment amount or currency." }, { status: 400 });
  }

  const { data: previousPayments, error: previousError } = await admin
    .from("payments")
    .select("id, status, idempotency_key, provider_reference, created_at")
    .eq("order_id", order.id)
    .eq("provider", "ecocash_eip")
    .order("created_at", { ascending: false })
    .limit(20);

  if (previousError) {
    return NextResponse.json({ error: "Unable to inspect previous payment attempts." }, { status: 500 });
  }

  const previous = previousPayments?.[0];
  if (previous?.status === "succeeded") {
    return NextResponse.json({
      status: "succeeded",
      ecoCashReference: previous.provider_reference,
    });
  }
  if (order.status !== "pending") {
    return NextResponse.json({ error: "This order is already closed and has no successful EcoCash payment." }, { status: 409 });
  }
  if (previous && ["pending", "processing"].includes(previous.status)) {
    return NextResponse.json(
      { status: previous.status, message: "A payment attempt is already in progress. Verify its status before retrying." },
      { status: 202 },
    );
  }

  const oneHourAgo = Date.now() - 60 * 60 * 1000;
  const recentAttempts = (previousPayments ?? []).filter(
    (attempt) => new Date(attempt.created_at).getTime() >= oneHourAgo,
  ).length;

  if (recentAttempts >= 5) {
    return NextResponse.json(
      { error: "Too many payment attempts for this order. Please wait before trying again." },
      { status: 429 },
    );
  }

  // A deterministic per-order attempt key makes simultaneous checkout requests
  // collide on the existing unique payments.idempotency_key constraint. Only
  // one request can create and send a charge for a given attempt number.
  const { count: attemptCount, error: countError } = await admin
    .from("payments")
    .select("id", { count: "exact", head: true })
    .eq("order_id", order.id)
    .eq("provider", "ecocash_eip");

  if (countError) {
    return NextResponse.json({ error: "Unable to count previous payment attempts." }, { status: 500 });
  }

  const attemptKey = `ecocash:${order.id}:${(attemptCount ?? 0) + 1}`;
  const correlator = `FD${Date.now()}${randomBytes(4).toString("hex")}`;
  const referenceCode = `FD-${order.order_number}`;

  const { error: paymentMethodError } = await admin
    .from("orders")
    .update({ payment_method: "ecocash_eip" })
    .eq("id", order.id)
    .eq("user_id", user.id);
  if (paymentMethodError) {
    return NextResponse.json({ error: "Unable to prepare the payment method for this order." }, { status: 500 });
  }

  const { data: payment, error: paymentInsertError } = await admin
    .from("payments")
    .insert({
      order_id: order.id,
      provider: "ecocash_eip",
      amount_cents: order.total_cents,
      currency: order.currency,
      status: "pending",
      idempotency_key: attemptKey,
    })
    .select("id")
    .single();

  if (paymentInsertError || !payment) {
    return NextResponse.json(
      { error: "Another payment request may already be starting. Refresh and verify the order before retrying." },
      { status: 409 },
    );
  }

  const { error: eventError } = await admin.from("payment_events").insert({
    payment_id: payment.id,
    provider_event_id: `eip:charge-requested:${correlator}`,
    event_type: "charge_requested",
    payload: { endUserId, referenceCode, clientCorrelator: correlator },
  });

  if (eventError) {
    await admin.from("payments").update({ status: "failed" }).eq("id", payment.id);
    return NextResponse.json({ error: "Unable to prepare the payment request." }, { status: 500 });
  }

  let result;
  try {
    result = await initiateEcoCashCharge({
      clientCorrelator: correlator,
      referenceCode,
      endUserId,
      amountCents: order.total_cents,
      currency: "USD",
    });
  } catch {
    await admin.from("payments").update({ status: "processing" }).eq("id", payment.id);
    return NextResponse.json(
      {
        paymentId: payment.id,
        clientCorrelator: correlator,
        status: "processing",
        message: "EcoCash did not return a definitive response. Verify this transaction before attempting another charge.",
      },
      { status: 202 },
    );
  }

  const outcome = classifyEcoCashOutcome(result.httpStatus, result.body);

  try {
    await applyEcoCashOutcome(admin, {
      paymentId: payment.id,
      orderId: order.id,
      correlator,
      outcome,
      body: result.body,
      eventType: "charge_response",
    });
  } catch {
    return NextResponse.json(
      {
        paymentId: payment.id,
        clientCorrelator: correlator,
        status: "processing",
        message: "Payment response received. Reconcile the transaction before retrying.",
      },
      { status: 202 },
    );
  }

  const response = safeEcoCashResponse(result.body);
  return NextResponse.json(
    {
      paymentId: payment.id,
      clientCorrelator: correlator,
      status: outcome,
      ...response,
    },
    { status: outcome === "pending" ? 202 : outcome === "failed" ? 402 : 200 },
  );
}
