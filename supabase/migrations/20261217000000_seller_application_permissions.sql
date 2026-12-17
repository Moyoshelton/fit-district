-- Restore the authenticated seller-application submission path without
-- granting sellers permission to set moderation or store-provisioning fields.
--
-- RLS policies continue to restrict reads and inserts to the signed-in owner.

revoke insert, update, delete on table public.seller_applications
  from anon, authenticated;

grant select on table public.seller_applications, public.seller_members to authenticated;

grant insert (
  user_id,
  business_name,
  description,
  contact_email,
  contact_phone
) on table public.seller_applications to authenticated;

-- One active application per account. Rejected applicants may submit a new
-- application, while pending/approved/suspended applications cannot be duplicated.
create unique index if not exists seller_applications_one_active_per_user_idx
  on public.seller_applications (user_id)
  where status in ('pending', 'approved', 'suspended');
