# Seller Catalogue and Pricing API

This document describes the seller catalogue API introduced by the seller-catalogue-pricing-backend change. All seller endpoints use the signed-in Supabase cookie session. The server derives the user from `auth.getUser()`; clients must never send a user ID or rely on a client-supplied seller identity.

## Catalogue and currency rules

- Supported catalogue currencies are `USD` and `BWP`. The currency is stored on each product and must be displayed exactly as configured.
- There is no automatic currency conversion.
- The payment/checkout path remains **USD only**. A BWP product may be displayed in the catalogue but cannot be added to a payable cart or checked out.
- Fixed-price products require a positive `priceCents` value.
- Price-on-request products use `pricingMode: "on_request"`, `priceCents: null`, and no variant price overrides. Do not render a zero or placeholder price. The storefront should show **Price on request**, suppress Add to Cart/direct purchase, and use an enquiry action if the UI provides one.
- Variant price overrides are optional for fixed-price products. A null variant price means use the product's fixed base price.
- Every variant must contain a real size and colour. The API does not invent a size, colour, stock quantity, or price.

## Authentication and ownership

Every seller route requires a valid signed-in Supabase session. A seller can only read or modify products belonging to a store where their authenticated user has a row in `seller_members`. The database RPC independently checks `auth.uid()`, membership and approved store status. A submitted `storeId` is an identifier to select the seller's store, not proof of ownership.

The two existing approved seller stores and their owner memberships are preserved. No seller users, passwords, stores or membership rows are created or reset by these endpoints.

## Endpoints

### GET /api/seller/products

Returns the signed-in seller's stores, active categories and up to 200 products across their memberships. Optional query string: `?storeId=<uuid>`. The server rejects a store ID not present in the caller's memberships.

Response shape:

```json
{
  "stores": [
    {
      "id": "store-uuid",
      "name": "Brand name",
      "slug": "brand-name",
      "status": "approved",
      "accessRole": "owner"
    }
  ],
  "categories": [
    { "id": "category-uuid", "name": "Clothing", "slug": "clothing" }
  ],
  "products": [
    {
      "id": "product-uuid",
      "store_id": "store-uuid",
      "name": "Product name",
      "description": "Description",
      "pricing_mode": "fixed",
      "currency": "USD",
      "price_cents": 2500,
      "compare_at_price_cents": null,
      "status": "draft",
      "rejection_reason": null,
      "product_variants": [
        {
          "id": "variant-uuid",
          "size": "M",
          "colour": "Black",
          "price_cents": null,
          "is_active": true,
          "inventory": { "quantity_on_hand": 4, "quantity_reserved": 0 }
        }
      ],
      "product_images": []
    }
  ],
  "checkoutCurrencies": ["USD"],
  "catalogueCurrencies": ["USD", "BWP"]
}
```

The nested product fields are returned in database snake_case. A null variant `price_cents` inherits the product price. Available stock is `quantity_on_hand - quantity_reserved`.

### POST /api/seller/products

Creates a product as a draft and saves its variants and stock in one database transaction.

Request:

```json
{
  "storeId": "store-uuid",
  "name": "Product name",
  "description": "Description",
  "categoryId": "category-uuid",
  "pricingMode": "fixed",
  "currency": "USD",
  "priceCents": 2500,
  "compareAtPriceCents": null,
  "variants": [
    { "size": "M", "colour": "Black", "priceCents": null, "stock": 4 },
    { "size": "L", "colour": "Black", "priceCents": null, "stock": 2 }
  ]
}
```

For price on request, set `pricingMode` to `on_request`, set `priceCents` and `compareAtPriceCents` to `null`, and set each variant's `priceCents` to `null`. The seller still supplies the actual size, colour and stock for each variant.

Success: `201 { "productId": "<uuid>", "status": "draft" }`.

### PATCH /api/seller/products/:productId

Updates product details, fixed price/currency or price-on-request mode, and the full active variant set. Uses the same JSON body as POST. Existing variant IDs may be included in the corresponding variant objects. Omitted existing variants are deactivated rather than deleted, preserving order/cart history. Stock cannot be reduced below already-reserved quantities. Initial stock is recorded as `stock_received`, and later seller stock changes are written to `inventory_movements` as `stock_adjustment` entries in the same transaction as the catalogue save.

If a seller edits a published product, the database automatically returns it to `pending` moderation. Editing a pending product returns it to `draft` so the changed content must be submitted again. Rejected products retain their rejection feedback until resubmitted.

### POST /api/seller/products/:productId/submit

Submits a draft or rejected product for review. The database requires at least one active variant and clears the previous rejection reason. The seller cannot approve or publish their own product.

Success: `{ "productId": "<uuid>", "status": "pending" }`.

### POST /api/seller/products/:productId/images

Multipart form-data upload. Fields:
- `file`: JPG, PNG or WebP image, maximum 5 MB.
- `altText`: optional text, maximum 180 characters.
- `isPrimary`: optional `true` to make this the primary image.

The server verifies image file signatures as well as MIME type, limits each product to 10 images, then uploads using the caller's session to the existing `product-media` bucket. Object paths are scoped to `<storeId>/<productId>/...`. Existing Storage bucket restrictions are 5 MB and JPG/PNG/WebP.

Success: `201 { "image": { "id", "image_url", "alt_text", "display_order", "is_primary" } }`.

### DELETE /api/seller/products/:productId/images/:imageId

Removes an image only after verifying that the product belongs to one of the caller's stores and that the stored URL resolves to the expected `product-media/<storeId>/<productId>/...` path.

### POST /api/admin/products/:productId/review

The platform review dashboard is available at `/admin/products`. Its queue endpoint lists pending submissions only for authenticated users with an active `platform_admins` record. The review endpoint is also platform-admin-only and requires the same active administrator check.

Approve request: `{ "decision": "approve" }`.

Reject request: `{ "decision": "reject", "rejectionReason": "Explain what needs to change." }`.

Only pending products can be reviewed. Approval publishes the product; rejection sets status to `rejected` and stores the feedback. The status update and admin audit log are written in one database transaction.

## Product moderation states

| Status | Meaning | Seller action |
|---|---|---|
| `draft` | Private draft | Edit and submit for review |
| `pending` | Awaiting platform review | View status; edits return it to draft |
| `published` | Approved and public (if store is approved) | Edits trigger a new review |
| `rejected` | Review declined with feedback | Edit, then resubmit |
| `archived` | Not publicly listed | Seller cannot change moderation state directly |

Only platform administrators can publish, reject, archive, feature a product or change its rejection feedback.

## Checkout enforcement

The existing checkout RPC remains USD-only. Database triggers now reject price-on-request and non-USD products when a cart item is inserted/updated and again when an order item is created. The order-item guard also verifies that the product is published, its store is approved, the variant is active, and the order line price still matches the database price. This second check protects against stale/pre-existing cart rows and direct API bypasses.

BWP is a catalogue currency only until a complete BWP payment provider flow is implemented and verified. EcoCash EIP is not assumed to support BWP.

## Error responses

Errors use JSON: `{ "error": "Human-readable explanation." }`.

| HTTP | Meaning |
|---|---|
| 400 | Invalid JSON, product data, pricing mode, currency or image |
| 401 | Missing or expired authenticated session |
| 403 | Caller is not a member of the requested store or is not an active admin |
| 404 | Product or image not found in the caller's catalogue |
| 409 | Product is not eligible for the requested transition, duplicate variant, or reserved-stock conflict |
| 413 | Request body or image exceeds the allowed size |
| 415 | Unsupported or invalid image content |
| 500/502/503 | Unexpected database, storage or configuration failure |

## Operational notes and remaining integration

- The public storefront product cards show the configured USD/BWP currency or **Price on request**, and suppress Add to Bag for BWP and on-request products. The seller page uses the seller API for catalogue loading, create/edit, USD/BWP and fixed/on-request pricing, variant/stock editing, draft submission, multiple product-image uploads (up to 10), primary-image selection and image deletion. Uploads are sequential and report partial success so a failed later file does not hide earlier successful uploads. Deleting an image removes its catalogue record first and then attempts storage cleanup; a cleanup failure is reported as a warning rather than leaving a broken image URL.
- The current production database has a single recorded baseline migration while the repository contains later checkout/moderation migrations. Read-only inspection also confirmed that the live database currently lacks `create_order_from_cart`, `finalize_paid_ecocash_order`, `release_expired_checkout_reservations` and the EcoCash refund RPCs. Consequently the existing checkout/payment API routes cannot complete against the live database until the ordered repository migrations `20261211000000` and `20261211010000` have been safely applied. This new migration depends on those migrations. The project uses one Supabase project for development and production; do not create a second project or apply experimental migrations during feature development. Complete implementation and static/CI checks first, then schedule the full ordered migration chain and integration suite as a controlled final-project validation against the existing project. Preserve existing data and use only clearly identified synthetic test accounts and records; never reset the project.
- The SQL migration in this branch has **not** been applied to the existing Supabase project. No production schema or data has been changed. Database integration tests (seller RLS isolation, checkout, inventory, idempotency and EcoCash state transitions) are intentionally deferred until implementation is complete and must run against this one project without destructive resets.
- Existing storage policies and bucket limits were inspected and are reused; no bucket, Vercel or Supabase project settings were changed.
- EcoCash and checkout remain unverified against a non-production database until the migration chain is tested there.

## Seller applications and order desk
## Seller applications and order desk

- `POST /api/seller/applications` accepts a store name, description and contact phone from an authenticated user. The server derives the applicant user ID and email from the verified session and validates input length before inserting the existing `seller_applications` record.
- `GET /api/seller/orders` returns seller orders only for stores linked to the signed-in user's approved `seller_members` memberships. The response includes the seller order, customer order number/status, delivery destination and the seller's order-item snapshots.
- `/seller/orders` is a read-only fulfilment workspace for reviewing the orders assigned to the seller's approved stores.
- Fulfilment status changes and seller payouts are intentionally not exposed yet. The existing baseline schema and allowed status transitions have not been verified; no guessed update RPCs or payout ledger writes are introduced.

## Seller sales overview

- `GET /api/seller/sales` returns confirmed USD seller-order values for the signed-in user's approved store memberships.
- `/seller/sales` displays gross confirmed sales and order counts. It is explicitly a reporting figure before refunds, platform fees, delivery adjustments and payouts; it is not a seller balance or a payout instruction.
- Refund reconciliation, commission rules, payout eligibility, settlement batches and payment execution remain separate and are not inferred by this summary.
