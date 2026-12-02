# BILDIT AI

> **Discover Opportunities. Qualify Leads. Grow Businesses.**

BILDIT AI is a multi-tenant AI SaaS platform built with **React + Vite + React Router + Tailwind CSS**, **Supabase PostgreSQL (with Row Level Security)**, **Supabase Auth**, **Supabase Storage**, and **Supabase Edge Functions**.

This repository currently implements **Phase 1** (Conversational AI Workspace & SSE Streaming) and **Phase 2** (Authentication, User Profile Management, Onboarding Wizard, Multi-Tenant Workspaces, RBAC, and Team Invitations).

---

## Key Features

### Phase 1 — Conversational AI Workspace
- Collapsible sidebar with conversation search and date-grouped history (`Today`, `Yesterday`, `Previous 7 Days`, `Older`).
- Rename & delete conversations, `Ctrl/Cmd + K` shortcut for new chat.
- Real-time SSE streaming responses, stop generation, regenerate response, and copy to clipboard with toast notifications.
- GFM Markdown rendering with syntax-framed code blocks.
- Server-side Edge Function (`/functions/v1/chat`) with JWT auth, workspace membership verification, and provider-independent LLM adapter (`supabase/functions/chat/llmProvider.ts`).

### Phase 2 — Auth, User Management & Multi-Tenant SaaS Foundation
- **Authentication (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/callback`)**:
  - Email/password signup with password strength validation, confirm password, terms acceptance, and email verification handling.
  - Login with remember-email, forgot/reset password recovery, Google OAuth, session persistence, and `ProtectedRoute` guards.
- **5-Step Onboarding Wizard (`/onboarding`)**:
  - Captures user profile, organization details, location, and initial workspace creation before launching the dashboard.
- **Multi-Tenant Workspaces & RBAC (`owner`, `admin`, `member`)**:
  - Create, switch, edit, upload logo, and delete workspaces (owner-only with name confirmation safeguard).
  - Enforced via PostgreSQL RLS policies, `guard_workspace_member_mutation` trigger, and `SECURITY DEFINER` RPCs.
- **Team Invitations (`/invite/:token`)**:
  - Secure SHA-256 hashed invitation tokens, expiry tracking, email-verified acceptance/rejection, and pending invitation revocation.
- **6-Section Settings + AI Model Preferences**:
  - **My Profile**, **Workspace Settings**, **Team Members**, **Security**, **Appearance** (Dark / Light / System), **Notifications**, and **AI Model**.

---

## Setup & Deployment

### 1. Environment Variables
Copy `.env.example` to `.env`:
```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
VITE_APP_NAME=BILDIT AI
```

Configure server-side Edge Function secrets (`supabase/functions/.env.example`):
```env
LLM_API_KEY=sk-your-llm-api-key
LLM_BASE_URL=https://api.openai.com/v1
DEFAULT_LLM_MODEL=gpt-4o-mini
ALLOWED_ORIGIN=http://localhost:5173
```

In Supabase Auth Dashboard, configure Redirect URLs for:
- `http://localhost:5173/auth/callback`
- `http://localhost:5173/reset-password`
- Your production Vercel domain equivalents (e.g. `https://your-app.vercel.app/auth/callback`).

### 2. Database Migrations & Seed
```bash
supabase db push
# Or for local development:
supabase start
supabase db reset
```

### 3. Deploy Edge Function & Frontend
```bash
supabase secrets set --env-file supabase/functions/.env
supabase functions deploy chat
```
Vercel deployment includes [vercel.json](file:///d:/wrok/BILDITT-AL/vercel.json) SPA rewrites for React Router routes.

### 4. Tests, Lint & Build
```bash
npm test
npm run lint
npm run build
```
