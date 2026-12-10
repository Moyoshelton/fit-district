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

export const runtime = "nodejs";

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

    const { data: existingRefunds, error: refundsError } = await admin
      .from("refunds")
      .select("id, amount_cents, status")
      .eq("payment_id", payment.id)
      .in("status", ["pending", "approved", "processed"]);

    if (refundsError) {
      return NextResponse.json({ error: "Unable to inspect previous refunds." }, { status: 500 });
    }

    if ((existingRefunds ?? []).some((refund) => ["pending", "approved"].includes(refund.status))) {
      return NextResponse.json(
        { error: "A refund is already awaiting confirmation for this payment." },
        { status: 409 },
      );
    }

    const alreadyRefunded = (existingRefunds ?? [])
      .filter((refund) => refund.status === "processed")
      .reduce((total, refund) => total + refund.amount_cents, 0);
    const remaining = payment.amount_cents - alreadyRefunded;

    if (input.amountCents > remaining) {
      return NextResponse.json(
        { error: "The requested refund exceeds the remaining refundable balance.", remainingCents: remaining },
        { status: 409 },
      );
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

    const { data: refund, error: refundInsertError } = await admin
      .from("refunds")
      .insert({
        payment_id: payment.id,
        amount_cents: input.amountCents,
        reason: input.reason.trim(),
        status: "pending",
      })
      .select("id")
      .single();

    if (refundInsertError || !refund) {
      return NextResponse.json({ error: "Unable to create the refund request." }, { status: 500 });
    }

    const correlator = `FDR${Date.now()}${randomBytes(4).toString("hex")}`;
    const referenceCode = `FD-REF-${refund.id.slice(0, 8).toUpperCase()}`;

    const { error: eventError } = await admin.from("payment_events").insert({
      payment_id: payment.id,
      provider_event_id: `eip:refund-requested:${refund.id}`,
      event_type: "refund_requested",
      payload: {
        refundId: refund.id,
        clientCorrelator: correlator,
        endUserId,
        originalEcoCashReference: payment.provider_reference,
        referenceCode,
      },
    });

    if (eventError) {
      await admin.from("refunds").update({ status: "failed" }).eq("id", refund.id);
      return NextResponse.json({ error: "Unable to prepare the EcoCash refund request." }, { status: 500 });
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
        { refundId: refund.id, status: "pending", message: "EcoCash did not return a definitive refund result. Reconcile before retrying." },
        { status: 202 },
      );
    }

    const outcome = classifyEcoCashRefundOutcome(result.httpStatus, result.body);
    const safeResponse = safeEcoCashResponse(result.body);

    await admin.from("payment_events").upsert(
      {
        payment_id: payment.id,
        provider_event_id: `eip:refund-response:${refund.id}:${safeResponse.responseCode ?? "unknown"}`,
        event_type: "refund_response",
        payload: safeResponse,
        processed_at: new Date().toISOString(),
      },
      { onConflict: "provider_event_id", ignoreDuplicates: true },
    );

    if (outcome === "succeeded") {
      const { error: finalizeError } = await admin.rpc("finalize_ecocash_refund", {
        p_refund_id: refund.id,
        p_provider_reference: safeResponse.ecocashReference,
      });

      if (finalizeError) {
        return NextResponse.json(
          { refundId: refund.id, status: "pending", message: "EcoCash refunded the payment, but local reconciliation is pending." },
          { status: 202 },
        );
      }
    } else if (outcome === "failed") {
      await admin.from("refunds").update({ status: "failed" }).eq("id", refund.id);
    }

    if (outcome === "succeeded") {
      await admin.from("admin_audit_logs").insert({
        admin_user_id: user.id,
        action: "ecocash_refund_processed",
        entity_type: "refund",
        entity_id: refund.id,
        new_values: {
          payment_id: payment.id,
          amount_cents: input.amountCents,
          provider_reference: safeResponse.ecocashReference,
        },
      });
    }

    return NextResponse.json(
      {
        refundId: refund.id,
        status: outcome === "succeeded" ? "processed" : outcome === "failed" ? "failed" : "pending",
        ...safeResponse,
      },
      { status: outcome === "pending" ? 202 : outcome === "failed" ? 402 : 200 },
    );
  } catch {
    return NextResponse.json({ error: "Refund service is temporarily unavailable." }, { status: 503 });
  }
}
