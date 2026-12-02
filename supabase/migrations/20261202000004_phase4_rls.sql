-- BILDIT AI — Phase 4 Row Level Security Policies
-- Enforces strict workspace tenant isolation on every Phase 4 table.

alter table public.workspace_discovery_settings enable row level security;
alter table public.businesses enable row level security;
alter table public.business_sources enable row level security;
alter table public.business_contacts enable row level security;
alter table public.business_social_links enable row level security;
alter table public.research_searches enable row level security;
alter table public.research_jobs enable row level security;
alter table public.website_audits enable row level security;
alter table public.business_verifications enable row level security;
alter table public.lead_notes enable row level security;
alter table public.lead_tags enable row level security;
alter table public.lead_tag_assignments enable row level security;
alter table public.duplicate_groups enable row level security;
alter table public.duplicate_candidates enable row level security;
alter table public.do_not_pursue enable row level security;
alter table public.provider_configs enable row level security;
alter table public.provider_usage_logs enable row level security;
alter table public.import_jobs enable row level security;
alter table public.export_jobs enable row level security;

-- workspace_discovery_settings
drop policy if exists wds_select on public.workspace_discovery_settings;
create policy wds_select on public.workspace_discovery_settings
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists wds_upsert on public.workspace_discovery_settings;
create policy wds_upsert on public.workspace_discovery_settings
  for all
  using (public.is_workspace_admin(workspace_id))
  with check (public.is_workspace_admin(workspace_id));

-- businesses
drop policy if exists businesses_select on public.businesses;
create policy businesses_select on public.businesses
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists businesses_insert on public.businesses;
create policy businesses_insert on public.businesses
  for insert with check (public.is_workspace_member(workspace_id));

drop policy if exists businesses_update on public.businesses;
create policy businesses_update on public.businesses
  for update
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

drop policy if exists businesses_delete on public.businesses;
create policy businesses_delete on public.businesses
  for delete using (public.is_workspace_admin(workspace_id));

-- business_sources
drop policy if exists business_sources_select on public.business_sources;
create policy business_sources_select on public.business_sources
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists business_sources_insert on public.business_sources;
create policy business_sources_insert on public.business_sources
  for insert with check (public.is_workspace_member(workspace_id));

drop policy if exists business_sources_delete on public.business_sources;
create policy business_sources_delete on public.business_sources
  for delete using (public.is_workspace_admin(workspace_id));

-- business_contacts
drop policy if exists business_contacts_select on public.business_contacts;
create policy business_contacts_select on public.business_contacts
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists business_contacts_write on public.business_contacts;
create policy business_contacts_write on public.business_contacts
  for all
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

-- business_social_links
drop policy if exists business_social_links_select on public.business_social_links;
create policy business_social_links_select on public.business_social_links
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists business_social_links_write on public.business_social_links;
create policy business_social_links_write on public.business_social_links
  for all
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

-- research_searches
drop policy if exists research_searches_select on public.research_searches;
create policy research_searches_select on public.research_searches
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists research_searches_insert on public.research_searches;
create policy research_searches_insert on public.research_searches
  for insert with check (
    public.is_workspace_member(workspace_id)
    and created_by = auth.uid()
  );

drop policy if exists research_searches_update on public.research_searches;
create policy research_searches_update on public.research_searches
  for update
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

-- research_jobs
drop policy if exists research_jobs_select on public.research_jobs;
create policy research_jobs_select on public.research_jobs
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists research_jobs_insert on public.research_jobs;
create policy research_jobs_insert on public.research_jobs
  for insert with check (
    public.is_workspace_member(workspace_id)
    and created_by = auth.uid()
  );

drop policy if exists research_jobs_update on public.research_jobs;
create policy research_jobs_update on public.research_jobs
  for update
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

-- website_audits
drop policy if exists website_audits_select on public.website_audits;
create policy website_audits_select on public.website_audits
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists website_audits_insert on public.website_audits;
create policy website_audits_insert on public.website_audits
  for insert with check (public.is_workspace_member(workspace_id));

-- business_verifications
drop policy if exists business_verifications_select on public.business_verifications;
create policy business_verifications_select on public.business_verifications
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists business_verifications_insert on public.business_verifications;
create policy business_verifications_insert on public.business_verifications
  for insert with check (public.is_workspace_member(workspace_id));

-- lead_notes
drop policy if exists lead_notes_select on public.lead_notes;
create policy lead_notes_select on public.lead_notes
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists lead_notes_insert on public.lead_notes;
create policy lead_notes_insert on public.lead_notes
  for insert with check (
    public.is_workspace_member(workspace_id)
    and author_id = auth.uid()
  );

drop policy if exists lead_notes_update on public.lead_notes;
create policy lead_notes_update on public.lead_notes
  for update
  using (public.is_workspace_member(workspace_id) and author_id = auth.uid())
  with check (public.is_workspace_member(workspace_id) and author_id = auth.uid());

drop policy if exists lead_notes_delete on public.lead_notes;
create policy lead_notes_delete on public.lead_notes
  for delete using (
    public.is_workspace_member(workspace_id)
    and (author_id = auth.uid() or public.is_workspace_admin(workspace_id))
  );

-- lead_tags & lead_tag_assignments
drop policy if exists lead_tags_select on public.lead_tags;
create policy lead_tags_select on public.lead_tags
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists lead_tags_write on public.lead_tags;
create policy lead_tags_write on public.lead_tags
  for all
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

drop policy if exists lead_tag_assignments_select on public.lead_tag_assignments;
create policy lead_tag_assignments_select on public.lead_tag_assignments
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists lead_tag_assignments_write on public.lead_tag_assignments;
create policy lead_tag_assignments_write on public.lead_tag_assignments
  for all
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

-- duplicate_groups & duplicate_candidates
drop policy if exists duplicate_groups_select on public.duplicate_groups;
create policy duplicate_groups_select on public.duplicate_groups
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists duplicate_groups_write on public.duplicate_groups;
create policy duplicate_groups_write on public.duplicate_groups
  for all
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

drop policy if exists duplicate_candidates_select on public.duplicate_candidates;
create policy duplicate_candidates_select on public.duplicate_candidates
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists duplicate_candidates_write on public.duplicate_candidates;
create policy duplicate_candidates_write on public.duplicate_candidates
  for all
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

-- do_not_pursue (suppression list)
drop policy if exists do_not_pursue_select on public.do_not_pursue;
create policy do_not_pursue_select on public.do_not_pursue
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists do_not_pursue_insert on public.do_not_pursue;
create policy do_not_pursue_insert on public.do_not_pursue
  for insert with check (
    public.is_workspace_member(workspace_id)
    and added_by = auth.uid()
  );

drop policy if exists do_not_pursue_delete on public.do_not_pursue;
create policy do_not_pursue_delete on public.do_not_pursue
  for delete using (public.is_workspace_admin(workspace_id));

-- provider_configs (global read-only for authenticated users; workspace overrides admin-only)
drop policy if exists provider_configs_select on public.provider_configs;
create policy provider_configs_select on public.provider_configs
  for select using (
    workspace_id is null
    or public.is_workspace_member(workspace_id)
  );

drop policy if exists provider_configs_admin_write on public.provider_configs;
create policy provider_configs_admin_write on public.provider_configs
  for all
  using (workspace_id is not null and public.is_workspace_admin(workspace_id))
  with check (workspace_id is not null and public.is_workspace_admin(workspace_id));

-- provider_usage_logs
drop policy if exists provider_usage_logs_select on public.provider_usage_logs;
create policy provider_usage_logs_select on public.provider_usage_logs
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists provider_usage_logs_insert on public.provider_usage_logs;
create policy provider_usage_logs_insert on public.provider_usage_logs
  for insert with check (public.is_workspace_member(workspace_id));

-- import_jobs & export_jobs
drop policy if exists import_jobs_select on public.import_jobs;
create policy import_jobs_select on public.import_jobs
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists import_jobs_insert on public.import_jobs;
create policy import_jobs_insert on public.import_jobs
  for insert with check (
    public.is_workspace_member(workspace_id)
    and created_by = auth.uid()
  );

drop policy if exists export_jobs_select on public.export_jobs;
create policy export_jobs_select on public.export_jobs
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists export_jobs_insert on public.export_jobs;
create policy export_jobs_insert on public.export_jobs
  for insert with check (
    public.is_workspace_member(workspace_id)
    and created_by = auth.uid()
  );
