-- The seller application API uses the server-only service_role client to
-- bootstrap a missing profile for an already-authenticated user.
-- service_role bypasses RLS, but still needs the table-level INSERT grant.
grant insert on table public.profiles to service_role;
