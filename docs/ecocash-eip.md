# EcoCash Instant Payments (EIP)

FIT DISTRICT uses EcoCash EIP from server-side Next.js route handlers. The browser never receives EcoCash credentials or the Supabase service-role key.

## Required environment variables

Configure these in local `.env.local` and in Vercel for every environment that should accept payments:

- `ECOCASH_EIP_BASE_URL` — sandbox: `https://developers.ecocash.co.zw/sandbox/payment/v1`. EcoCash supplies the production base URL after go-live approval.
- `ECOCASH_EIP_USERNAME` — EIP sandbox or production Basic Auth username.
- `ECOCASH_EIP_PASSWORD` — matching Basic Auth password.
- `ECOCASH_EIP_MERCHANT_CODE` — merchant code from the EIP credentials page.
- `ECOCASH_EIP_MERCHANT_PIN` — merchant PIN. This is a server secret; never expose or log it.
- `ECOCASH_EIP_MERCHANT_NUMBER` — exact merchant number issued for the environment.
- `ECOCASH_EIP_TERMINAL_ID` — terminal identifier approved for the environment. Sandbox documentation sample: `UAT00003`.
- `ECOCASH_EIP_LOCATION` — registered merchant location. Sandbox documentation sample: `Harare`.
- `ECOCASH_EIP_SUPER_MERCHANT_NAME` — super-merchant name supplied by EcoCash. Sandbox documentation sample: `ECOCASH`.
- `ECOCASH_EIP_MERCHANT_NAME` — merchant display name supplied/approved by EcoCash. Sandbox documentation sample: `UAT STORE 3`.
- `SUPABASE_SERVICE_ROLE_KEY` — server-only Supabase service key already used by trusted backend operations.
- `CRON_SECRET` — high-entropy bearer token used only by the protected scheduled maintenance routes. Store the same value in Supabase Vault as `fit_district_cron_secret` for the Postgres scheduler.

Do not copy production credentials into preview or development environments. Do not commit real values.

## Endpoints

### Start a charge

`POST /api/payments/ecocash`

Authenticated request body:

```json
{
  "orderId": "existing-order-uuid",
  "phoneNumber": "0771234567"
}
```

The order must already exist, belong to the signed-in customer, be pending, and be denominated in USD. The server reads the amount from the order; it never trusts an amount supplied by the browser.

The endpoint normalises Zimbabwean mobile numbers to the nine-digit local MSISDN format shown in EcoCash's EIP request example. The endpoint creates a payment row before contacting EcoCash. The app's deterministic per-order attempt key is stored in `payments.idempotency_key` to prevent concurrent duplicate charges. The EcoCash `clientCorrelator`, customer MSISDN and reference code are stored in the `charge_requested` payment event. The EcoCash `ecocashReference` is stored in `payments.provider_reference` when returned.

### Verify a charge

`POST /api/payments/ecocash/verify`

Authenticated request body:

```json
{
  "orderId": "existing-order-uuid"
}
```

This calls the EIP transaction-lookup endpoint using the original customer number and correlator. A pending result remains processing. Only a final `Charged` / `SUCCESS` result confirms the order.

The current integration uses transaction lookup rather than `notifyUrl` callbacks. Although the EIP docs say `notifyUrl` is optional, they do not specify the callback payload, signature header, secret provisioning, or retry guarantees. Do not enable callbacks until EcoCash provides those details; never trust an unverified callback to confirm an order.

## Important behaviour

- HTTP 200 is not proof of payment. Check the transaction outcome fields.
- Do not retry a charge when the request timed out or returned an ambiguous result. Call the verify endpoint first.
- Failed attempts can be retried with a new correlator.
- The existing database currently supports USD only for orders and payments.
- The transactional checkout migration reserves stock during order creation and consumes the reservation only after verified EcoCash success. Expired unpaid reservations are released by the scheduled database worker. Seller settlement remains a separate workflow and must be completed before public launch.
- Refunds require the original EcoCash reference and an active platform administrator. Admins can inspect payment/refund history and submit partial or full refunds from `/admin/refunds`; no customer-facing refund endpoint is exposed.
- Sandbox transactions are simulated and do not move real money.


## Transactional checkout API

### Create an order from the authenticated customer's cart

`POST /api/checkout`

Required header: `Idempotency-Key` (16–128 URL-safe characters). Reuse the same key when retrying the same checkout request. Do not generate a new key after a timeout until the original result has been checked.

Request body:

```json
{
  "shippingAddress": {
    "full_name": "Customer Name",
    "phone": "+263771234567",
    "address_line1": "Example Street",
    "address_line2": "Optional",
    "city": "Harare",
    "province": "Harare",
    "postal_code": "",
    "country": "Zimbabwe"
  }
}
```

The endpoint requires a signed-in customer. It calculates prices from the database, verifies every product is published in an approved store, locks inventory rows, reserves stock, snapshots the order lines, creates seller-specific fulfilment orders, and empties the cart in one database transaction. It does not accept product prices or totals from the browser.

Configure `FIT_DISTRICT_DELIVERY_FEE_CENTS` as a server-only integer in USD cents. This is a temporary fixed delivery fee; replace it with a verified delivery-zone pricing service before production if fees vary by location.

### Inventory lifecycle

- Checkout reserves stock for 30 minutes.
- A verified EcoCash payment calls `finalize_paid_ecocash_order`, which atomically marks the payment succeeded, confirms the order, converts reserved stock into a sale, completes the checkout session and records a payment event.
- `release_expired_checkout_reservations()` releases stock and cancels unpaid orders whose checkout session expired and which have no pending/processing payment.
- The expiry function must be invoked by a trusted scheduled worker. It is not scheduled automatically by this migration. Until a scheduler is configured and monitored, expired reservations require manual reconciliation.

### Migration deployment

The SQL migration `supabase/migrations/20261211010000_transactional_checkout_and_inventory.sql` creates the transactional functions. They are executable only by `service_role`; the app calls them from server routes after authenticating the customer. Apply the migration to a non-production database first, run checkout/payment/expiry tests, then promote it through the reviewed migration process. Do not run it directly against production before the full test plan passes.


## Scheduled reliability workers

Two server-only maintenance endpoints are available and require `Authorization: Bearer <CRON_SECRET>`:

- `GET /api/cron/reconcile-ecocash-payments` checks up to 20 pending/processing EcoCash attempts older than 60 seconds using EIP transaction lookup. Verified success atomically finalises inventory and order state.
- `GET /api/cron/release-expired-checkouts` releases expired stock reservations for unpaid orders that have no pending/processing payment.

The migration `20261212150000_schedule_reliability_workers.sql` enables Supabase Vault, `pg_cron` and `pg_net`, then configures both jobs on the existing Postgres scheduler once per minute. `pg_net` lets Postgres invoke the existing protected Vercel reconciliation route, while Vault keeps the shared cron token encrypted. This avoids adding a separate paid scheduler or infrastructure service.

Before this migration is applied during final database integration:

1. Set a high-entropy `CRON_SECRET` in the Vercel production environment.
2. In the Supabase Dashboard, open **Database → Vault** and create a secret named `fit_district_cron_secret`. Paste the exact same value there. Keep the value out of GitHub, chat and migration files. If using the SQL Editor instead, the equivalent command is `select vault.create_secret('<same high-entropy value>', 'fit_district_cron_secret', 'FIT DISTRICT scheduled EcoCash reconciliation');`.
3. Apply the ordered migration chain only after the implementation and migration review is complete.

The expiry job calls the database function directly. The EcoCash job calls `GET /api/cron/reconcile-ecocash-payments` with the Vault secret as its bearer token. If the Vault secret is absent, the reconciliation helper logs a warning and does not make an unauthenticated request. Do not expose these endpoints to browser clients. Monitor `cron.job_run_details`, `net._http_response` and the returned counters; failed or unresolved payment attempts must be reconciled rather than charged again.


## Platform-admin refunds

`POST /api/admin/refunds` is restricted to active rows in `platform_admins`. It accepts a payment ID, refund amount in USD cents, and a reason. It checks the original successful EcoCash payment, the original customer MSISDN, and the cumulative pending/processed refund amount before requesting a refund from EcoCash.

EcoCash Online Payments uses `POST /transactions/refund/` with `tranType: REF`, the original `ecocashReference`, a fresh `clientCorrelator`, and an amount no greater than the remaining original payment. A refund is recorded as processed only after EcoCash returns `transactionOperationStatus: Refunded`, `responseCode: 00`, and a refund transaction reference. Ambiguous outcomes remain pending for scheduled transaction lookup.

The database finalisation function updates the refund, payment and order refund statuses atomically and records a payment event. The endpoint also writes an admin audit record. Refunds do not automatically restock returned goods; return inspection and inventory restocking are a separate controlled workflow.

EcoCash's Online Payments refund specification: https://developers.ecocash.co.zw/docs/online-payments


A refund lookup response of `888803` is treated as unresolved rather than failed. The lookup documentation describes this as no matching transaction found; it is not safe to assume the original refund request was rejected. Such refunds remain pending for manual provider reconciliation. Do not submit a second refund until the first outcome is established.
