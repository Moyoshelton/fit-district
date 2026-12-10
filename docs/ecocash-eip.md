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
- The current routes confirm the order after verified payment. Inventory reservation/consumption and seller settlement are separate workflows and must be completed before public launch.
- Refunds require the original EcoCash reference and an authorised admin workflow. No customer-facing refund endpoint is exposed.
- Sandbox transactions are simulated and do not move real money.
