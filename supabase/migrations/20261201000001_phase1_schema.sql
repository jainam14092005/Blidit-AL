-- ============================================================================
-- BILDIT AI — Phase 1 Database Schema
-- Tables: profiles, workspaces, workspace_members, conversations, messages, ai_settings
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- Shared trigger helper: keep updated_at current
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. profiles
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  job_title text not null default '',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. workspaces
-- ----------------------------------------------------------------------------
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text not null default '',
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_workspaces_owner_id on public.workspaces(owner_id);

create trigger trg_workspaces_updated_at
  before update on public.workspaces
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. workspace_members
-- ----------------------------------------------------------------------------
create table if not exists public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);

create index if not exists idx_workspace_members_user_id on public.workspace_members(user_id);
create index if not exists idx_workspace_members_workspace_id on public.workspace_members(workspace_id);

-- ----------------------------------------------------------------------------
-- 4. conversations
-- ----------------------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New Conversation' check (char_length(title) between 1 and 200),
  model text not null default 'gpt-4o-mini',
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_conversations_workspace_user_updated
  on public.conversations(workspace_id, user_id, updated_at desc);

create trigger trg_conversations_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. messages
-- ----------------------------------------------------------------------------
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('system', 'user', 'assistant')),
  content text not null,
  model text,
  status text not null default 'completed' check (status in ('streaming', 'completed', 'stopped', 'error')),
  token_count integer,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_conversation_created
  on public.messages(conversation_id, created_at asc);
create index if not exists idx_messages_workspace_user
  on public.messages(workspace_id, user_id);

-- Bump conversation.updated_at when a message is inserted or updated
create or replace function public.touch_conversation_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
     set updated_at = now()
   where id = new.conversation_id;
  return new;
end;
$$;

create trigger trg_messages_touch_conversation
  after insert or update on public.messages
  for each row execute function public.touch_conversation_updated_at();

-- ----------------------------------------------------------------------------
-- 6. ai_settings
-- ----------------------------------------------------------------------------
create table if not exists public.ai_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  default_model text not null default 'gpt-4o-mini',
  system_prompt text not null default '',
  temperature numeric(3, 2) not null default 0.70 check (temperature >= 0.00 and temperature <= 2.00),
  max_tokens integer not null default 2048 check (max_tokens >= 128 and max_tokens <= 16384),
  stream_responses boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_ai_settings_user_global
  on public.ai_settings(user_id)
  where workspace_id is null;

create unique index if not exists idx_ai_settings_user_workspace
  on public.ai_settings(user_id, workspace_id)
  where workspace_id is not null;

create trigger trg_ai_settings_updated_at
  before update on public.ai_settings
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Helper: Generate clean unique slug for workspaces
-- ----------------------------------------------------------------------------
create or replace function public.generate_workspace_slug(p_name text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_base text;
  v_suffix text;
begin
  v_base := lower(regexp_replace(trim(p_name), '[^a-zA-Z0-9]+', '-', 'g'));
  v_base := regexp_replace(v_base, '^-+|-+$', '', 'g');
  if v_base = '' then
    v_base := 'workspace';
  end if;
  v_suffix := substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  return left(v_base, 48) || '-' || v_suffix;
end;
$$;

-- ----------------------------------------------------------------------------
-- Auth Trigger: Provision profile, default workspace, membership, & ai_settings
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
  v_ws_id uuid;
  v_ws_name text;
begin
  v_full_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1));

  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), v_full_name)
  on conflict (id) do nothing;

  v_ws_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'workspace_name'), ''),
    'Personal Workspace'
  );

  insert into public.workspaces (name, slug, description, owner_id)
  values (v_ws_name, public.generate_workspace_slug(v_ws_name), 'Default personal AI workspace', new.id)
  returning id into v_ws_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_ws_id, new.id, 'owner');

  insert into public.ai_settings (user_id, workspace_id, default_model, system_prompt, temperature, max_tokens, stream_responses)
  values (new.id, null, 'gpt-4o-mini', '', 0.70, 2048, true)
  on conflict do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- RPC: Atomic workspace creation for authenticated users
-- ----------------------------------------------------------------------------
create or replace function public.create_workspace_with_owner(
  p_name text,
  p_description text default ''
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

  insert into public.workspaces (name, slug, description, owner_id)
  values (
    v_clean_name,
    public.generate_workspace_slug(v_clean_name),
    coalesce(trim(p_description), ''),
    v_user_id
  )
  returning * into v_workspace;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_workspace.id, v_user_id, 'owner');

  return v_workspace;
end;
$$;

revoke all on function public.create_workspace_with_owner(text, text) from public;
grant execute on function public.create_workspace_with_owner(text, text) to authenticated;
