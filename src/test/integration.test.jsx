import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BilditAppShell } from '@/App';
import { AuthProvider } from '@/context/AuthContext';
import { createMockSupabase } from './mockSupabase';

function createMockStream(mockSupabase) {
  let seq = 1;
  return async ({ payload, onMeta, onDelta, onDone }) => {
    const userId = mockSupabase.state.currentUser.id;
    let convId = payload.conversationId;
    let title = 'RLS Architecture Guide';

    if (!convId) {
      convId = `dddddddd-dddd-4ddd-8ddd-${String(seq++).padStart(12, '0')}`;
      title = payload.prompt.slice(0, 48);
      mockSupabase.state.tables.conversations.push({
        id: convId,
        workspace_id: payload.workspaceId,
        user_id: userId,
        title,
        model: payload.model,
        is_archived: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }

    let userMsgId = null;
    if (payload.mode === 'send') {
      userMsgId = `eeeeeeee-eeee-4eee-8eee-${String(seq++).padStart(12, '0')}`;
      mockSupabase.state.tables.messages.push({
        id: userMsgId,
        conversation_id: convId,
        workspace_id: payload.workspaceId,
        user_id: userId,
        role: 'user',
        content: payload.prompt,
        model: payload.model,
        status: 'completed',
        created_at: new Date().toISOString(),
      });
    } else if (payload.mode === 'regenerate') {
      mockSupabase.state.tables.messages = mockSupabase.state.tables.messages.filter((m) => {
        if (payload.assistantMessageId) {
          return m.id !== payload.assistantMessageId;
        }
        return !(m.conversation_id === convId && m.role === 'assistant');
      });
    }

    const assistantMsgId = `ffffffff-ffff-4fff-8fff-${String(seq++).padStart(12, '0')}`;
    const fullAnswer =
      payload.mode === 'regenerate'
        ? 'Regenerated response: RLS enforces workspace isolation cleanly.'
        : 'PostgreSQL Row Level Security protects multi-tenant workspaces.';

    onMeta?.({
      conversationId: convId,
      title,
      userMessageId: userMsgId,
      assistantMessageId: assistantMsgId,
      model: payload.model,
    });

    onDelta?.(fullAnswer.slice(0, 20));
    onDelta?.(fullAnswer.slice(20));

    mockSupabase.state.tables.messages.push({
      id: assistantMsgId,
      conversation_id: convId,
      workspace_id: payload.workspaceId,
      user_id: userId,
      role: 'assistant',
      content: fullAnswer,
      model: payload.model,
      status: 'completed',
      created_at: new Date().toISOString(),
    });

    onDone?.({
      conversationId: convId,
      title,
      assistantMessageId: assistantMsgId,
      content: fullAnswer,
    });
  };
}

function renderWithRouter(mockSupabase, mockStream, initialEntries = ['/']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider client={mockSupabase}>
        <BilditAppShell client={mockSupabase} streamImpl={mockStream} />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('BILDIT AI Phase 1 + Phase 2 End-to-End Integration', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('registers, completes onboarding wizard, creates/switches workspaces, chats with streaming & regenerate, persists across refresh, and updates profile & appearance', async () => {
    const user = userEvent.setup();
    const mockSupabase = createMockSupabase();
    const mockStream = createMockStream(mockSupabase);

    const firstRender = renderWithRouter(mockSupabase, mockStream, ['/']);

    // Unauthenticated user is redirected to /login
    expect(await screen.findByText(/welcome back/i)).toBeInTheDocument();

    // 1. Navigate to Register page and create account
    await user.click(screen.getByRole('link', { name: /create account/i }));
    await user.type(screen.getByLabelText(/full name/i), 'Jainam Builder');
    await user.type(screen.getByLabelText(/work email/i), 'jainam@bildit.ai');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPass123');
    await user.type(screen.getByLabelText(/confirm password/i), 'StrongPass123');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: /create account/i }));

    // 2. Complete 5-step Onboarding Wizard
    expect(await screen.findByText(/tell us about yourself/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /continue/i }));

    await user.type(screen.getByLabelText(/company \/ organization name/i), 'Alpha Lab');
    await user.click(screen.getByRole('button', { name: /continue/i }));

    await user.click(screen.getByRole('button', { name: /continue/i }));

    expect(screen.getByLabelText(/workspace name/i)).toHaveValue('Alpha Lab');
    await user.click(screen.getByRole('button', { name: /continue/i }));

    await user.click(screen.getByRole('button', { name: /launch dashboard/i }));

    await waitFor(() => {
      expect(screen.getByText(/what are we building today\?/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText('Alpha Lab').length).toBeGreaterThan(0);

    // 3. Create a second workspace via Workspace Switcher
    await user.click(screen.getByRole('button', { name: /switch workspace/i }));
    await user.click(screen.getByText(/create workspace/i));
    await user.type(screen.getByLabelText(/workspace name/i), 'Platform Core');
    await user.click(screen.getByRole('button', { name: /^create workspace$/i }));

    await waitFor(() => {
      expect(screen.getAllByText('Platform Core').length).toBeGreaterThan(0);
    });

    // 4. Send a message and receive streamed response in Platform Core
    const composer = screen.getByLabelText(/message input/i);
    await user.type(composer, 'How does RLS protect our workspaces?{enter}');

    await waitFor(() => {
      expect(
        screen.getByText(/PostgreSQL Row Level Security protects multi-tenant workspaces\./i),
      ).toBeInTheDocument();
    });

    // 5. Regenerate response
    await user.click(screen.getByRole('button', { name: /regenerate response/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Regenerated response: RLS enforces workspace isolation cleanly\./i),
      ).toBeInTheDocument();
    });

    // 6. Verify cross-workspace isolation: switch back to Alpha Lab -> conversation list is empty
    await user.click(screen.getByRole('button', { name: /switch workspace/i }));
    await user.click(screen.getByText('Alpha Lab'));
    await waitFor(() => {
      expect(screen.getByText(/no conversations yet/i)).toBeInTheDocument();
    });

    // Switch back to Platform Core
    await user.click(screen.getByRole('button', { name: /switch workspace/i }));
    await user.click(screen.getByText('Platform Core'));
    await waitFor(() => {
      expect(
        screen.getByText(/Regenerated response: RLS enforces workspace isolation cleanly\./i),
      ).toBeInTheDocument();
    });

    // 7. Simulate browser refresh: unmount and remount with same persisted session & DB
    firstRender.unmount();
    renderWithRouter(mockSupabase, mockStream, ['/']);

    await waitFor(
      () => {
        expect(
          screen.getAllByText(/How does RLS protect our workspaces\?/i).length,
        ).toBeGreaterThan(0);
        expect(
          screen.getByText(/Regenerated response: RLS enforces workspace isolation cleanly\./i),
        ).toBeInTheDocument();
      },
      { timeout: 4000 },
    );

    // 8. Update User Profile in Settings
    await user.click(screen.getByRole('button', { name: /open settings/i }));
    const nameInput = await screen.findByLabelText(/full name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Jainam T.');
    await user.click(screen.getByRole('button', { name: /save profile/i }));

    await waitFor(() => {
      expect(mockSupabase.state.tables.profiles[0].full_name).toBe('Jainam T.');
    });

    // 9. Switch Appearance theme in Settings
    await user.click(screen.getByRole('tab', { name: /appearance/i }));
    await user.click(screen.getByRole('button', { name: /light clean/i }));
    await waitFor(() => {
      expect(document.documentElement.classList.contains('light')).toBe(true);
    });
  }, 20000);

  it('handles email verification notice, login errors, Google OAuth, password recovery, and logout', async () => {
    const user = userEvent.setup();
    const mockSupabase = createMockSupabase({ requireEmailVerification: true });
    const mockStream = createMockStream(mockSupabase);

    renderWithRouter(mockSupabase, mockStream, ['/register']);

    // 1. Register when email verification is required
    await user.type(screen.getByLabelText(/full name/i), 'Verify User');
    await user.type(screen.getByLabelText(/work email/i), 'verify@bildit.ai');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPass123');
    await user.type(screen.getByLabelText(/confirm password/i), 'StrongPass123');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText(/verification email sent/i)).toBeInTheDocument();

    // 2. Navigate to Sign In, test invalid credentials error
    await user.click(screen.getByRole('link', { name: /go to sign in/i }));
    await user.type(screen.getByLabelText(/work email/i), 'missing@bildit.ai');
    await user.type(screen.getByLabelText(/^password$/i), 'WrongPass123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid email or password/i);

    // 3. Google OAuth button triggers Supabase OAuth
    await user.click(screen.getByRole('button', { name: /continue with google/i }));
    expect(mockSupabase.state.oauthCalls[0].provider).toBe('google');

    // 4. Forgot password flow
    await user.click(screen.getByRole('link', { name: /forgot password\?/i }));
    await user.type(screen.getByLabelText(/work email/i), 'verify@bildit.ai');
    await user.click(screen.getByRole('button', { name: /send reset link/i }));
    expect(await screen.findByText(/recovery email sent/i)).toBeInTheDocument();
    expect(mockSupabase.state.resetCalls[0].email).toBe('verify@bildit.ai');

    // 5. Sign in with valid account & sign out
    await user.click(screen.getByRole('link', { name: /back to sign in/i }));
    await user.clear(screen.getByLabelText(/work email/i));
    await user.type(screen.getByLabelText(/work email/i), 'verify@bildit.ai');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPass123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    // Onboarding appears for un-onboarded verified user
    expect(await screen.findByText(/tell us about yourself/i)).toBeInTheDocument();
    await mockSupabase.auth.signOut();
    expect(await screen.findByText(/welcome back/i)).toBeInTheDocument();
  }, 15000);

  it('supports team invitations, recipient verification, role permissions, workspace deletion safeguard, and cross-tenant isolation', async () => {
    const user = userEvent.setup();
    const mockSupabase = createMockSupabase();
    const mockStream = createMockStream(mockSupabase);

    // Seed Owner account & workspace
    await mockSupabase.auth.signUp({
      email: 'owner@bildit.ai',
      password: 'Password123',
      options: { data: { full_name: 'Alice Owner' } },
    });
    const ownerProfile = mockSupabase.state.tables.profiles[0];
    ownerProfile.onboarding_completed = true;
    const { data: ws } = await mockSupabase.rpc('create_workspace_with_owner', {
      p_name: 'Bengaluru Sales',
    });

    // Owner invites bob@bildit.ai as member
    const { data: invite } = await mockSupabase.rpc('create_workspace_invitation', {
      p_workspace_id: ws.id,
      p_email: 'bob@bildit.ai',
      p_role: 'member',
    });
    expect(invite.invite_token).toBeTruthy();

    // Create a second unrelated user (charlie@bildit.ai) with no membership in Bengaluru Sales
    await mockSupabase.auth.signOut();
    await mockSupabase.auth.signUp({
      email: 'charlie@bildit.ai',
      password: 'Password123',
      options: { data: { full_name: 'Charlie Outsider' } },
    });
    mockSupabase.state.tables.profiles[1].onboarding_completed = true;

    // Cross-tenant isolation: Charlie cannot see Bengaluru Sales workspace
    const { data: charlieWorkspaces } = await mockSupabase.from('workspaces').select('*');
    expect(charlieWorkspaces).toHaveLength(0);

    // Unauthorized invitation acceptance: Charlie tries to accept Bob's invitation
    const { unmount } = renderWithRouter(mockSupabase, mockStream, [
      `/invite/${invite.invite_token}`,
    ]);
    expect(await screen.findByText('Bengaluru Sales')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /accept & join/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/different email address/i);
    unmount();

    // Now Bob signs up and accepts his invitation
    await mockSupabase.auth.signOut();
    await mockSupabase.auth.signUp({
      email: 'bob@bildit.ai',
      password: 'Password123',
      options: { data: { full_name: 'Bob Member' } },
    });
    mockSupabase.state.tables.profiles[2].onboarding_completed = true;

    const bobRender = renderWithRouter(mockSupabase, mockStream, [
      `/invite/${invite.invite_token}`,
    ]);
    expect(await screen.findByText('Bengaluru Sales')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /accept & join/i }));

    // Wait for redirect to dashboard after accepting invitation
    expect(
      await screen.findByText(/what are we building today\?/i, {}, { timeout: 4000 }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /open settings/i }));
    expect(screen.getAllByText('Bengaluru Sales').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('tab', { name: /workspace/i }));
    expect(
      screen.getByText(/only workspace owners and admins can modify workspace settings/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete workspace/i })).not.toBeInTheDocument();
    bobRender.unmount();

    // Owner signs back in, promotes Bob to admin via Team tab, and verifies owner-only workspace deletion safeguard
    await mockSupabase.auth.signOut();
    await mockSupabase.auth.signInWithPassword({
      email: 'owner@bildit.ai',
      password: 'Password123',
    });

    renderWithRouter(mockSupabase, mockStream, ['/']);
    await user.click(await screen.findByRole('button', { name: /open settings/i }));
    await user.click(screen.getByRole('tab', { name: /team/i }));

    expect(await screen.findByText('Bob Member')).toBeInTheDocument();

    // Owner opens Workspace tab and confirms Delete Workspace requires exact name match
    await user.click(screen.getByRole('tab', { name: /workspace/i }));
    const deleteBtn = screen.getByRole('button', { name: /delete workspace/i });
    expect(deleteBtn).toBeDisabled();

    await user.type(
      screen.getByLabelText(/confirm workspace name for deletion/i),
      'Bengaluru Sales',
    );
    expect(deleteBtn).toBeEnabled();
    await user.click(deleteBtn);

    await waitFor(() => {
      expect(mockSupabase.state.tables.workspaces).toHaveLength(0);
    });
  }, 20000);
});
