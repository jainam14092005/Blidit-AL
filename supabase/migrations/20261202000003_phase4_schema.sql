-- BILDIT AI — Phase 4: Real Business Discovery, Enrichment, Website Auditing & Lead Generation Schema
-- Reconciles cleanly with Phase 1, Phase 2, and Phase 3 migrations (including existing public.leads).

create extension if not exists pgcrypto;

-- Safely attempt pgmq extension for durable background job queues where supported by Supabase
do $$
begin
  create extension if not exists pgmq;
exception when others then
  raise notice 'pgmq extension not available in this Postgres environment; research_jobs table fallback remains active.';
end $$;

-- ============================================================================
-- 1. DISCOVERY & SCORING CONFIGURATION (Configurable, Zero Hardcoded Pilot Lock)
-- ============================================================================
create table if not exists public.workspace_discovery_settings (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  default_city text not null default 'Bengaluru',
  default_country text not null default 'India',
  default_currency text not null default 'INR',
  default_industries jsonb not null default '["Restaurants","Cafes","Retail","Healthcare","Beauty & Wellness","Education","Small Businesses","Startups"]'::jsonb,
  scoring_weights jsonb not null default '{
    "digital_gap": 30,
    "business_fit": 20,
    "growth_signal": 20,
    "contactability": 15,
    "data_confidence": 15
  }'::jsonb,
  default_deal_values jsonb not null default '{
    "website_redesign": 45000,
    "seo_optimization": 25000,
    "local_marketing": 30000,
    "custom_software": 120000
  }'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_workspace_discovery_settings_updated_at on public.workspace_discovery_settings;
create trigger trg_workspace_discovery_settings_updated_at
before update on public.workspace_discovery_settings
for each row execute function public.set_updated_at();

-- ============================================================================
-- 2. BUSINESSES & PROVENANCE
-- ============================================================================
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  name text not null check (char_length(trim(name)) between 1 and 240),
  normalized_name text not null default '',
  category text not null default '',
  subcategories jsonb not null default '[]'::jsonb,
  description text not null default '',
  address text not null default '',
  locality text not null default '',
  city text not null default '',
  state text not null default '',
  postal_code text not null default '',
  country text not null default '',
  latitude numeric(10, 7),
  longitude numeric(10, 7),
  website text,
  normalized_domain text,
  phone text,
  normalized_phone text,
  email text,
  google_place_id text,
  primary_source text not null default 'manual'
    check (primary_source in ('google_places', 'licensed_api', 'public_registry', 'csv_import', 'manual', 'web_crawl')),
  rating numeric(3, 2) check (rating is null or (rating >= 0 and rating <= 5)),
  review_count integer not null default 0 check (review_count >= 0),
  price_level text,
  business_status text not null default 'unknown'
    check (business_status in ('operational', 'closed_temporarily', 'closed_permanently', 'unknown')),
  verification_status text not null default 'unverified'
    check (verification_status in ('verified', 'partially_verified', 'unverified', 'unreachable', 'manual_review')),
  digital_presence_tier text not null default 'unknown'
    check (digital_presence_tier in ('none', 'weak', 'moderate', 'strong', 'unknown')),
  confidence_score numeric(4, 3) not null default 0.500 check (confidence_score >= 0 and confidence_score <= 1),
  metadata jsonb not null default '{}'::jsonb,
  discovered_at timestamptz not null default now(),
  last_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_businesses_workspace_city_cat
  on public.businesses (workspace_id, city, category, discovered_at desc);

create unique index if not exists uq_businesses_workspace_place_id
  on public.businesses (workspace_id, google_place_id)
  where google_place_id is not null and google_place_id <> '';

create index if not exists idx_businesses_workspace_domain
  on public.businesses (workspace_id, normalized_domain)
  where normalized_domain is not null and normalized_domain <> '';

create index if not exists idx_businesses_fts
  on public.businesses using gin (
    to_tsvector('english', coalesce(name, '') || ' ' || coalesce(category, '') || ' ' || coalesce(city, '') || ' ' || coalesce(locality, ''))
  );

drop trigger if exists trg_businesses_updated_at on public.businesses;
create trigger trg_businesses_updated_at
before update on public.businesses
for each row execute function public.set_updated_at();

create table if not exists public.business_sources (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  provider text not null,
  external_id text,
  source_url text,
  source_type text not null default 'api'
    check (source_type in ('api', 'website', 'directory', 'import', 'manual')),
  attribution_text text not null default '',
  retention_policy text not null default 'workspace_standard'
    check (retention_policy in ('place_id_only', 'ephemeral_cache', 'workspace_standard', 'export_allowed')),
  can_export boolean not null default false,
  field_provenance jsonb not null default '{}'::jsonb,
  raw_snapshot jsonb not null default '{}'::jsonb,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_business_sources_business
  on public.business_sources (business_id, provider, fetched_at desc);

create table if not exists public.business_contacts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  contact_type text not null check (contact_type in ('email', 'phone', 'whatsapp', 'contact_form', 'person')),
  contact_value text not null check (char_length(trim(contact_value)) between 1 and 320),
  contact_name text,
  role_title text,
  source_url text,
  provider text not null default 'web_crawl',
  verification_status text not null default 'unverified'
    check (verification_status in ('verified', 'likely_valid', 'unverified', 'invalid', 'bounced')),
  confidence numeric(4, 3) not null default 0.500 check (confidence >= 0 and confidence <= 1),
  is_public boolean not null default true,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, contact_type, contact_value)
);

create index if not exists idx_business_contacts_workspace_business
  on public.business_contacts (workspace_id, business_id);

drop trigger if exists trg_business_contacts_updated_at on public.business_contacts;
create trigger trg_business_contacts_updated_at
before update on public.business_contacts
for each row execute function public.set_updated_at();

create table if not exists public.business_social_links (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  platform text not null check (platform in ('instagram', 'facebook', 'linkedin', 'x', 'youtube', 'whatsapp', 'other')),
  url text not null,
  handle text,
  source_url text,
  verified boolean not null default false,
  discovered_at timestamptz not null default now(),
  unique (business_id, platform, url)
);

-- ============================================================================
-- 3. RESEARCH SEARCHES & DURABLE BACKGROUND JOBS
-- ============================================================================
create table if not exists public.research_searches (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  query_text text not null default '',
  city text not null default '',
  country text not null default '',
  industry text not null default '',
  filters jsonb not null default '{}'::jsonb,
  provider_used text not null default 'google_places',
  total_found integer not null default 0 check (total_found >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'running', 'completed', 'partial', 'failed')),
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_research_searches_workspace_created
  on public.research_searches (workspace_id, created_at desc);

create table if not exists public.research_jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  search_id uuid references public.research_searches(id) on delete set null,
  job_type text not null
    check (job_type in ('discovery', 'enrichment', 'website_audit', 'verification', 'lead_scoring', 'csv_import', 'csv_export')),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'completed', 'partial', 'failed', 'cancelled')),
  progress_percent integer not null default 0 check (progress_percent >= 0 and progress_percent <= 100),
  total_items integer not null default 0 check (total_items >= 0),
  processed_items integer not null default 0 check (processed_items >= 0),
  failed_items integer not null default 0 check (failed_items >= 0),
  payload jsonb not null default '{}'::jsonb,
  result_summary jsonb not null default '{}'::jsonb,
  error_message text,
  pgmq_msg_id bigint,
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 3 check (max_attempts >= 1),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_research_jobs_workspace_status
  on public.research_jobs (workspace_id, status, created_at desc);

drop trigger if exists trg_research_jobs_updated_at on public.research_jobs;
create trigger trg_research_jobs_updated_at
before update on public.research_jobs
for each row execute function public.set_updated_at();

-- ============================================================================
-- 4. WEBSITE AUDITS & VERIFICATIONS
-- ============================================================================
create table if not exists public.website_audits (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  audited_by uuid references auth.users(id) on delete set null,
  url_audited text not null,
  final_url text,
  audit_status text not null default 'completed'
    check (audit_status in ('completed', 'unreachable', 'blocked_ssrf', 'timeout', 'error')),
  http_status integer,
  reachable boolean not null default false,
  has_ssl boolean not null default false,
  ssl_valid boolean not null default false,
  has_viewport_meta boolean not null default false,
  mobile_friendly boolean not null default false,
  page_load_ms integer,
  ttfb_ms integer,
  pagespeed_mobile_score integer check (pagespeed_mobile_score is null or (pagespeed_mobile_score >= 0 and pagespeed_mobile_score <= 100)),
  pagespeed_desktop_score integer check (pagespeed_desktop_score is null or (pagespeed_desktop_score >= 0 and pagespeed_desktop_score <= 100)),
  has_title boolean not null default false,
  has_meta_description boolean not null default false,
  has_h1 boolean not null default false,
  has_structured_data boolean not null default false,
  has_contact_form boolean not null default false,
  has_chat_widget boolean not null default false,
  has_analytics boolean not null default false,
  cms_detected text,
  copyright_year integer,
  outdated_signals jsonb not null default '[]'::jsonb,
  digital_gaps jsonb not null default '[]'::jsonb,
  opportunity_tags jsonb not null default '[]'::jsonb,
  modernization_score integer check (modernization_score is null or (modernization_score >= 0 and modernization_score <= 100)),
  raw_metrics jsonb not null default '{}'::jsonb,
  error_reason text,
  audited_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_website_audits_workspace_business
  on public.website_audits (workspace_id, business_id, audited_at desc);

create table if not exists public.business_verifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  verification_type text not null
    check (verification_type in ('website_http', 'dns_mx', 'phone_format', 'email_mx', 'place_status', 'manual')),
  status text not null
    check (status in ('verified', 'unverified', 'unreachable', 'invalid', 'manual_review')),
  confidence numeric(4, 3) not null default 0.500 check (confidence >= 0 and confidence <= 1),
  evidence jsonb not null default '{}'::jsonb,
  source_url text,
  checked_by uuid references auth.users(id) on delete set null,
  checked_at timestamptz not null default now()
);

create index if not exists idx_business_verifications_business
  on public.business_verifications (business_id, verification_type, checked_at desc);

-- ============================================================================
-- 5. EXTEND EXISTING PHASE 3 public.leads & ADD CRM NOTES, TAGS, DEDUP, SUPPRESSION
-- ============================================================================
alter table public.leads
  add column if not exists business_id uuid references public.businesses(id) on delete set null,
  add column if not exists status text not null default 'new',
  add column if not exists score_version text not null default 'v1',
  add column if not exists opportunity_summary text not null default '',
  add column if not exists assigned_to uuid references auth.users(id) on delete set null,
  add column if not exists next_action text,
  add column if not exists next_action_at timestamptz,
  add column if not exists estimated_deal_value numeric(12, 2),
  add column if not exists currency text not null default 'INR';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'leads_status_check'
  ) then
    alter table public.leads
      add constraint leads_status_check
      check (status in ('new', 'qualified', 'contacted', 'proposal', 'won', 'lost', 'archived'));
  end if;
end $$;

create index if not exists idx_leads_workspace_business
  on public.leads (workspace_id, business_id);

create index if not exists idx_leads_workspace_status_score
  on public.leads (workspace_id, status, lead_score desc);

create table if not exists public.lead_notes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  note_type text not null default 'note' check (note_type in ('note', 'call', 'email', 'meeting', 'system')),
  content text not null check (char_length(trim(content)) between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_lead_notes_lead
  on public.lead_notes (lead_id, created_at desc);

drop trigger if exists trg_lead_notes_updated_at on public.lead_notes;
create trigger trg_lead_notes_updated_at
before update on public.lead_notes
for each row execute function public.set_updated_at();

create table if not exists public.lead_tags (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 48),
  color text not null default '#073B50',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists uq_lead_tags_workspace_name
  on public.lead_tags (workspace_id, lower(name));

create table if not exists public.lead_tag_assignments (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  tag_id uuid not null references public.lead_tags(id) on delete cascade,
  assigned_by uuid references auth.users(id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (lead_id, tag_id)
);

create table if not exists public.duplicate_groups (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  canonical_business_id uuid references public.businesses(id) on delete set null,
  resolution_status text not null default 'pending'
    check (resolution_status in ('pending', 'merged', 'dismissed')),
  resolved_by uuid references auth.users(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.duplicate_candidates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  group_id uuid not null references public.duplicate_groups(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  match_reason text not null,
  similarity_score numeric(4, 3) not null default 0.800 check (similarity_score >= 0 and similarity_score <= 1),
  created_at timestamptz not null default now(),
  unique (group_id, business_id)
);

create table if not exists public.do_not_pursue (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  business_id uuid references public.businesses(id) on delete set null,
  normalized_domain text,
  normalized_phone text,
  email text,
  google_place_id text,
  reason text not null default '',
  added_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists idx_do_not_pursue_workspace
  on public.do_not_pursue (workspace_id, normalized_domain, google_place_id);

-- ============================================================================
-- 6. PROVIDER CONFIGS (NO SECRETS), USAGE LOGS, IMPORT/EXPORT JOBS
-- ============================================================================
create table if not exists public.provider_configs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  provider_id text not null check (provider_id in ('google_places', 'pagespeed_insights', 'licensed_api', 'csv_import', 'website_crawler')),
  display_name text not null,
  is_enabled boolean not null default true,
  priority integer not null default 10,
  rate_limit_per_min integer not null default 60 check (rate_limit_per_min > 0),
  retention_policy text not null default 'workspace_standard'
    check (retention_policy in ('place_id_only', 'ephemeral_cache', 'workspace_standard', 'export_allowed')),
  capabilities jsonb not null default '{}'::jsonb,
  policy_flags jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists uq_provider_configs_scope
  on public.provider_configs (coalesce(workspace_id, '00000000-0000-0000-0000-000000000000'::uuid), provider_id);

drop trigger if exists trg_provider_configs_updated_at on public.provider_configs;
create trigger trg_provider_configs_updated_at
before update on public.provider_configs
for each row execute function public.set_updated_at();

insert into public.provider_configs (workspace_id, provider_id, display_name, is_enabled, priority, rate_limit_per_min, retention_policy, capabilities, policy_flags)
values
  (null, 'google_places', 'Google Places API (New)', true, 1, 60, 'place_id_only',
   '{"search": true, "details": true, "geo": true, "ratings": true}'::jsonb,
   '{"can_display": true, "can_cache_ephemeral": true, "can_bulk_export": false, "requires_attribution": true}'::jsonb),
  (null, 'pagespeed_insights', 'Google PageSpeed Insights', true, 2, 30, 'workspace_standard',
   '{"performance_audit": true, "mobile_score": true, "desktop_score": true}'::jsonb,
   '{"can_display": true, "can_persist_metrics": true, "can_bulk_export": true}'::jsonb),
  (null, 'website_crawler', 'BILDIT Public Website Auditor', true, 3, 20, 'workspace_standard',
   '{"html_audit": true, "seo_audit": true, "contact_extraction": true, "ssrf_protected": true}'::jsonb,
   '{"can_display": true, "can_persist_metrics": true, "can_bulk_export": true, "respects_robots": true}'::jsonb),
  (null, 'licensed_api', 'Licensed Business Directory Adapter', false, 4, 60, 'export_allowed',
   '{"search": true, "enrichment": true, "firmographics": true}'::jsonb,
   '{"can_display": true, "can_persist_metrics": true, "can_bulk_export": true}'::jsonb),
  (null, 'csv_import', 'Workspace CSV / Spreadsheet Import', true, 5, 120, 'export_allowed',
   '{"import": true, "normalization": true, "deduplication": true}'::jsonb,
   '{"can_display": true, "can_persist_metrics": true, "can_bulk_export": true}'::jsonb)
on conflict do nothing;

create table if not exists public.provider_usage_logs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  provider_id text not null,
  operation text not null,
  request_count integer not null default 1 check (request_count >= 0),
  result_count integer not null default 0 check (result_count >= 0),
  cache_hit boolean not null default false,
  latency_ms integer check (latency_ms is null or latency_ms >= 0),
  estimated_cost_usd numeric(10, 6) not null default 0,
  status text not null default 'success' check (status in ('success', 'error', 'rate_limited', 'cached')),
  error_code text,
  created_at timestamptz not null default now()
);

create index if not exists idx_provider_usage_workspace_created
  on public.provider_usage_logs (workspace_id, provider_id, created_at desc);

create table if not exists public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  file_name text not null,
  total_rows integer not null default 0 check (total_rows >= 0),
  imported_rows integer not null default 0 check (imported_rows >= 0),
  duplicate_rows integer not null default 0 check (duplicate_rows >= 0),
  failed_rows integer not null default 0 check (failed_rows >= 0),
  column_mapping jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'running', 'completed', 'failed')),
  error_summary jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.export_jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  format text not null default 'csv' check (format in ('csv', 'json')),
  row_count integer not null default 0 check (row_count >= 0),
  filters jsonb not null default '{}'::jsonb,
  excluded_restricted_fields jsonb not null default '[]'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'completed', 'failed')),
  storage_path text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
