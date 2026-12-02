import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BilditAppShell } from '@/App';
import { AuthProvider } from '@/context/AuthContext';
import { createMockSupabase } from './mockSupabase';

describe('BILDIT AI Phase 2 Auth, RBAC, Invitations & Settings Suite', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('redirects unauthenticated users from protected routes to /login and supports Google OAuth & password recovery', async () => {
    const user = userEvent.setup();
    const mockSupabase = createMockSupabase();

    render(
      <AuthProvider client={mockSupabase}>
        <BilditAppShell client={mockSupabase} initialEntries={['/settings']} />
      </AuthProvider>,
    );

    // Redirected to /login
    expect(await screen.findByText(/welcome back/i)).toBeInTheDocument();

    // Invalid credentials error handling
    await user.type(screen.getByLabelText(/work email/i), 'nobody@bildit.ai');
    await user.type(screen.getByLabelText(/^password$/i), 'WrongPass1');
    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid email or password/i);

    // Google OAuth button triggers Supabase OAuth
    await user.click(screen.getByRole('button', { name: /continue with google/i }));
    expect(mockSupabase.state.oauthCalls.length).toBe(1);
    expect(mockSupabase.state.oauthCalls[0].provider).toBe('google');

    // Forgot password flow
    await user.click(screen.getByRole('link', { name: /forgot password\?/i }));
    expect(await screen.findByText(/reset your password/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/work email/i), 'owner@bildit.ai');
    await user.click(screen.getByRole('button', { name: /send reset link/i }));
    expect(await screen.findByText(/recovery email sent/i)).toBeInTheDocument();
    expect(mockSupabase.state.resetCalls[0].email).toBe('owner@bildit.ai');
  }, 15000);

  it('shows email verification pending screen on signup when confirmation is enabled', async () => {
    const user = userEvent.setup();
    const mockSupabase = createMockSupabase({ requireEmailVerification: true });

    render(
      <AuthProvider client={mockSupabase}>
        <BilditAppShell client={mockSupabase} initialEntries={['/register']} />
      </AuthProvider>,
    );

    await user.type(await screen.findByLabelText(/full name/i), 'Verify User');
    await user.type(screen.getByLabelText(/work email/i), 'verify@bildit.ai');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPass123');
    await user.type(screen.getByLabelText(/confirm password/i), 'StrongPass123');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText(/verification email sent/i)).toBeInTheDocument();
  });

  it('supports team invitations, role changes, recipient validation, theme switching, and logout', async () => {
    const user = userEvent.setup();
    const mockSupabase = createMockSupabase();

    // Seed Owner + Workspace + Member
    const ownerRes = await mockSupabase.auth.signUp({
      email: 'owner@bildit.ai',
      password: 'Password123',
      options: { data: { full_name: 'Owner One' } },
    });
    const ownerId = ownerRes.data.user.id;
    mockSupabase.state.tables.profiles[0].onboarding_completed = true;

    const { data: ws } = await mockSupabase.rpc('create_workspace_with_owner', {
      p_name: 'BILDIT Enterprise',
      p_description: 'Org workspace',
    });

    // Add a second user as member directly in store
    const teammateId = '77777777-7777-4777-8777-000000000001';
    mockSupabase.state.tables.profiles.push({
      id: teammateId,
      email: 'teammate@bildit.ai',
      full_name: 'Teammate Two',
      onboarding_completed: true,
    });
    mockSupabase.state.tables.workspace_members.push({
      id: '88888888-8888-4888-8888-000000000001',
      workspace_id: ws.id,
      user_id: teammateId,
      role: 'member',
    });

    render(
      <AuthProvider client={mockSupabase}>
        <BilditAppShell client={mockSupabase} initialEntries={['/settings']} />
      </AuthProvider>,
    );

    // Open Team tab inside Settings
    await user.click(await screen.findByRole('tab', { name: /team/i }));
    expect(await screen.findByText('Teammate Two')).toBeInTheDocument();

    // Invite a new user
    await user.click(screen.getByRole('button', { name: /invite member/i }));
    await user.type(screen.getByLabelText(/teammate email/i), 'invitee@bildit.ai');
    await user.click(screen.getByRole('button', { name: /generate invite link/i }));
    expect(await screen.findByText(/invitation link ready/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /done/i }));

    // Pending invitation appears in Team list
    expect(await screen.findByText('invitee@bildit.ai')).toBeInTheDocument();

    // Unauthorized recipient cannot accept another person's invitation
    const rawToken = mockSupabase.state.tables.workspace_invitations[0].token_hash;
    const wrongAccept = await mockSupabase.rpc('accept_workspace_invitation', {
      p_token: rawToken,
    });
    expect(wrongAccept.error.message).toMatch(/different email address/i);

    // Switch Appearance theme to Light and verify html.light class
    await user.click(screen.getByRole('tab', { name: /appearance/i }));
    await user.click(screen.getByRole('button', { name: /light clean/i }));
    await waitFor(() => {
      expect(document.documentElement.classList.contains('light')).toBe(true);
    });

    // Sign out from Security tab
    await user.click(screen.getByRole('tab', { name: /security/i }));
    await user.click(screen.getByRole('button', { name: /sign out/i }));

    await waitFor(() => {
      expect(screen.getByText(/welcome back/i)).toBeInTheDocument();
    });

    // Verify ownerId is untouched and no unauthorized role escalation occurred
    const ownerRow = mockSupabase.state.tables.workspace_members.find(
      (m) => m.user_id === ownerId,
    );
    expect(ownerRow.role).toBe('owner');
  }, 15000);

  it('allows intended invitation recipient to accept invite via /invite/:token route', async () => {
    const user = userEvent.setup();
    const mockSupabase = createMockSupabase();

    // Owner creates workspace & invites recipient@bildit.ai
    await mockSupabase.auth.signUp({
      email: 'admin@bildit.ai',
      password: 'Password123',
      options: { data: { full_name: 'Admin User' } },
    });
    mockSupabase.state.tables.profiles[0].onboarding_completed = true;
    const { data: ws } = await mockSupabase.rpc('create_workspace_with_owner', {
      p_name: 'Design Ops',
    });
    const { data: inv } = await mockSupabase.rpc('create_workspace_invitation', {
      p_workspace_id: ws.id,
      p_email: 'recipient@bildit.ai',
      p_role: 'member',
    });

    // Recipient signs in
    await mockSupabase.auth.signOut();
    await mockSupabase.auth.signUp({
      email: 'recipient@bildit.ai',
      password: 'Password123',
      options: { data: { full_name: 'Recipient User' } },
    });
    mockSupabase.state.tables.profiles[1].onboarding_completed = true;

    render(
      <AuthProvider client={mockSupabase}>
        <BilditAppShell
          client={mockSupabase}
          initialEntries={[`/invite/${inv.invite_token}`]}
        />
      </AuthProvider>,
    );

    expect(await screen.findByText('Design Ops')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /accept & join/i }));

    await waitFor(() => {
      expect(screen.getByText(/what are we building today\?/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText('Design Ops').length).toBeGreaterThan(0);
  });
});
