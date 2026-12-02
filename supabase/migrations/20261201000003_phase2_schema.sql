-- ============================================================================
-- BILDIT AI — Phase 2 Database Schema Migration
-- Extends: profiles, workspaces, workspace_members
-- Adds: workspace_invitations, user_preferences
-- Adds: RBAC, invitation RPCs, ownership & privilege-escalation safeguards
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Extend profiles with Phase 2 user & onboarding fields
-- ----------------------------------------------------------------------------
alter table public.profiles
  add column if not exists phone text not null default '',
  add column if not exists company_name text not null default '',
  add column if not exists country text not null default '',
  add column if not exists state text not null default '',
  add column if not exists city text not null default '',
  add column if not exists onboarding_completed boolean not null default false;

-- Backfill onboarding_completed for existing Phase 1 profiles that already belong to a workspace
update public.profiles p
   set onboarding_completed = true
 where exists (
   select 1 from public.workspace_members wm where wm.user_id = p.id
 );

-- ----------------------------------------------------------------------------
-- 2. Extend workspaces with organization metadata & created_by
-- ----------------------------------------------------------------------------
alter table public.workspaces
  add column if not exists logo_url text,
  add column if not exists industry text not null default '',
  add column if not exists company_size text not null default '',
  add column if not exists country text not null default '',
  add column if not exists state text not null default '',
  add column if not exists city text not null default '',
  add column if not exists created_by uuid references auth.users(id) on delete set null;

update public.workspaces
   set created_by = owner_id
 where created_by is null;

-- ----------------------------------------------------------------------------
-- 3. Extend workspace_members with updated_at
-- ----------------------------------------------------------------------------
alter table public.workspace_members
  add column if not exists updated_at timestamptz not null default now();

drop trigger if exists trg_workspace_members_updated_at on public.workspace_members;
create trigger trg_workspace_members_updated_at
  before update on public.workspace_members
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. workspace_invitations table (hashed tokens, never expose secrets publicly)
-- ----------------------------------------------------------------------------
create table if not exists public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null check (char_length(trim(email)) between 3 and 254),
  role text not null default 'member' check (role in ('admin', 'member')),
  token_hash text not null unique,
  invited_by uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'revoked', 'expired')),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_workspace_invitations_workspace_status
  on public.workspace_invitations(workspace_id, status);
create index if not exists idx_workspace_invitations_email_status
  on public.workspace_invitations(lower(email), status);

drop trigger if exists trg_workspace_invitations_updated_at on public.workspace_invitations;
create trigger trg_workspace_invitations_updated_at
  before update on public.workspace_invitations
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. user_preferences table (theme, appearance, notification settings)
-- ----------------------------------------------------------------------------
create table if not exists public.user_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  theme text not null default 'dark' check (theme in ('dark', 'light', 'system')),
  compact_sidebar boolean not null default false,
  email_notifications boolean not null default true,
  workspace_alerts boolean not null default true,
  security_alerts boolean not null default true,
  product_updates boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_user_preferences_updated_at on public.user_preferences;
create trigger trg_user_preferences_updated_at
  before update on public.user_preferences
  for each row execute function public.set_updated_at();

-- Backfill user_preferences for existing users
insert into public.user_preferences (user_id)
select id from auth.users
on conflict (user_id) do nothing;

-- ----------------------------------------------------------------------------
-- 6. Updated handle_new_user() trigger for Phase 2 registration & OAuth
--    Provisions profile, user_preferences, ai_settings, and optional initial workspace
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
  v_ws_name text;
  v_ws_id uuid;
begin
  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );

  insert into public.profiles (id, email, full_name, avatar_url, onboarding_completed)
  values (
    new.id,
    coalesce(new.email, ''),
    v_full_name,
    nullif(trim(new.raw_user_meta_data ->> 'avatar_url'), ''),
    false
  )
  on conflict (id) do nothing;

  insert into public.user_preferences (user_id, theme)
  values (new.id, 'dark')
  on conflict (user_id) do nothing;

  insert into public.ai_settings (user_id, workspace_id, default_model, system_prompt, temperature, max_tokens, stream_responses)
  values (new.id, null, 'gpt-4o-mini', '', 0.70, 2048, true)
  on conflict do nothing;

  -- If an explicit workspace_name was passed in signup metadata, provision it automatically
  v_ws_name := nullif(trim(new.raw_user_meta_data ->> 'workspace_name'), '');
  if v_ws_name is not null then
    insert into public.workspaces (name, slug, description, owner_id, created_by)
    values (v_ws_name, public.generate_workspace_slug(v_ws_name), 'Initial AI workspace', new.id, new.id)
    returning id into v_ws_id;

    insert into public.workspace_members (workspace_id, user_id, role)
    values (v_ws_id, new.id, 'owner');
  end if;

  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. Extended create_workspace_with_owner RPC (replaces Phase 1 2-arg signature)
-- ----------------------------------------------------------------------------
drop function if exists public.create_workspace_with_owner(text, text);

create or replace function public.create_workspace_with_owner(
  p_name text,
  p_description text default '',
  p_industry text default '',
  p_company_size text default '',
  p_country text default '',
  p_state text default '',
  p_city text default '',
  p_logo_url text default null
)
returns public.workspaces
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_clean_name text;
  v_workspace public.workspaces;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  v_clean_name := trim(coalesce(p_name, ''));
  if char_length(v_clean_name) < 1 or char_length(v_clean_name) > 80 then
    raise exception 'Workspace name must be between 1 and 80 characters';
  end if;

  insert into public.workspaces (
    name,
    slug,
    description,
    industry,
    company_size,
    country,
    state,
    city,
    logo_url,
    owner_id,
    created_by
  )
  values (
    v_clean_name,
    public.generate_workspace_slug(v_clean_name),
    coalesce(trim(p_description), ''),
    coalesce(trim(p_industry), ''),
    coalesce(trim(p_company_size), ''),
    coalesce(trim(p_country), ''),
    coalesce(trim(p_state), ''),
    coalesce(trim(p_city), ''),
    nullif(trim(coalesce(p_logo_url, '')), ''),
    v_user_id,
    v_user_id
  )
  returning * into v_workspace;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_workspace.id, v_user_id, 'owner');

  return v_workspace;
end;
$$;

revoke all on function public.create_workspace_with_owner(text, text, text, text, text, text, text, text) from public;
grant execute on function public.create_workspace_with_owner(text, text, text, text, text, text, text, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 8. Privilege-escalation safeguard trigger on workspace_members
-- ----------------------------------------------------------------------------
create or replace function public.guard_workspace_member_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid;
  v_actor_role text;
  v_owner_count integer;
begin
  -- Allow postgres/service-level triggers (auth.uid() is null in internal migration/trigger context)
  v_actor_id := auth.uid();
  if v_actor_id is null then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  select wm.role
    into v_actor_role
    from public.workspace_members wm
   where wm.workspace_id = coalesce(new.workspace_id, old.workspace_id)
     and wm.user_id = v_actor_id;

  if tg_op = 'INSERT' then
    -- Prevent client from assigning itself OWNER on an existing workspace unless they are the workspace owner_id
    if new.role = 'owner' then
      if not exists (
        select 1 from public.workspaces w
         where w.id = new.workspace_id
           and w.owner_id = new.user_id
           and w.owner_id = v_actor_id
      ) then
        raise exception 'Cannot assign owner role directly';
      end if;
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- Users cannot change their own workspace role
    if old.user_id = v_actor_id and new.role is distinct from old.role then
      raise exception 'Users cannot change their own workspace role';
    end if;

    -- Admins cannot modify an owner or promote anyone to owner
    if v_actor_role <> 'owner' and (old.role = 'owner' or new.role = 'owner') then
      raise exception 'Only workspace owners can manage ownership';
    end if;

    -- Prevent demoting the sole remaining owner
    if old.role = 'owner' and new.role <> 'owner' then
      select count(*) into v_owner_count
        from public.workspace_members
       where workspace_id = old.workspace_id
         and role = 'owner';
      if v_owner_count <= 1 then
        raise exception 'Workspace must retain at least one owner';
      end if;
    end if;

    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.role = 'owner' then
      select count(*) into v_owner_count
        from public.workspace_members
       where workspace_id = old.workspace_id
         and role = 'owner';
      if v_owner_count <= 1 then
        raise exception 'Cannot remove the sole workspace owner';
      end if;
    end if;

    if old.user_id <> v_actor_id and v_actor_role = 'admin' and old.role in ('owner', 'admin') then
      raise exception 'Admins can only remove member accounts';
    end if;

    return old;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_workspace_member_mutation on public.workspace_members;
create trigger trg_guard_workspace_member_mutation
  before insert or update or delete on public.workspace_members
  for each row execute function public.guard_workspace_member_mutation();

-- ----------------------------------------------------------------------------
-- 9. Secure RBAC member management RPCs
-- ----------------------------------------------------------------------------
create or replace function public.update_workspace_member_role(
  p_workspace_id uuid,
  p_target_user_id uuid,
  p_new_role text
)
returns public.workspace_members
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid;
  v_actor_role text;
  v_target_role text;
  v_updated public.workspace_members;
begin
  v_actor_id := auth.uid();
  if v_actor_id is null then
    raise exception 'Authentication required';
  end if;

  if p_new_role not in ('admin', 'member') then
    raise exception 'Role must be admin or member';
  end if;

  if p_target_user_id = v_actor_id then
    raise exception 'You cannot change your own workspace role';
  end if;

  select role into v_actor_role
    from public.workspace_members
   where workspace_id = p_workspace_id
     and user_id = v_actor_id;

  if v_actor_role not in ('owner', 'admin') then
    raise exception 'Insufficient permissions to manage roles';
  end if;

  select role into v_target_role
    from public.workspace_members
   where workspace_id = p_workspace_id
     and user_id = p_target_user_id;

  if v_target_role is null then
    raise exception 'Target member not found in workspace';
  end if;

  if v_target_role = 'owner' then
    raise exception 'Owner role cannot be reassigned here';
  end if;

  if v_actor_role = 'admin' and v_target_role = 'admin' then
    raise exception 'Admins cannot change another admin role';
  end if;

  update public.workspace_members
     set role = p_new_role
   where workspace_id = p_workspace_id
     and user_id = p_target_user_id
  returning * into v_updated;

  return v_updated;
end;
$$;

revoke all on function public.update_workspace_member_role(uuid, uuid, text) from public;
grant execute on function public.update_workspace_member_role(uuid, uuid, text) to authenticated;

create or replace function public.remove_workspace_member(
  p_workspace_id uuid,
  p_target_user_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid;
  v_actor_role text;
  v_target_role text;
begin
  v_actor_id := auth.uid();
  if v_actor_id is null then
    raise exception 'Authentication required';
  end if;

  select role into v_actor_role
    from public.workspace_members
   where workspace_id = p_workspace_id
     and user_id = v_actor_id;

  select role into v_target_role
    from public.workspace_members
   where workspace_id = p_workspace_id
     and user_id = p_target_user_id;

  if v_target_role is null then
    raise exception 'Member not found in workspace';
  end if;

  if v_target_role = 'owner' then
    raise exception 'Workspace owner cannot be removed';
  end if;

  if p_target_user_id <> v_actor_id then
    if v_actor_role not in ('owner', 'admin') then
      raise exception 'Insufficient permissions to remove member';
    end if;
    if v_actor_role = 'admin' and v_target_role <> 'member' then
      raise exception 'Admins can only remove standard members';
    end if;
  end if;

  delete from public.workspace_members
   where workspace_id = p_workspace_id
     and user_id = p_target_user_id;

  return true;
end;
$$;

revoke all on function public.remove_workspace_member(uuid, uuid) from public;
grant execute on function public.remove_workspace_member(uuid, uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 10. Secure Workspace Invitation RPCs (hashed tokens, recipient email check)
-- ----------------------------------------------------------------------------
create or replace function public.create_workspace_invitation(
  p_workspace_id uuid,
  p_email text,
  p_role text default 'member',
  p_expires_in_hours integer default 168
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid;
  v_actor_role text;
  v_clean_email text;
  v_raw_token text;
  v_token_hash text;
  v_expires_at timestamptz;
  v_inv public.workspace_invitations;
begin
  v_actor_id := auth.uid();
  if v_actor_id is null then
    raise exception 'Authentication required';
  end if;

  select role into v_actor_role
    from public.workspace_members
   where workspace_id = p_workspace_id
     and user_id = v_actor_id;

  if v_actor_role not in ('owner', 'admin') then
    raise exception 'Only workspace owners or admins can send invitations';
  end if;

  if p_role not in ('admin', 'member') then
    raise exception 'Invited role must be admin or member';
  end if;

  if v_actor_role = 'admin' and p_role = 'admin' then
    raise exception 'Only workspace owners can invite admins';
  end if;

  v_clean_email := lower(trim(coalesce(p_email, '')));
  if v_clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please provide a valid invitation email address';
  end if;

  -- Prevent inviting someone who is already a workspace member
  if exists (
    select 1
      from public.workspace_members wm
      join public.profiles p on p.id = wm.user_id
     where wm.workspace_id = p_workspace_id
       and lower(p.email) = v_clean_email
  ) then
    raise exception 'This user is already a member of the workspace';
  end if;

  -- Revoke prior pending invitations for the same email in this workspace
  update public.workspace_invitations
     set status = 'revoked'
   where workspace_id = p_workspace_id
     and lower(email) = v_clean_email
     and status = 'pending';

  v_raw_token := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(v_raw_token, 'sha256'), 'hex');
  v_expires_at := now() + make_interval(hours => greatest(1, least(coalesce(p_expires_in_hours, 168), 720)));

  insert into public.workspace_invitations (
    workspace_id,
    email,
    role,
    token_hash,
    invited_by,
    status,
    expires_at
  )
  values (
    p_workspace_id,
    v_clean_email,
    p_role,
    v_token_hash,
    v_actor_id,
    'pending',
    v_expires_at
  )
  returning * into v_inv;

  return jsonb_build_object(
    'id', v_inv.id,
    'workspace_id', v_inv.workspace_id,
    'email', v_inv.email,
    'role', v_inv.role,
    'status', v_inv.status,
    'expires_at', v_inv.expires_at,
    'created_at', v_inv.created_at,
    'invite_token', v_raw_token
  );
end;
$$;

revoke all on function public.create_workspace_invitation(uuid, text, text, integer) from public;
grant execute on function public.create_workspace_invitation(uuid, text, text, integer) to authenticated;

create or replace function public.get_invitation_preview(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hash text;
  v_inv record;
begin
  if coalesce(trim(p_token), '') = '' then
    raise exception 'Invalid invitation token';
  end if;

  v_hash := encode(digest(trim(p_token), 'sha256'), 'hex');

  select i.id,
         i.workspace_id,
         i.email,
         i.role,
         i.status,
         i.expires_at,
         w.name as workspace_name,
         w.industry as workspace_industry
    into v_inv
    from public.workspace_invitations i
    join public.workspaces w on w.id = i.workspace_id
   where i.token_hash = v_hash;

  if not found then
    raise exception 'Invitation not found or invalid';
  end if;

  if v_inv.status = 'pending' and v_inv.expires_at <= now() then
    update public.workspace_invitations
       set status = 'expired'
     where id = v_inv.id;
    v_inv.status := 'expired';
  end if;

  return jsonb_build_object(
    'id', v_inv.id,
    'workspace_id', v_inv.workspace_id,
    'workspace_name', v_inv.workspace_name,
    'workspace_industry', v_inv.workspace_industry,
    'role', v_inv.role,
    'status', v_inv.status,
    'expires_at', v_inv.expires_at,
    'email_hint', regexp_replace(v_inv.email, '(^.).*(@.*$)', '\1***\2')
  );
end;
$$;

revoke all on function public.get_invitation_preview(text) from public;
grant execute on function public.get_invitation_preview(text) to anon, authenticated;

create or replace function public.accept_workspace_invitation(p_token text)
returns public.workspaces
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_user_email text;
  v_hash text;
  v_inv public.workspace_invitations;
  v_workspace public.workspaces;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required to accept invitation';
  end if;

  select lower(email) into v_user_email
    from auth.users
   where id = v_user_id;

  v_hash := encode(digest(trim(coalesce(p_token, '')), 'sha256'), 'hex');

  select * into v_inv
    from public.workspace_invitations
   where token_hash = v_hash;

  if not found then
    raise exception 'Invalid invitation token';
  end if;

  if v_inv.status <> 'pending' then
    raise exception 'This invitation is no longer pending (status: %)', v_inv.status;
  end if;

  if v_inv.expires_at <= now() then
    update public.workspace_invitations set status = 'expired' where id = v_inv.id;
    raise exception 'This invitation has expired';
  end if;

  if lower(v_inv.email) <> v_user_email then
    raise exception 'This invitation was issued to a different email address';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_inv.workspace_id, v_user_id, v_inv.role)
  on conflict (workspace_id, user_id) do nothing;

  update public.workspace_invitations
     set status = 'accepted',
         accepted_at = now(),
         accepted_by = v_user_id
   where id = v_inv.id;

  select * into v_workspace
    from public.workspaces
   where id = v_inv.workspace_id;

  return v_workspace;
end;
$$;

revoke all on function public.accept_workspace_invitation(text) from public;
grant execute on function public.accept_workspace_invitation(text) to authenticated;

create or replace function public.reject_workspace_invitation(p_token text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_user_email text;
  v_hash text;
  v_inv public.workspace_invitations;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select lower(email) into v_user_email
    from auth.users
   where id = v_user_id;

  v_hash := encode(digest(trim(coalesce(p_token, '')), 'sha256'), 'hex');

  select * into v_inv
    from public.workspace_invitations
   where token_hash = v_hash;

  if not found then
    raise exception 'Invalid invitation token';
  end if;

  if lower(v_inv.email) <> v_user_email then
    raise exception 'This invitation was issued to a different email address';
  end if;

  if v_inv.status = 'pending' then
    update public.workspace_invitations
       set status = 'rejected'
     where id = v_inv.id;
  end if;

  return true;
end;
$$;

revoke all on function public.reject_workspace_invitation(text) from public;
grant execute on function public.reject_workspace_invitation(text) to authenticated;

create or replace function public.revoke_workspace_invitation(p_invitation_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid;
  v_inv public.workspace_invitations;
begin
  v_actor_id := auth.uid();
  if v_actor_id is null then
    raise exception 'Authentication required';
  end if;

  select * into v_inv
    from public.workspace_invitations
   where id = p_invitation_id;

  if not found then
    raise exception 'Invitation not found';
  end if;

  if not public.is_workspace_admin(v_inv.workspace_id) then
    raise exception 'Insufficient permissions to revoke invitation';
  end if;

  update public.workspace_invitations
     set status = 'revoked'
   where id = p_invitation_id
     and status = 'pending';

  return true;
end;
$$;

revoke all on function public.revoke_workspace_invitation(uuid) from public;
grant execute on function public.revoke_workspace_invitation(uuid) to authenticated;
