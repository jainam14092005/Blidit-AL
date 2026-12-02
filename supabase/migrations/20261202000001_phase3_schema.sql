-- ============================================================================
-- BILDIT AI — Phase 3 Database Schema Migration
-- Enables pgvector & PostgreSQL Full-Text Search
-- Extends: conversations, messages
-- Adds: ai_provider_configs, agent_runs, tool_calls, conversation_summaries,
--       conversation_memories, ai_usage_logs, research_reports, leads
-- ============================================================================

create extension if not exists "vector";

-- ----------------------------------------------------------------------------
-- 1. Extend conversations & messages for Phase 3 provider/streaming metadata
-- ----------------------------------------------------------------------------
alter table public.conversations
  add column if not exists status text not null default 'active'
    check (status in ('active', 'archived', 'completed')),
  add column if not exists model_provider text not null default 'openai',
  add column if not exists model_name text not null default 'gpt-4o-mini';

update public.conversations
   set model_name = model
 where model is not null
   and model_name = 'gpt-4o-mini'
   and model <> 'gpt-4o-mini';

alter table public.messages
  add column if not exists content_type text not null default 'text'
    check (content_type in ('text', 'research_plan', 'tool_summary', 'report', 'error'));

-- Replace Phase 1 status check constraint to support 'interrupted' streams
do $$
declare
  v_constraint_name text;
begin
  select c.conname
    into v_constraint_name
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
   where n.nspname = 'public'
     and t.relname = 'messages'
     and c.contype = 'c'
     and pg_get_constraintdef(c.oid) ilike '%status%';

  if v_constraint_name is not null then
    execute format('alter table public.messages drop constraint %I', v_constraint_name);
  end if;
end;
$$;

alter table public.messages
  add constraint messages_status_check
  check (status in ('streaming', 'completed', 'stopped', 'interrupted', 'error'));

-- Full-text search indexes for fast conversation & message lookup
create index if not exists idx_conversations_title_fts
  on public.conversations using gin (to_tsvector('english', coalesce(title, '')));

create index if not exists idx_messages_content_fts
  on public.messages using gin (to_tsvector('english', coalesce(content, '')));

-- ----------------------------------------------------------------------------
-- 2. ai_provider_configs (NO API keys or secrets stored in this table)
-- ----------------------------------------------------------------------------
create table if not exists public.ai_provider_configs (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('openai', 'anthropic', 'gemini', 'nvidia')),
  model_name text not null,
  display_name text not null,
  is_enabled boolean not null default true,
  supports_streaming boolean not null default true,
  supports_tools boolean not null default true,
  supports_structured_output boolean not null default true,
  context_window integer not null check (context_window >= 2048),
  max_output_tokens integer not null check (max_output_tokens >= 256),
  input_cost_per_million numeric(10, 4) not null default 0.0000,
  output_cost_per_million numeric(10, 4) not null default 0.0000,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, model_name)
);

drop trigger if exists trg_ai_provider_configs_updated_at on public.ai_provider_configs;
create trigger trg_ai_provider_configs_updated_at
  before update on public.ai_provider_configs
  for each row execute function public.set_updated_at();

-- Seed default model configurations (credentials live exclusively in Edge Function secrets)
insert into public.ai_provider_configs (
  provider, model_name, display_name, is_enabled, supports_streaming,
  supports_tools, supports_structured_output, context_window, max_output_tokens,
  input_cost_per_million, output_cost_per_million
)
values
  ('openai', 'gpt-4o-mini', 'GPT-4o Mini', true, true, true, true, 128000, 16384, 0.1500, 0.6000),
  ('openai', 'gpt-4o', 'GPT-4o', true, true, true, true, 128000, 16384, 2.5000, 10.0000),
  ('openai', 'gpt-4.1-mini', 'GPT-4.1 Mini', true, true, true, true, 1047576, 32768, 0.4000, 1.6000),
  ('openai', 'gpt-4.1', 'GPT-4.1', true, true, true, true, 1047576, 32768, 2.0000, 8.0000),
  ('openai', 'o4-mini', 'o4-mini', true, true, true, true, 200000, 100000, 1.1000, 4.4000),
  ('anthropic', 'claude-3-5-sonnet-latest', 'Claude 3.5 Sonnet', true, true, true, true, 200000, 8192, 3.0000, 15.0000),
  ('anthropic', 'claude-3-5-haiku-latest', 'Claude 3.5 Haiku', true, true, true, true, 200000, 8192, 0.8000, 4.0000),
  ('gemini', 'gemini-2.5-flash', 'Gemini 2.5 Flash', true, true, true, true, 1048576, 8192, 0.1500, 0.6000),
  ('gemini', 'gemini-2.5-pro', 'Gemini 2.5 Pro', true, true, true, true, 1048576, 8192, 1.2500, 10.0000),
  ('nvidia', 'meta/llama-3.3-70b-instruct', 'Llama 3.3 70B (NIM)', true, true, true, true, 131072, 4096, 0.0000, 0.0000)
on conflict (provider, model_name) do nothing;

-- ----------------------------------------------------------------------------
-- 3. agent_runs (controlled state machine for research & agent workflows)
-- ----------------------------------------------------------------------------
create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'queued'
    check (status in ('queued', 'planning', 'awaiting_confirmation', 'running', 'paused', 'completed', 'failed', 'cancelled')),
  current_step text not null default 'initialized',
  active_agent text not null default 'conversation_agent',
  idempotency_key text,
  plan_json jsonb,
  error_message text,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_agent_runs_conv_created
  on public.agent_runs(conversation_id, created_at desc);
create index if not exists idx_agent_runs_workspace_status
  on public.agent_runs(workspace_id, status);
create unique index if not exists idx_agent_runs_idempotency
  on public.agent_runs(workspace_id, idempotency_key)
  where idempotency_key is not null;

drop trigger if exists trg_agent_runs_updated_at on public.agent_runs;
create trigger trg_agent_runs_updated_at
  before update on public.agent_runs
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. tool_calls (audit log & deduplication of approved tool executions)
-- ----------------------------------------------------------------------------
create table if not exists public.tool_calls (
  id uuid primary key default gen_random_uuid(),
  agent_run_id uuid references public.agent_runs(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  tool_name text not null,
  arguments jsonb not null default '{}'::jsonb,
  result jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'running', 'completed', 'failed', 'cancelled')),
  error_message text,
  duration_ms integer,
  created_at timestamptz not null default now()
);

create index if not exists idx_tool_calls_run_created
  on public.tool_calls(agent_run_id, created_at asc);
create index if not exists idx_tool_calls_workspace_tool
  on public.tool_calls(workspace_id, tool_name, created_at desc);

-- ----------------------------------------------------------------------------
-- 5. conversation_summaries (rolling context compression)
-- ----------------------------------------------------------------------------
create table if not exists public.conversation_summaries (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null unique references public.conversations(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  summary text not null,
  last_included_message_id uuid references public.messages(id) on delete set null,
  token_count integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_conversation_summaries_workspace
  on public.conversation_summaries(workspace_id, conversation_id);

drop trigger if exists trg_conversation_summaries_updated_at on public.conversation_summaries;
create trigger trg_conversation_summaries_updated_at
  before update on public.conversation_summaries
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. conversation_memories (short-term, long-term, & pgvector semantic memory)
-- ----------------------------------------------------------------------------
create table if not exists public.conversation_memories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  source_conversation_id uuid references public.conversations(id) on delete set null,
  memory_type text not null default 'long_term'
    check (memory_type in ('short_term', 'long_term', 'semantic', 'preference', 'research_constraint')),
  content text not null check (char_length(trim(content)) between 1 and 8000),
  embedding vector(1536),
  confidence numeric(4, 3) not null default 0.800 check (confidence >= 0 and confidence <= 1),
  retention_status text not null default 'active'
    check (retention_status in ('active', 'archived', 'deleted')),
  metadata jsonb not null default '{}'::jsonb,
  last_accessed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_conversation_memories_workspace_user
  on public.conversation_memories(workspace_id, user_id, retention_status, updated_at desc);

create index if not exists idx_conversation_memories_embedding_hnsw
  on public.conversation_memories using hnsw (embedding vector_cosine_ops)
  where embedding is not null;

drop trigger if exists trg_conversation_memories_updated_at on public.conversation_memories;
create trigger trg_conversation_memories_updated_at
  before update on public.conversation_memories
  for each row execute function public.set_updated_at();

-- Vector + workspace-isolated semantic memory lookup RPC
create or replace function public.match_conversation_memories(
  p_workspace_id uuid,
  p_query_embedding vector(1536),
  p_match_count integer default 5,
  p_min_similarity double precision default 0.5
)
returns table (
  id uuid,
  memory_type text,
  content text,
  confidence numeric,
  source_conversation_id uuid,
  similarity double precision,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_workspace_member(p_workspace_id) then
    raise exception 'Forbidden: not a member of this workspace';
  end if;

  return query
  select
    cm.id,
    cm.memory_type,
    cm.content,
    cm.confidence,
    cm.source_conversation_id,
    1 - (cm.embedding <=> p_query_embedding) as similarity,
    cm.created_at
  from public.conversation_memories cm
  where cm.workspace_id = p_workspace_id
    and cm.user_id = v_user_id
    and cm.retention_status = 'active'
    and cm.embedding is not null
    and 1 - (cm.embedding <=> p_query_embedding) >= p_min_similarity
  order by cm.embedding <=> p_query_embedding
  limit greatest(1, least(coalesce(p_match_count, 5), 20));
end;
$$;

revoke all on function public.match_conversation_memories(uuid, vector, integer, double precision) from public;
grant execute on function public.match_conversation_memories(uuid, vector, integer, double precision) to authenticated;

-- ----------------------------------------------------------------------------
-- 7. ai_usage_logs (server-recorded token & cost telemetry)
-- ----------------------------------------------------------------------------
create table if not exists public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  provider text not null,
  model text not null,
  input_tokens integer,
  output_tokens integer,
  estimated_cost numeric(12, 6),
  duration_ms integer,
  request_status text not null default 'completed'
    check (request_status in ('completed', 'interrupted', 'stopped', 'failed', 'rate_limited')),
  error_code text,
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_usage_logs_workspace_created
  on public.ai_usage_logs(workspace_id, created_at desc);
create index if not exists idx_ai_usage_logs_user_created
  on public.ai_usage_logs(user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 8. research_reports & leads (evidence-backed Phase 3 intelligence storage)
-- ----------------------------------------------------------------------------
create table if not exists public.research_reports (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  agent_run_id uuid references public.agent_runs(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  objective text not null default '',
  summary text not null default '',
  report_data jsonb not null default '{}'::jsonb,
  sources jsonb not null default '[]'::jsonb,
  source_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_research_reports_workspace_created
  on public.research_reports(workspace_id, created_at desc);

drop trigger if exists trg_research_reports_updated_at on public.research_reports;
create trigger trg_research_reports_updated_at
  before update on public.research_reports
  for each row execute function public.set_updated_at();

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  research_report_id uuid references public.research_reports(id) on delete set null,
  created_by uuid not null references auth.users(id) on delete cascade,
  business_name text not null check (char_length(trim(business_name)) between 1 and 200),
  industry text not null default '',
  website text,
  website_status text not null default 'unknown'
    check (website_status in ('verified', 'outdated', 'missing', 'unreachable', 'unknown')),
  city text not null default '',
  country text not null default '',
  public_email text,
  public_phone text,
  lead_score integer check (lead_score >= 0 and lead_score <= 100),
  score_breakdown jsonb not null default '{}'::jsonb,
  qualification_tier text not null default 'cold'
    check (qualification_tier in ('hot', 'warm', 'cold', 'poor_fit')),
  buying_signals jsonb not null default '[]'::jsonb,
  opportunities jsonb not null default '[]'::jsonb,
  sources jsonb not null default '[]'::jsonb,
  last_verified_at timestamptz,
  confidence numeric(4, 3) not null default 0.500 check (confidence >= 0 and confidence <= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_leads_workspace_score
  on public.leads(workspace_id, lead_score desc nulls last, created_at desc);
create index if not exists idx_leads_workspace_name
  on public.leads(workspace_id, lower(business_name));

drop trigger if exists trg_leads_updated_at on public.leads;
create trigger trg_leads_updated_at
  before update on public.leads
  for each row execute function public.set_updated_at();
