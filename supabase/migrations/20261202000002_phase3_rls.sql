-- ============================================================================
-- BILDIT AI — Phase 3 Row Level Security (RLS) Policies
-- ============================================================================

-- 1. ai_provider_configs (read-only for authenticated users; admin/service writes)
alter table public.ai_provider_configs enable row level security;

create policy "ai_provider_configs_select_authenticated"
  on public.ai_provider_configs
  for select
  to authenticated
  using (is_enabled = true);

create policy "ai_provider_configs_no_client_writes"
  on public.ai_provider_configs
  for all
  to authenticated
  using (false)
  with check (false);

-- 2. agent_runs (strict workspace membership + user ownership)
alter table public.agent_runs enable row level security;

create policy "agent_runs_select_own_in_workspace"
  on public.agent_runs
  for select
  to authenticated
  using (
    auth.uid() = user_id
    and public.is_workspace_member(workspace_id)
  );

create policy "agent_runs_insert_own_in_workspace"
  on public.agent_runs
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
         and c.workspace_id = agent_runs.workspace_id
    )
  );

create policy "agent_runs_update_own_in_workspace"
  on public.agent_runs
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

-- 3. tool_calls (strict workspace membership + user ownership)
alter table public.tool_calls enable row level security;

create policy "tool_calls_select_own_in_workspace"
  on public.tool_calls
  for select
  to authenticated
  using (
    auth.uid() = user_id
    and public.is_workspace_member(workspace_id)
  );

create policy "tool_calls_insert_own_in_workspace"
  on public.tool_calls
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.is_workspace_member(workspace_id)
  );

create policy "tool_calls_update_own_in_workspace"
  on public.tool_calls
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

-- 4. conversation_summaries
alter table public.conversation_summaries enable row level security;

create policy "conversation_summaries_select_own_in_workspace"
  on public.conversation_summaries
  for select
  to authenticated
  using (
    auth.uid() = user_id
    and public.is_workspace_member(workspace_id)
  );

create policy "conversation_summaries_insert_own_in_workspace"
  on public.conversation_summaries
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
         and c.workspace_id = conversation_summaries.workspace_id
    )
  );

create policy "conversation_summaries_update_own_in_workspace"
  on public.conversation_summaries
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

-- 5. conversation_memories (strict workspace + user isolation)
alter table public.conversation_memories enable row level security;

create policy "conversation_memories_select_own_in_workspace"
  on public.conversation_memories
  for select
  to authenticated
  using (
    auth.uid() = user_id
    and public.is_workspace_member(workspace_id)
  );

create policy "conversation_memories_insert_own_in_workspace"
  on public.conversation_memories
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.is_workspace_member(workspace_id)
  );

create policy "conversation_memories_update_own_in_workspace"
  on public.conversation_memories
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

create policy "conversation_memories_delete_own_in_workspace"
  on public.conversation_memories
  for delete
  to authenticated
  using (
    auth.uid() = user_id
    and public.is_workspace_member(workspace_id)
  );

-- 6. ai_usage_logs (read-only for authorized user/admin; backend writes via service role)
alter table public.ai_usage_logs enable row level security;

create policy "ai_usage_logs_select_own_or_admin"
  on public.ai_usage_logs
  for select
  to authenticated
  using (
    public.is_workspace_member(workspace_id)
    and (
      auth.uid() = user_id
      or public.is_workspace_admin(workspace_id)
    )
  );

-- Prevent ordinary users from fabricating or tampering with usage logs directly
create policy "ai_usage_logs_no_client_insert"
  on public.ai_usage_logs
  for insert
  to authenticated
  with check (false);

create policy "ai_usage_logs_no_client_update"
  on public.ai_usage_logs
  for update
  to authenticated
  using (false)
  with check (false);

create policy "ai_usage_logs_no_client_delete"
  on public.ai_usage_logs
  for delete
  to authenticated
  using (false);

-- 7. research_reports (workspace-scoped isolation)
alter table public.research_reports enable row level security;

create policy "research_reports_select_member"
  on public.research_reports
  for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "research_reports_insert_member"
  on public.research_reports
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.is_workspace_member(workspace_id)
  );

create policy "research_reports_update_own_or_admin"
  on public.research_reports
  for update
  to authenticated
  using (
    public.is_workspace_member(workspace_id)
    and (auth.uid() = user_id or public.is_workspace_admin(workspace_id))
  )
  with check (
    public.is_workspace_member(workspace_id)
    and (auth.uid() = user_id or public.is_workspace_admin(workspace_id))
  );

create policy "research_reports_delete_own_or_admin"
  on public.research_reports
  for delete
  to authenticated
  using (
    public.is_workspace_member(workspace_id)
    and (auth.uid() = user_id or public.is_workspace_admin(workspace_id))
  );

-- 8. leads (workspace-scoped isolation)
alter table public.leads enable row level security;

create policy "leads_select_member"
  on public.leads
  for select
  to authenticated
  using (public.is_workspace_member(workspace_id));

create policy "leads_insert_member"
  on public.leads
  for insert
  to authenticated
  with check (
    auth.uid() = created_by
    and public.is_workspace_member(workspace_id)
  );

create policy "leads_update_member"
  on public.leads
  for update
  to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create policy "leads_delete_admin_or_creator"
  on public.leads
  for delete
  to authenticated
  using (
    public.is_workspace_member(workspace_id)
    and (auth.uid() = created_by or public.is_workspace_admin(workspace_id))
  );
