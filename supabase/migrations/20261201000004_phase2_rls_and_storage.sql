-- ============================================================================
-- BILDIT AI — Phase 2 Row Level Security, RBAC Helpers & Storage Buckets
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Role & Ownership Helper Functions (non-recursive SECURITY DEFINER)
-- ----------------------------------------------------------------------------
create or replace function public.get_workspace_role(p_workspace_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select wm.role
    from public.workspace_members wm
   where wm.workspace_id = p_workspace_id
     and wm.user_id = auth.uid()
   limit 1;
$$;

create or replace function public.is_workspace_owner(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.workspace_members wm
     where wm.workspace_id = p_workspace_id
       and wm.user_id = auth.uid()
       and wm.role = 'owner'
  );
$$;

revoke all on function public.get_workspace_role(uuid) from public;
grant execute on function public.get_workspace_role(uuid) to authenticated;

revoke all on function public.is_workspace_owner(uuid) from public;
grant execute on function public.is_workspace_owner(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 2. Harden workspace_members policies (no self-role escalation)
-- ----------------------------------------------------------------------------
drop policy if exists "workspace_members_update_admin" on public.workspace_members;
create policy "workspace_members_update_admin_only_non_self"
  on public.workspace_members
  for update
  to authenticated
  using (
    public.is_workspace_admin(workspace_id)
    and user_id <> auth.uid()
  )
  with check (
    public.is_workspace_admin(workspace_id)
    and user_id <> auth.uid()
    and role in ('admin', 'member')
  );

-- ----------------------------------------------------------------------------
-- 3. Enable RLS & Policies on workspace_invitations
-- ----------------------------------------------------------------------------
alter table public.workspace_invitations enable row level security;

create policy "workspace_invitations_select_admin_or_recipient"
  on public.workspace_invitations
  for select
  to authenticated
  using (
    public.is_workspace_admin(workspace_id)
    or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

-- Force invitation creation through create_workspace_invitation RPC so tokens are hashed
create policy "workspace_invitations_insert_via_rpc_only"
  on public.workspace_invitations
  for insert
  to authenticated
  with check (false);

create policy "workspace_invitations_update_admin"
  on public.workspace_invitations
  for update
  to authenticated
  using (public.is_workspace_admin(workspace_id))
  with check (public.is_workspace_admin(workspace_id));

create policy "workspace_invitations_delete_admin"
  on public.workspace_invitations
  for delete
  to authenticated
  using (public.is_workspace_admin(workspace_id));

-- ----------------------------------------------------------------------------
-- 4. Enable RLS & Policies on user_preferences
-- ----------------------------------------------------------------------------
alter table public.user_preferences enable row level security;

create policy "user_preferences_select_own"
  on public.user_preferences
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "user_preferences_insert_own"
  on public.user_preferences
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "user_preferences_update_own"
  on public.user_preferences
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "user_preferences_delete_own"
  on public.user_preferences
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 5. Storage Buckets & Object RLS (avatars & workspace-logos)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp']),
  ('workspace-logos', 'workspace-logos', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read"
  on storage.objects
  for select
  to public
  using (bucket_id = 'avatars');

drop policy if exists "avatars_user_insert_own" on storage.objects;
create policy "avatars_user_insert_own"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_user_update_own" on storage.objects;
create policy "avatars_user_update_own"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_user_delete_own" on storage.objects;
create policy "avatars_user_delete_own"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "workspace_logos_public_read" on storage.objects;
create policy "workspace_logos_public_read"
  on storage.objects
  for select
  to public
  using (bucket_id = 'workspace-logos');

drop policy if exists "workspace_logos_admin_insert" on storage.objects;
create policy "workspace_logos_admin_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'workspace-logos'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and public.is_workspace_admin(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "workspace_logos_admin_update" on storage.objects;
create policy "workspace_logos_admin_update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'workspace-logos'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and public.is_workspace_admin(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "workspace_logos_admin_delete" on storage.objects;
create policy "workspace_logos_admin_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'workspace-logos'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and public.is_workspace_admin(((storage.foldername(name))[1])::uuid)
  );
