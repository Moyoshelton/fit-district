-- Allow the authenticated seller branding API to update only the two public
-- image references and the store timestamp through its server-only service client.
-- Store ownership is verified against the caller's seller_members row first.
grant update (logo_url, banner_url, updated_at) on table public.seller_stores to service_role;
