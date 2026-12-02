-- ============================================================================
-- BILDIT AI — Phase 1 Row Level Security (RLS) Policies
-- ============================================================================

-- Helper functions (SECURITY DEFINER avoids infinite recursion on workspace_members)
create or replace function public.is_workspace_member(p_workspace_id uuid)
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
  );
$$;

create or replace function public.is_workspace_admin(p_workspace_id uuid)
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
       and wm.role in ('owner', 'admin')
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public;
grant execute on function public.is_workspace_member(uuid) to authenticated;

revoke all on function public.is_workspace_admin(uuid) from public;
grant execute on function public.is_workspace_admin(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- Enable RLS on all Phase 1 tables
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.ai_settings enable row level security;

-- ----------------------------------------------------------------------------
-- 1. profiles policies
-- ----------------------------------------------------------------------------
create policy "profiles_select_self_or_coworker"
  on public.profiles
  for select
  to authenticated
  using (
    auth.uid() = id
    or exists (
      select 1
        from public.workspace_members wm_self
        join public.workspace_members wm_other
          on wm_self.workspace_id = wm_other.workspace_id
       where wm_self.user_id = auth.uid()
         and wm_other.user_id = profiles.id
    )
  );

create policy "profiles_insert_own"
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- ----------------------------------------------------------------------------
-- 2. workspaces policies
-- ----------------------------------------------------------------------------
create policy "workspaces_select_member"
  on public.workspaces
  for select
  to authenticated
  using (
    public.is_workspace_member(id)
    or auth.uid() = owner_id
  );

create policy "workspaces_insert_owner"
  on public.workspaces
  for insert
  to authenticated
  with check (auth.uid() = owner_id);

create policy "workspaces_update_admin"
  on public.workspaces
  for update
  to authenticated
  using (public.is_workspace_admin(id))
  with check (public.is_workspace_admin(id));

create policy "workspaces_delete_owner"
  on public.workspaces
  for delete
  to authenticated
  using (auth.uid() = owner_id);

-- ----------------------------------------------------------------------------
-- 3. workspace_members policies
-- ----------------------------------------------------------------------------
create policy "workspace_members_select_member"
  on public.workspace_members
  for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "workspace_members_insert_owner_or_admin"
  on public.workspace_members
  for insert
  to authenticated
  with check (
    (
      auth.uid() = user_id
      and exists (
        select 1
          from public.workspaces w
         where w.id = workspace_id
           and w.owner_id = auth.uid()
      )
    )
    or public.is_workspace_admin(workspace_id)
  );

create policy "workspace_members_update_admin"
  on public.workspace_members
  for update
  to authenticated
  using (public.is_workspace_admin(workspace_id))
  with check (public.is_workspace_admin(workspace_id));

create policy "workspace_members_delete_admin_or_self"
  on public.workspace_members
  for delete
  to authenticated
  using (
    role <> 'owner'
    and (
      public.is_workspace_admin(workspace_id)
      or auth.uid() = user_id
    )
  );

-- ----------------------------------------------------------------------------
-- 4. conversations policies (strict workspace membership + user ownership)
-- ----------------------------------------------------------------------------
create policy "conversations_select_own_in_workspace"
  on public.conversations
  for select
  to authenticated
  using (
    auth.uid() = user_id
    and public.is_workspace_member(workspace_id)
  );

create policy "conversations_insert_own_in_workspace"
  on public.conversations
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.is_workspace_member(workspace_id)
  );

create policy "conversations_update_own_in_workspace"
  on public.conversations
  for update
  to authenticated
  using (
    auth.uid() = user_id
    and public.is_workspace_member(workspace_id)
  )
  with check (
    auth.uid() = user_id
    and public.is_workspace_member(workspace_id)
  );

create policy "conversations_delete_own_in_workspace"
  on public.conversations
  for delete
  to authenticated
  using (
    auth.uid() = user_id
    and public.is_workspace_member(workspace_id)
  );

-- ----------------------------------------------------------------------------
-- 5. messages policies (strict workspace + conversation + user ownership)
-- ----------------------------------------------------------------------------
create policy "messages_select_own_in_workspace"
  on public.messages
  for select
  to authenticated
  using (
    auth.uid() = user_id
    and public.is_workspace_member(workspace_id)
    and exists (
      select 1
        from public.conversations c
       where c.id = conversation_id
         and c.user_id = auth.uid()
         and c.workspace_id = messages.workspace_id
    )
  );

create policy "messages_insert_own_in_workspace"
  on public.messages
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.is_workspace_member(workspace_id)
    and exists (
      select 1
        from public.conversations c
       where c.id = conversation_id
         and c.user_id = auth.uid()
         and c.workspace_id = messages.workspace_id
    )
  );

create policy "messages_update_own_in_workspace"
  on public.messages
  for update
  to authenticated
  using (
    auth.uid() = user_id
    and public.is_workspace_member(workspace_id)
  )
  with check (
    auth.uid() = user_id
    and public.is_workspace_member(workspace_id)
    and exists (
      select 1
        from public.conversations c
       where c.id = conversation_id
         and c.user_id = auth.uid()
         and c.workspace_id = messages.workspace_id
    )
  );

create policy "messages_delete_own_in_workspace"
  on public.messages
  for delete
  to authenticated
  using (
    auth.uid() = user_id
    and public.is_workspace_member(workspace_id)
  );

-- ----------------------------------------------------------------------------
-- 6. ai_settings policies
-- ----------------------------------------------------------------------------
create policy "ai_settings_select_own"
  on public.ai_settings
  for select
  to authenticated
  using (
    auth.uid() = user_id
    and (workspace_id is null or public.is_workspace_member(workspace_id))
  );

create policy "ai_settings_insert_own"
  on public.ai_settings
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and (workspace_id is null or public.is_workspace_member(workspace_id))
  );

create policy "ai_settings_update_own"
  on public.ai_settings
  for update
  to authenticated
  using (
    auth.uid() = user_id
    and (workspace_id is null or public.is_workspace_member(workspace_id))
  )
  with check (
    auth.uid() = user_id
    and (workspace_id is null or public.is_workspace_member(workspace_id))
  );

create policy "ai_settings_delete_own"
  on public.ai_settings
  for delete
  to authenticated
  using (auth.uid() = user_id);
