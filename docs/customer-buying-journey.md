# Customer buying journey — beta

## Customer flow

1. The public storefront loads published products from approved stores.
2. A customer opens a product's options. `GET /api/catalogue/products/:productId/variants` returns active variants and available stock (on-hand less reserved).
3. Only fixed-price USD products can be purchased. BWP and price-on-request products remain catalogue-only.
4. `POST /api/cart` stores product ID, variant ID and quantity against the authenticated customer's cart. Prices are re-read from Supabase; browser prices are never authoritative. `GET /api/cart`, `PATCH /api/cart` and `DELETE /api/cart` operate on the customer's own items.
5. An unauthenticated selection is kept temporarily as a pending intent only. After sign-in or email confirmation it is posted to the authenticated cart API.
6. `POST /api/checkout` receives shipping details and a stable `Idempotency-Key`. The authenticated server session calls `create_order_from_cart`; the database verifies `auth.uid() = p_user_id`, calculates product totals, applies any configured delivery fee, reserves stock and creates customer/seller order records. Checkout does not require a service-role key.
7. **Beta payment mode:** online payment is deferred. An order is recorded as `offline_beta`; the customer arranges payment and any unconfigured delivery fee directly with the seller. No payment is collected by FIT DISTRICT at checkout.
8. A seller can accept a pending beta order, ship it, mark it delivered, or decline it. Delivery converts reserved stock into a sale; declining a pending order releases its stock reservation.
9. `GET /api/orders/:orderId` returns an order only when its `user_id` matches the authenticated customer. The response excludes provider payloads, merchant credentials and provider correlators.

## API summary

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/catalogue/products/:productId/variants` | Public active variants and stock |
| GET | `/api/cart` | Authenticated customer's cart |
| POST | `/api/cart` | Add a product variant |
| PATCH | `/api/cart` | Set cart item quantity |
| DELETE | `/api/cart?itemId=...` | Remove a cart item |
| POST | `/api/checkout` | Create an offline beta order from the server-side cart |
| GET | `/api/orders/:orderId` | Customer-owned order status |
| PATCH | `/api/seller/orders/:sellerOrderId/fulfilment` | Seller accept, ship, deliver or decline |

EcoCash charge and verification routes remain in the repository for a later payment phase. The beta checkout UI does not expose them. The EcoCash payment-method field is set only when a payment attempt is actually initiated.

## Live database rollout

The existing Supabase database was inspected before migration. It contained the established marketplace schema and existing seller/store records; it was not reset or recreated. The baseline migration `20261210220610` remains the pre-existing foundation (its original SQL source is not in this repository).

The following additive migrations were applied to the existing project and recorded in migration history:

- `enforce_product_review_workflow`
- `transactional_checkout_and_inventory`
- `seller_catalogue_pricing_backend`
- `seller_operations_and_finance`
- `beta_offline_order_flow`
- `fix_offline_beta_inventory_fulfilment`
- `authenticated_checkout_rpc`
- `validate_marketplace_constraints`
- `authenticated_checkout_rpc`

The scheduled reliability-worker migration was intentionally not applied. It schedules payment reconciliation, which is outside the beta payment scope. Offline beta orders are excluded from expired-payment reservation release; sellers release stock by declining a pending order.

## Security and verification

- RLS remains enabled on public tables. Administrative tables with no user-facing policies remain closed to browser roles.
- Product creation is scoped to an approved seller membership. A cross-store product-write smoke test was denied.
- A synthetic transaction verified product/variant creation, USD checkout, idempotent order replay, stock reservation and cart clearing. The transaction was rolled back.
- Synthetic transactions verified BWP and price-on-request products can be listed but cannot be added to a purchase cart. They were rolled back.
- A synthetic transaction verified offline order creation, seller acceptance without gateway payment, stock consumption on delivery and stock release on seller decline. It was rolled back.
- A separate RLS test confirmed a different customer cannot read another customer's order. The transaction was rolled back.
- No live customer order, payment, test product or inventory movement was left behind by these smoke tests.

## Outstanding release setup

- There are currently **zero active rows in `platform_admins`** and no account with an `admin` role in `user_roles`. An authorised initial platform administrator must be designated before seller applications or product moderation can be operated.
- Supabase leaked-password protection is disabled. Enable it in Supabase Authentication password security settings before opening public registration broadly.
- The Vercel production environment contains the server-only Supabase service-role key; the preview environment does not. Do not copy production service credentials into preview without an explicit security decision.
- No EcoCash credentials, merchant onboarding or provider approval have been verified. Online payments remain disabled in beta.
- Delivery fee defaults to zero when `FIT_DISTRICT_DELIVERY_FEE_CENTS` is not configured. In that case, the seller confirms delivery cost directly with the customer; the order total does not imply free delivery.

## Customer order history

- `GET /api/account/orders` returns the latest 50 orders for the authenticated customer only.
- `/account/orders` provides the order-history screen and links to order details.
- The order-history API is read-only and does not create orders or initiate payments.
