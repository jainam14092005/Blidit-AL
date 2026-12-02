# BILDIT AI — System Architecture (Phase 1 & Phase 2)

## 1. Architectural Overview

BILDIT AI is a multi-tenant AI SaaS platform built with **React + Vite + React Router + Tailwind CSS**, **Supabase PostgreSQL** with strict **Row Level Security (RLS)**, **Supabase Auth**, **Supabase Storage**, and **Supabase Edge Functions (Deno)**.

```text
+-------------------------------------------------------------------+
|                        Browser Client (React)                     |
|  - Auth Routes (/login, /register, /forgot-password, /reset-password, /auth/callback)
|  - ProtectedRoute + 5-Step OnboardingWizard (/onboarding)         |
|  - AcceptInvitationPage (/invite/:token)                          |
|  - Sidebar (WorkspaceSwitcher, Search, Date-Grouped History, AccountDropdown)
|  - ChatWorkspace (SSE Streaming, Markdown, Copy, Stop, Regen)     |
|  - SettingsDialog (My Profile, Workspace, Team, Security, Appearance, Alerts, AI Model)
|  - ThemeProvider (Dark/Light/System) & ToastProvider              |
+---------------------------------+---------------------------------+
                                  |
         Supabase JS (Anon Key + User JWT)
         +------------+-----------+------------+
         |                                     |
         v                                     v
+------------------------+         +--------------------------------+
|  Supabase PostgreSQL   |         |  Supabase Edge Function: /chat |
|  & Storage             |         |  - Bearer JWT Verification     |
|  - profiles            |         |  - Input Validation            |
|  - workspaces          |         |  - Workspace Membership Check  |
|  - workspace_members   |         |  - Conversation Ownership      |
|  - workspace_invitations         |  - Provider-Independent LLM    |
|  - user_preferences    |         |    Adapter (SSE / JSON)        |
|  - conversations       |         +---------------+----------------+
|  - messages            |                         |
|  - ai_settings         |             Server-Side API Key
|  - avatars / logos     |                         v
+------------------------+         +--------------------------------+
                                   |   Upstream LLM Provider        |
                                   |   (OpenAI-Compatible API)      |
                                   +--------------------------------+
```

## 2. Multi-Tenancy, RBAC & Data Isolation

- **Workspace-Scoped Tenancy**: Users can belong to multiple customer organizations (`workspaces` + `workspace_members`) and switch workspaces seamlessly via `WorkspaceSwitcher`.
- **Three-Tier RBAC**:
  - `owner`: Full workspace control, manage members & admins, workspace settings, billing, delete workspace.
  - `admin`: Manage standard members, workspace settings, invitations (`member`), research, and leads. Cannot transfer ownership or delete the workspace.
  - `member`: Access workspace features, create/manage own conversations and assigned research. Cannot manage members, settings, or billing.
- **Database Enforcement**:
  - RLS enabled on every tenant-owned table (`profiles`, `workspaces`, `workspace_members`, `workspace_invitations`, `user_preferences`, `conversations`, `messages`, `ai_settings`) and storage buckets (`avatars`, `workspace-logos`).
  - Non-recursive `SECURITY DEFINER` helpers (`is_workspace_member`, `is_workspace_admin`, `is_workspace_owner`, `get_workspace_role`) with `SET search_path = public`.
  - Trigger `guard_workspace_member_mutation` blocks self-role escalation, direct `owner` assignment, removing the sole owner, and admin tampering with owners/other admins.
- **Secure Invitations**:
  - Invitations store `sha256` token hashes (`token_hash`) rather than plaintext secrets.
  - `accept_workspace_invitation` verifies the authenticated user's email matches the invitation email before adding membership.

## 3. Security Boundaries

- **Zero Secrets in Frontend**: Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` exist in client code. LLM keys live strictly in Edge Function server environment variables.
- **Upload Validation**: Both frontend (`validateImageUpload`) and Supabase Storage buckets enforce 2 MB max size and `image/png`, `image/jpeg`, `image/webp` MIME types.
