# Seller operations and finance

This feature branch adds the database and server contracts for seller onboarding review, fulfilment, seller earnings and payout administration.

## Seller onboarding

- Applicants submit through `POST /api/seller/applications`; the API derives the owner from the authenticated session.
- Platform administrators review the pending queue through `GET /api/admin/seller-applications`.
- `POST /api/admin/seller-applications/:applicationId/review` calls the admin-only `review_seller_application` RPC.
- Approval creates an approved store and its owner membership in the same database transaction as the application decision. Rejection stores a reason and reviewer.
- Store creation maps known application fields to columns present in the recovered baseline. The function fails closed if the required owner/name/slug/status columns are absent or if an unprovided required column has no default.

## Seller fulfilment

- Seller order state advances only through `pending -> processing -> shipped -> delivered`.
- The authenticated seller must be a member of the approved store that owns the seller order.
- `PATCH /api/seller/orders/:sellerOrderId/fulfilment` calls `update_seller_order_fulfilment`.
- Every transition is recorded in `seller_order_status_events`; sellers cannot directly write the history table.
- Application decisions, commission changes, seller settlements and payout status changes are written to the existing platform admin audit log.
- Cancellation, refunds and post-delivery corrections remain platform-controlled workflows. The seller endpoint does not offer a cancellation path that could bypass payment/refund handling.

## Seller finance

- `platform_finance_settings` stores the platform commission in basis points. The migration deliberately starts unconfigured; it does not invent a commercial commission rate.
- An active administrator must configure the rate using `POST /api/admin/finance/commission`.
- An active administrator can record earnings for a delivered seller order using `POST /api/admin/seller-orders/:sellerOrderId/settle`. The database requires a successful payment, USD currency, a delivered seller order and configured commission. Sale and commission ledger entries use unique idempotency keys.
- Sellers read their ledger and payout requests through `GET /api/seller/finance` and request payouts through `POST /api/seller/payouts`.
- Payout requests reserve available balance while pending, approved or processing. Administrators move them through `pending -> approved -> processing -> paid` or rejection. A provider transfer reference is required before a payout can be marked paid.
- Payout execution is currently an administrator-recorded transfer, not an automated bank/EcoCash disbursement integration. Do not advertise automated payouts until a provider and secure destination-handling design are approved.

## Currency and accounting boundaries

- Marketplace checkout and the financial ledger currently support USD only.
- BWP remains catalogue display-only and is not converted or included in seller payout balances.
- Ledger amounts are signed integer cents. Sale credits are positive; commission and payout debits are negative.
- A delivered seller order can be settled only while its payment remains fully succeeded. An order with a processed partial or full refund cannot be newly settled.
- When a refund is processed after a seller earning was recorded, a database trigger allocates the merchandise portion proportionally across seller orders and writes idempotent refund debits only for seller orders that already have a sale-credit entry. It also reverses the corresponding share of the platform commission. Delivery-fee refunds remain a platform cost.
- When every seller order belonging to a customer order reaches delivered, the parent customer order is marked delivered.
- New settlement and payout requests are blocked while a related refund is pending or approved. Before a payout is marked paid, the database rechecks the seller's current ledger balance and other reserved payouts under a store-row lock. A refund arriving after a payout request can therefore block an insufficient payout from being marked paid.

## Rollout

This migration is additive and preserves existing records. It must be reviewed after recovering the original `20261210220610` baseline SQL. Do not apply it before the baseline and all earlier migrations have been reconciled. Production migration application, commission configuration, and any payout execution require explicit operational approval.
