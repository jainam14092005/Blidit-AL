-- ============================================================================
-- BILDIT AI — Phase 1 & 2 Development Seed Data
-- Safe & idempotent seed for local Supabase development (`supabase db reset`).
-- ============================================================================

do $$
declare
  v_demo_user_id uuid := '00000000-0000-4000-8000-000000000001';
  v_demo_ws_id uuid;
  v_demo_conv_id uuid := '00000000-0000-4000-8000-000000000101';
begin
  if not exists (select 1 from auth.users where id = v_demo_user_id) then
    insert into auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at
    )
    values (
      '00000000-0000-0000-0000-000000000000',
      v_demo_user_id,
      'authenticated',
      'authenticated',
      'demo@bildit.ai',
      crypt('BilditDemo123!', gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Demo Builder","workspace_name":"BILDIT Demo Lab"}'::jsonb,
      now(),
      now()
    );
  end if;

  update public.profiles
     set company_name = 'BILDIT Labs',
         job_title = 'Principal Architect',
         country = 'India',
         state = 'Karnataka',
         city = 'Bengaluru',
         onboarding_completed = true
   where id = v_demo_user_id;

  select wm.workspace_id
    into v_demo_ws_id
    from public.workspace_members wm
   where wm.user_id = v_demo_user_id
   order by wm.created_at asc
   limit 1;

  if v_demo_ws_id is not null then
    update public.workspaces
       set industry = 'Software & SaaS',
           company_size = '11-50 employees',
           country = 'India',
           state = 'Karnataka',
           city = 'Bengaluru'
     where id = v_demo_ws_id;
  end if;

  if v_demo_ws_id is not null and not exists (select 1 from public.conversations where id = v_demo_conv_id) then
    insert into public.conversations (id, workspace_id, user_id, title, model)
    values (
      v_demo_conv_id,
      v_demo_ws_id,
      v_demo_user_id,
      'Phase 2 Multi-Tenant Workspace Verification',
      'gpt-4o-mini'
    );

    insert into public.messages (conversation_id, workspace_id, user_id, role, content, model, status)
    values
      (
        v_demo_conv_id,
        v_demo_ws_id,
        v_demo_user_id,
        'user',
        'Summarize how BILDIT AI isolates workspace conversations in PostgreSQL.',
        'gpt-4o-mini',
        'completed'
      ),
      (
        v_demo_conv_id,
        v_demo_ws_id,
        v_demo_user_id,
        'assistant',
        E'BILDIT AI enforces strict multi-tenant isolation at the database layer:\n\n1. **Membership Gate**: `is_workspace_member(workspace_id)` verifies `auth.uid()` belongs to `workspace_members`.\n2. **Row Level Security (RLS)**: Enabled on `profiles`, `workspaces`, `workspace_members`, `workspace_invitations`, `user_preferences`, `conversations`, `messages`, and `ai_settings`.\n3. **RBAC Enforcement**: Owner, Admin, and Member permissions are enforced via PostgreSQL triggers and `SECURITY DEFINER` RPCs.',
        'gpt-4o-mini',
        'completed'
      );
  end if;
end;
$$;
