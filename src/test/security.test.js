import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  normalizeErrorMessage,
  validateImageUpload,
  validatePasswordStrength,
} from '@/lib/errorMessages';
import { getPermissionsForRole, WORKSPACE_ROLES } from '@/lib/permissions';
import {
  deriveConversationTitle,
  MAX_PROMPT_LENGTH,
  validateChatRequest,
} from '../../supabase/functions/chat/validation.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

function collectFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full));
    } else if (/\.(js|jsx|ts|tsx|html|css)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('Phase 1 & Phase 2 Security, RBAC & Validation Checks', () => {
  const validWsId = '11111111-1111-4111-8111-111111111111';
  const validConvId = '22222222-2222-4222-8222-222222222222';

  it('contains zero server secret keys in frontend source files', () => {
    const srcFiles = [
      ...collectFiles(path.join(rootDir, 'src')),
      path.join(rootDir, 'index.html'),
    ].filter((filePath) => !filePath.includes(`${path.sep}test${path.sep}`));

    const forbiddenPatterns = [
      /OPENAI_API_KEY/,
      /GEMINI_API_KEY/,
      /LLM_API_KEY/,
      /SUPABASE_SERVICE_ROLE_KEY/,
      /service_role/,
      /sk-[a-zA-Z0-9]{20,}/,
      /AQ\.[a-zA-Z0-9_-]{20,}/,
    ];

    for (const file of srcFiles) {
      const content = fs.readFileSync(file, 'utf8');
      for (const pattern of forbiddenPatterns) {
        expect(content, `Secret pattern ${pattern} leaked in ${file}`).not.toMatch(
          pattern,
        );
      }
    }
  });

  it('validates chat Edge Function requests strictly', () => {
    expect(validateChatRequest(null).ok).toBe(false);
    expect(validateChatRequest({ workspaceId: 'bad', prompt: 'Hello' }).ok).toBe(false);
    expect(validateChatRequest({ workspaceId: validWsId, prompt: '   ' }).ok).toBe(false);
    expect(
      validateChatRequest({
        workspaceId: validWsId,
        prompt: 'x'.repeat(MAX_PROMPT_LENGTH + 1),
      }).ok,
    ).toBe(false);
    expect(
      validateChatRequest({
        workspaceId: validWsId,
        prompt: 'Hi',
        model: 'gpt-4o; DROP TABLE users;',
      }).ok,
    ).toBe(false);

    const validSend = validateChatRequest({
      workspaceId: validWsId,
      conversationId: validConvId,
      prompt: 'Explain RLS policies in PostgreSQL.',
    });
    expect(validSend.ok).toBe(true);
    expect(deriveConversationTitle('   Hello   world  ')).toBe('Hello world');
  });

  it('enforces Phase 2 RBAC permission matrix for OWNER, ADMIN, and MEMBER', () => {
    const owner = getPermissionsForRole(WORKSPACE_ROLES.OWNER);
    const admin = getPermissionsForRole(WORKSPACE_ROLES.ADMIN);
    const member = getPermissionsForRole(WORKSPACE_ROLES.MEMBER);

    // OWNER controls everything except modifying/removing self as owner
    expect(owner.canDeleteWorkspace).toBe(true);
    expect(owner.canManageBilling).toBe(true);
    expect(owner.canManageMembers).toBe(true);
    expect(owner.canInviteAdmin).toBe(true);
    expect(owner.canChangeMemberRole('member', false)).toBe(true);
    expect(owner.canChangeMemberRole('admin', false)).toBe(true);
    expect(owner.canChangeMemberRole('owner', true)).toBe(false);

    // ADMIN manages settings & members, cannot delete workspace, transfer ownership, or invite/demote owner/admin
    expect(admin.canManageWorkspaceSettings).toBe(true);
    expect(admin.canManageMembers).toBe(true);
    expect(admin.canDeleteWorkspace).toBe(false);
    expect(admin.canTransferOwnership).toBe(false);
    expect(admin.canManageBilling).toBe(false);
    expect(admin.canInviteAdmin).toBe(false);
    expect(admin.canChangeMemberRole('member', false)).toBe(true);
    expect(admin.canChangeMemberRole('admin', false)).toBe(false);
    expect(admin.canChangeMemberRole('admin', true)).toBe(false);
    expect(admin.canRemoveMember('owner', false)).toBe(false);

    // MEMBER cannot manage settings, members, or billing
    expect(member.canViewWorkspace).toBe(true);
    expect(member.canCreateResearch).toBe(true);
    expect(member.canManageWorkspaceSettings).toBe(false);
    expect(member.canManageMembers).toBe(false);
    expect(member.canDeleteWorkspace).toBe(false);
    expect(member.canManageBilling).toBe(false);
    expect(member.canChangeMemberRole('member', false)).toBe(false);
    expect(member.canRemoveMember('member', true)).toBe(true); // can leave workspace
  });

  it('validates password strength, image upload limits, and error normalization', () => {
    expect(validatePasswordStrength('short')).toMatch(/at least 8/i);
    expect(validatePasswordStrength('alllowercase1')).toMatch(/uppercase/i);
    expect(validatePasswordStrength('StrongPass1')).toBe('');

    expect(validateImageUpload({ type: 'image/svg+xml', size: 100 })).toMatch(/PNG, JPEG, and WebP/i);
    expect(validateImageUpload({ type: 'image/png', size: 3 * 1024 * 1024 })).toMatch(/2 MB/i);
    expect(validateImageUpload({ type: 'image/webp', size: 512 * 1024 })).toBe('');

    expect(normalizeErrorMessage({ message: 'Invalid login credentials' })).toMatch(/Invalid email or password/i);
    expect(normalizeErrorMessage({ message: 'Email not confirmed' })).toMatch(/verification is pending/i);
    expect(normalizeErrorMessage({ message: 'User already registered' })).toMatch(/already exists/i);
    expect(normalizeErrorMessage({ message: 'Failed to fetch' })).toMatch(/Network error/i);
  });

  it('defines all Phase 1 & Phase 2 tables, RLS policies, hashed invitation tokens, and privilege escalation triggers', () => {
    const p1Schema = fs.readFileSync(
      path.join(rootDir, 'supabase/migrations/20261201000001_phase1_schema.sql'),
      'utf8',
    );
    const p1Rls = fs.readFileSync(
      path.join(rootDir, 'supabase/migrations/20261201000002_phase1_rls.sql'),
      'utf8',
    );
    const p2Schema = fs.readFileSync(
      path.join(rootDir, 'supabase/migrations/20261201000003_phase2_schema.sql'),
      'utf8',
    );
    const p2Rls = fs.readFileSync(
      path.join(rootDir, 'supabase/migrations/20261201000004_phase2_rls_and_storage.sql'),
      'utf8',
    );

    for (const table of [
      'profiles',
      'workspaces',
      'workspace_members',
      'conversations',
      'messages',
      'ai_settings',
    ]) {
      expect(p1Schema).toMatch(new RegExp(`create table if not exists public\\.${table}\\b`, 'i'));
      expect(p1Rls).toMatch(new RegExp(`alter table public\\.${table} enable row level security`, 'i'));
    }

    for (const table of ['workspace_invitations', 'user_preferences']) {
      expect(p2Schema).toMatch(new RegExp(`create table if not exists public\\.${table}\\b`, 'i'));
      expect(p2Rls).toMatch(new RegExp(`alter table public\\.${table} enable row level security`, 'i'));
    }

    expect(p2Schema).toMatch(/guard_workspace_member_mutation/i);
    expect(p2Schema).toMatch(/token_hash text not null unique/i);
    expect(p2Schema).toMatch(/create_workspace_invitation/i);
    expect(p2Schema).toMatch(/accept_workspace_invitation/i);
    expect(p2Schema).toMatch(/update_workspace_member_role/i);
    expect(p2Rls).toMatch(/workspace_members_update_admin_only_non_self/i);
    expect(p2Rls).toMatch(/workspace_invitations_insert_via_rpc_only/i);
  });

  it('verifies Edge Function enforces Bearer JWT auth, membership, and conversation ownership', () => {
    const edgeFn = fs.readFileSync(
      path.join(rootDir, 'supabase/functions/chat/index.ts'),
      'utf8',
    );
    const llmProvider = fs.readFileSync(
      path.join(rootDir, 'supabase/functions/chat/llmProvider.ts'),
      'utf8',
    );

    expect(edgeFn).toMatch(/authHeader\.startsWith\('Bearer '\)/);
    expect(edgeFn).toMatch(/supabase\.auth\.getUser\(\)/);
    expect(edgeFn).toMatch(/\.from\('workspace_members'\)/);
    expect(edgeFn).toMatch(/\.from\('conversations'\)/);
    expect(llmProvider).toMatch(/Deno\.env\.get\('LLM_API_KEY'\)/);
    expect(llmProvider).toMatch(/Deno\.env\.get\('OPENAI_API_KEY'\)/);
    expect(llmProvider).toMatch(/Deno\.env\.get\('GEMINI_API_KEY'\)/);
  });
});
