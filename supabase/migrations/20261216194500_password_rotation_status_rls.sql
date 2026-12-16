-- Expose only each signed-in user’s own password-rotation flag through RLS.
-- This avoids an authenticated SECURITY DEFINER RPC for a simple boolean check.
drop function if exists public.current_user_must_change_password();

grant select on public.user_password_change_requirements to authenticated;

drop policy if exists "Users can read their own password change requirement"
  on public.user_password_change_requirements;
create policy "Users can read their own password change requirement"
  on public.user_password_change_requirements
  for select
  to authenticated
  using (user_id = (select auth.uid()));
