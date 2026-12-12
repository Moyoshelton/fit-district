# Customer buying journey

## Customer flow

1. The public storefront loads published products from approved stores.
2. A customer opens a product's options. `GET /api/catalogue/products/:productId/variants` returns only active variants and their currently available stock (on-hand less reserved).
3. A customer selects an available size/colour and quantity. Only fixed-price USD products can be purchased. BWP and price-on-request products remain catalogue-only.
4. `POST /api/cart` stores product ID, variant ID and quantity against the authenticated customer's existing `carts` row. Prices are read from Supabase on every cart read; browser prices are never persisted as authoritative values. `GET /api/cart`, `PATCH /api/cart` and `DELETE /api/cart` load, update and remove the customer's own cart items.
5. A not-yet-authenticated customer selection is kept temporarily in local storage as a pending intent only. After sign-in or email confirmation it is posted to the authenticated cart API. It is not treated as a cart or price record.
6. `POST /api/checkout` receives shipping details and a stable `Idempotency-Key`. The server calls `create_order_from_cart`; the database calculates prices, delivery and totals, reserves inventory and writes order snapshots. The browser displays only the returned order totals.
7. `POST /api/payments/ecocash` receives only the order ID and Zimbabwean mobile number. The server reads the amount from the authenticated customer's order and calls EcoCash using server-only credentials. Ambiguous outcomes remain processing and cannot be charged again.
8. `POST /api/payments/ecocash/verify` performs provider lookup. The checkout UI only shows payment success after this verification returns `succeeded`. A previously recorded success that is not reconfirmed is held for reconciliation and is never made retryable.
9. `GET /api/orders/:orderId` returns an order only when its `user_id` matches the authenticated customer. The response excludes provider payloads, merchant credentials and provider correlators.

## API summary

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/catalogue/products/:productId/variants` | Public active variants and stock availability |
| GET | `/api/cart` | Authenticated customer's cart |
| POST | `/api/cart` | Add a product variant |
| PATCH | `/api/cart` | Set a cart item quantity |
| DELETE | `/api/cart?itemId=...` | Remove a cart item |
| POST | `/api/checkout` | Create an order from the server-side cart |
| POST | `/api/payments/ecocash` | Start an EcoCash attempt using server order amount |
| POST | `/api/payments/ecocash/verify` | Verify an EcoCash attempt with provider lookup |
| GET | `/api/orders/:orderId` | Customer-owned order status |

## Existing database dependencies

No migrations are applied by this feature branch. The implementation relies on the existing schema:

- `carts`: one row per `auth.users.id`, currency constrained to USD.
- `cart_items`: cart/product/variant IDs and quantity, unique `(cart_id, variant_id)`.
- `products`, `seller_stores`, `product_variants`, `inventory`, `product_images`: published catalogue, approved seller, active variant, stock and image snapshots.
- `checkout_sessions`: idempotency key, USD totals, expiry and checkout status.
- `orders`, `order_items`, `seller_orders`, `seller_order_items`: customer order, immutable line snapshots and seller fulfilment split.
- `payments`, `payment_events`: EcoCash attempt status, unique idempotency key, correlator event and safe provider outcome record.
- `inventory_movements`: reservation, sale and release ledger entries.

The ordered migration chain must be reconciled before final database validation. Required RPCs include:

- `public.create_order_from_cart(uuid, jsonb, integer, text)` — creates an idempotent order, snapshots prices, reserves inventory and empties the cart.
- `public.finalize_paid_ecocash_order(uuid, uuid, text)` — atomically marks payment/order successful and converts reserved inventory into a sale.
- `public.release_expired_checkout_reservations()` — releases reservations for expired unpaid checkouts.
- `public.guard_cart_item_purchasable()` and `public.guard_order_item_purchasable()` — database-level guards for fixed-price USD products and valid published variants, supplied by the seller catalogue migration.

Refund-only dependencies in the same checkout/payment migration are `public.create_ecocash_refund_request(...)` and `public.finalize_ecocash_refund(...)`; they are not called by the customer purchase UI.

The current live Supabase project was previously inspected read-only and does not have the checkout/payment RPCs. Its migration history has baseline version `20261210220610`, but the SQL source for that baseline is not in this repository. Do not apply the incremental migrations until the baseline source and ordered migration history are reconciled.

## Payment and rollout limitations

- No real EcoCash charge or provider lookup was executed during code validation.
- Production merchant credentials, merchant onboarding and provider approval have not been verified. The presence of server-side environment variable names does not establish production readiness.
- If the charge response is ambiguous, the payment remains pending and the UI blocks another charge until verification produces a definitive failed state.
- A prior successful database payment that receives a contradictory provider lookup remains locked for reconciliation; the UI must not permit a second charge.
- Delivery pricing still depends on the existing server environment variable `FIT_DISTRICT_DELIVERY_FEE_CENTS`; it must be configured before checkout can create orders.
- Full RLS, inventory, idempotency and payment lifecycle integration tests remain a final milestone. No live database tests or schema changes are part of this sprint.

## Customer order history
## Customer order history

- `GET /api/account/orders` returns the latest 50 orders for the authenticated customer only, including order totals, order state and the latest payment state.
- `/account/orders` provides the customer order-history screen and links to the existing order detail / payment recovery page.
- The order-history API is read-only and does not create orders, initiate charges or modify payment state.
