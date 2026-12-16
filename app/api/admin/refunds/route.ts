import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "../../../../lib/supabase/server";
import { createAdminClient } from "../../../../lib/supabase/admin";
import {
  classifyEcoCashRefundOutcome,
  initiateEcoCashRefund,
  normalizeEcoCashNumber,
  safeEcoCashResponse,
} from "../../../../lib/payments/ecocash";


type RefundRequest = {
  paymentId?: unknown;
  amountCents?: unknown;
  reason?: unknown;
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

  let input: RefundRequest;
  try {
    const raw = await request.text();
    if (raw.length > 8_192) {
      return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "A JSON object is required." }, { status: 400 });
    }
    input = parsed as RefundRequest;
  } catch {
    return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
  }

  if (
    typeof input.paymentId !== "string" ||
    !Number.isSafeInteger(input.amountCents) ||
    typeof input.amountCents !== "number" ||
    input.amountCents <= 0 ||
    typeof input.reason !== "string" ||
    input.reason.trim().length < 5 ||
    input.reason.trim().length > 500
  ) {
    return NextResponse.json(
      { error: "paymentId, a positive amountCents and a 5–500 character reason are required." },
      { status: 400 },
    );
  }

  try {
    const admin = createAdminClient();
    const { data: adminUser, error: adminError } = await admin
      .from("platform_admins")
      .select("id")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .maybeSingle();

    if (adminError || !adminUser) {
      return NextResponse.json({ error: "Platform administrator access required." }, { status: 403 });
    }

    const { data: payment, error: paymentError } = await admin
      .from("payments")
      .select("id, order_id, provider, amount_cents, currency, status, provider_reference")
      .eq("id", input.paymentId)
      .maybeSingle();

    if (paymentError || !payment) {
      return NextResponse.json({ error: "Payment not found." }, { status: 404 });
    }

    if (
      payment.provider !== "ecocash_eip" ||
      !["succeeded", "partially_refunded"].includes(payment.status) ||
      payment.currency !== "USD" ||
      !payment.provider_reference
    ) {
      return NextResponse.json({ error: "This payment is not eligible for an EcoCash refund." }, { status: 409 });
    }

    const { data: chargeEvent, error: chargeEventError } = await admin
      .from("payment_events")
      .select("payload")
      .eq("payment_id", payment.id)
      .eq("event_type", "charge_requested")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    const chargePayload = chargeEvent?.payload as Record<string, unknown> | null;
    const endUserRaw = typeof chargePayload?.endUserId === "string" ? chargePayload.endUserId : null;

    if (chargeEventError || !endUserRaw) {
      return NextResponse.json({ error: "Original EcoCash customer details are unavailable." }, { status: 409 });
    }

    let endUserId: string;
    try {
      endUserId = normalizeEcoCashNumber(endUserRaw);
    } catch {
      return NextResponse.json({ error: "Original EcoCash customer number is invalid." }, { status: 409 });
    }

    const correlator = `FDR${Date.now()}${randomBytes(4).toString("hex")}`;
    const { data: refundResult, error: refundInsertError } = await admin.rpc(
      "create_ecocash_refund_request",
      {
        p_payment_id: payment.id,
        p_amount_cents: input.amountCents,
        p_reason: input.reason.trim(),
        p_admin_user_id: user.id,
        p_end_user_id: endUserId,
        p_client_correlator: correlator,
      },
    );

    if (refundInsertError || !refundResult || typeof refundResult !== "object") {
      const code = refundInsertError?.code;
      const status =
        code === "42501" ? 403 :
        code === "40001" || code === "55000" || code === "22000" ? 409 :
        code === "22023" ? 400 : 500;
      return NextResponse.json(
        { error: status === 403 ? "Platform administrator access required." :
          status === 409 ? "The payment cannot be refunded in its current state or the refundable balance is reserved." :
          status === 400 ? "Refund details are invalid." :
          "Unable to create the refund request." },
        { status },
      );
    }

    const refundId = (refundResult as { refund_id?: unknown }).refund_id;
    const referenceCode = (refundResult as { reference_code?: unknown }).reference_code;
    if (typeof refundId !== "string" || typeof referenceCode !== "string") {
      return NextResponse.json({ error: "Refund request could not be identified." }, { status: 500 });
    }

    let result;
    try {
      result = await initiateEcoCashRefund({
        clientCorrelator: correlator,
        referenceCode,
        endUserId,
        originalEcoCashReference: payment.provider_reference,
        amountCents: input.amountCents,
        currency: "USD",
      });
    } catch {
      return NextResponse.json(
        { refundId: refundId, status: "pending", message: "EcoCash did not return a definitive refund result. Reconcile before retrying." },
        { status: 202 },
      );
    }

    const outcome = classifyEcoCashRefundOutcome(result.httpStatus, result.body);
    const safeResponse = safeEcoCashResponse(result.body);

    await admin.from("payment_events").upsert(
      {
        payment_id: payment.id,
        provider_event_id: `eip:refund-response:${refundId}:${safeResponse.responseCode ?? "unknown"}`,
        event_type: "refund_response",
        payload: safeResponse,
        processed_at: new Date().toISOString(),
      },
      { onConflict: "provider_event_id", ignoreDuplicates: true },
    );

    if (outcome === "succeeded") {
      const { error: finalizeError } = await admin.rpc("finalize_ecocash_refund", {
        p_refund_id: refundId,
        p_provider_reference: safeResponse.ecocashReference,
      });

      if (finalizeError) {
        return NextResponse.json(
          { refundId: refundId, status: "pending", message: "EcoCash refunded the payment, but local reconciliation is pending." },
          { status: 202 },
        );
      }
    } else if (outcome === "failed") {
      await admin.from("refunds").update({ status: "failed" }).eq("id", refundId);
    }

    if (outcome === "succeeded") {
      await admin.from("admin_audit_logs").insert({
        admin_user_id: user.id,
        action: "ecocash_refund_processed",
        entity_type: "refund",
        entity_id: refundId,
        new_values: {
          payment_id: payment.id,
          amount_cents: input.amountCents,
          provider_reference: safeResponse.ecocashReference,
        },
      });
    }

    return NextResponse.json(
      {
        refundId: refundId,
        status: outcome === "succeeded" ? "processed" : outcome === "failed" ? "failed" : "pending",
        ...safeResponse,
      },
      { status: outcome === "pending" ? 202 : outcome === "failed" ? 402 : 200 },
    );
  } catch {
    return NextResponse.json({ error: "Refund service is temporarily unavailable." }, { status: 503 });
  }
}

export async function GET() {
  const session = await createClient();
  const { data: { user }, error: authError } = await session.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: adminUser, error: adminError } = await admin
    .from("platform_admins")
    .select("id")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (adminError || !adminUser) {
    return NextResponse.json({ error: "Platform administrator access required." }, { status: 403 });
  }

  const { data: payments, error } = await admin
    .from("payments")
    .select("id,order_id,amount_cents,currency,status,provider_reference,created_at,orders(order_number),refunds(id,amount_cents,reason,status,provider_reference,created_at,processed_at)")
    .eq("provider", "ecocash_eip")
    .in("status", ["succeeded", "partially_refunded", "refunded"])
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json({ error: "Unable to load EcoCash payments and refunds." }, { status: 503 });
  }

  return NextResponse.json({ payments: payments ?? [] });
}
