import { NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase/server";
import { createAdminClient } from "../../../lib/supabase/admin";
import { isValidCheckoutIdempotencyKey } from "../../../lib/cart/validation";


type ShippingAddress = {
  full_name?: unknown;
  phone?: unknown;
  address_line1?: unknown;
  address_line2?: unknown;
  city?: unknown;
  province?: unknown;
  postal_code?: unknown;
  country?: unknown;
};

function clean(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

export async function POST(request: Request) {
  const session = await createClient();
  const {
    data: { user },
    error: authError,
  } = await session.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const idempotencyKey = request.headers.get("idempotency-key")?.trim() ?? "";
  if (!isValidCheckoutIdempotencyKey(idempotencyKey)) {
    return NextResponse.json(
      { error: "A valid Idempotency-Key header (16–128 characters) is required." },
      { status: 400 },
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 16_384) {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  }

  let body: { shippingAddress?: ShippingAddress };
  try {
    const raw = await request.text();
    if (raw.length > 16_384) {
      return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "A JSON object is required." }, { status: 400 });
    }
    body = parsed as { shippingAddress?: ShippingAddress };
  } catch {
    return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
  }

  const input = body.shippingAddress ?? {};
  const shippingAddress = {
    full_name: clean(input.full_name, 120),
    phone: clean(input.phone, 32),
    address_line1: clean(input.address_line1, 180),
    address_line2: clean(input.address_line2, 180),
    city: clean(input.city, 100),
    province: clean(input.province, 100),
    postal_code: clean(input.postal_code, 24),
    country: clean(input.country, 80),
  };

  if (
    shippingAddress.full_name.length < 2 ||
    shippingAddress.phone.length < 7 ||
    shippingAddress.address_line1.length < 4 ||
    shippingAddress.city.length < 2 ||
    shippingAddress.country.length < 2
  ) {
    return NextResponse.json(
      { error: "Please provide a complete shipping name, phone, street address, city and country." },
      { status: 400 },
    );
  }

  // Beta orders do not collect delivery payment online. When no delivery
  // fee is configured, keep it out of the order total and confirm it with the seller.
  const deliveryFeeSetting = process.env.FIT_DISTRICT_DELIVERY_FEE_CENTS?.trim();
  const deliveryFee = deliveryFeeSetting ? Number(deliveryFeeSetting) : 0;
  if (!Number.isSafeInteger(deliveryFee) || deliveryFee < 0 || deliveryFee > 2_147_483_647) {
    return NextResponse.json(
      { error: "Checkout is temporarily unavailable because delivery pricing is not configured." },
      { status: 503 },
    );
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("create_order_from_cart", {
      p_user_id: user.id,
      p_shipping_address: shippingAddress,
      p_delivery_cents: deliveryFee,
      p_idempotency_key: idempotencyKey,
    });

    if (error || !data || typeof data !== "object") {
      const code = error?.code;
      const status =
        code === "P0002" ? 409 :
        code === "P0001" ? 409 :
        code === "22023" ? 400 :
        code === "40001" ? 409 : 500;

      return NextResponse.json(
        {
          error:
            code === "P0002" ? "Your shopping bag is empty or unavailable." :
            code === "P0001" ? "One or more items no longer have enough stock." :
            code === "22023" ? "Checkout details are invalid." :
            code === "40001" ? "This checkout is already being processed. Retry with the same idempotency key." :
            "We could not create your order. Please try again.",
        },
        { status },
      );
    }

    return NextResponse.json(data, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Checkout is temporarily unavailable. Please try again." },
      { status: 503 },
    );
  }
}
