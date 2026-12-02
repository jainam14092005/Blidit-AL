# BILDIT AI — API & Database Contracts (Phase 1 & Phase 2)

## 1. Edge Function: `POST /functions/v1/chat`

### Request Headers
- `Authorization: Bearer <supabase_access_token>` (required)
- `apikey: <supabase_anon_key>` (required by Supabase gateway)
- `Content-Type: application/json`

### Request Body
```json
{
  "workspaceId": "uuid",
  "conversationId": "uuid | null",
  "mode": "send | regenerate",
  "prompt": "string (required when mode === 'send', max 32000 chars)",
  "assistantMessageId": "uuid | null (optional target when mode === 'regenerate')",
  "model": "gpt-4o-mini | gpt-4o | gpt-4.1-mini | gpt-4.1 | o4-mini",
  "temperature": 0.7,
  "maxTokens": 2048,
  "stream": true,
  "systemPrompt": "string (optional, max 4000 chars)"
}
```

### Streaming Response (`text/event-stream`)
Events emitted as `data: <json>\n\n`: `meta`, `delta` (chunked), `done`, `error`.

---

## 2. Phase 2 Database RPCs (`SECURITY DEFINER`)

| RPC | Access | Purpose |
|---|---|---|
| `create_workspace_with_owner(p_name, p_description, p_industry, p_company_size, p_country, p_state, p_city, p_logo_url)` | `authenticated` | Atomically creates a workspace and assigns caller as `owner`. |
| `update_workspace_member_role(p_workspace_id, p_target_user_id, p_new_role)` | `authenticated` | Enforces RBAC role updates; blocks self-role edits and owner tampering. |
| `remove_workspace_member(p_workspace_id, p_target_user_id)` | `authenticated` | Removes a member or allows non-owner self-leave; protects owner. |
| `create_workspace_invitation(p_workspace_id, p_email, p_role, p_expires_in_hours)` | `authenticated` | Generates a random token, stores SHA-256 `token_hash`, returns one-time `invite_token`. |
| `get_invitation_preview(p_token)` | `anon, authenticated` | Safely returns workspace name, role, status, and masked `email_hint` without exposing token hashes. |
| `accept_workspace_invitation(p_token)` | `authenticated` | Validates pending status, expiry, and matching recipient email before adding `workspace_members`. |
| `reject_workspace_invitation(p_token)` | `authenticated` | Marks invitation `rejected` if email matches caller. |
| `revoke_workspace_invitation(p_invitation_id)` | `authenticated` | Allows workspace owner/admin to revoke a pending invitation. |

## 3. Database Tables (Phase 1 & Phase 2)
1. `public.profiles` — User profile (`full_name`, `email`, `avatar_url`, `phone`, `job_title`, `company_name`, `country`, `state`, `city`, `onboarding_completed`).
2. `public.workspaces` — Tenant organizations (`name`, `slug`, `description`, `logo_url`, `industry`, `company_size`, `country`, `state`, `city`, `owner_id`, `created_by`).
3. `public.workspace_members` — Role-scoped membership (`owner`, `admin`, `member`).
4. `public.workspace_invitations` — Secure hashed-token invitations (`email`, `role`, `token_hash`, `status`, `expires_at`).
5. `public.user_preferences` — Theme (`dark`, `light`, `system`), `compact_sidebar`, and notification toggles.
6. `public.conversations` — Workspace-scoped AI conversation threads.
7. `public.messages` — Ordered conversation messages with streaming status & metadata.
8. `public.ai_settings` — Per-user / per-workspace AI model defaults.
