import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrandLogo } from '@/components/BrandLogo';
import { ChatComposer } from '@/components/chat/ChatComposer';
import { ChatHeader } from '@/components/chat/ChatHeader';
import { EmptyChatState } from '@/components/chat/EmptyChatState';
import { MessageBubble } from '@/components/chat/MessageBubble';
import { TeamMembers } from '@/components/settings/TeamMembers';
import { Sidebar } from '@/components/sidebar/Sidebar';
import { ToastProvider } from '@/components/ui/toast';
import { InvitationModal } from '@/components/workspace/InvitationModal';
import { WorkspaceSwitcher } from '@/components/workspace/WorkspaceSwitcher';
import { ThemeProvider } from '@/context/ThemeContext';
import { createMockSupabase } from './mockSupabase';

describe('BILDIT AI Core & Phase 2 UI Components', () => {
  it('renders BrandLogo with BILDIT AI wordmark and image', () => {
    render(<BrandLogo />);
    expect(screen.getByAltText('BILDIT AI Logo')).toBeInTheDocument();
    expect(screen.getByText('BILDIT')).toBeInTheDocument();
    expect(screen.getByText('AI')).toBeInTheDocument();
  });

  it('handles ChatComposer send on Enter and shows Stop button while streaming', () => {
    const onSend = vi.fn();
    const onStop = vi.fn();

    const { rerender } = render(
      <ChatComposer
        onSend={onSend}
        onStop={onStop}
        isStreaming={false}
        disabled={false}
        selectedModel="gpt-4o-mini"
        activeWorkspaceName="Alpha Lab"
      />,
    );

    const textarea = screen.getByLabelText('Message input');
    fireEvent.change(textarea, { target: { value: 'Explain RLS' } });
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false });
    expect(onSend).toHaveBeenCalledWith('Explain RLS');

    rerender(
      <ChatComposer
        onSend={onSend}
        onStop={onStop}
        isStreaming={true}
        disabled={false}
        selectedModel="gpt-4o-mini"
        activeWorkspaceName="Alpha Lab"
      />,
    );

    const stopBtn = screen.getByLabelText('Stop generating');
    fireEvent.click(stopBtn);
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('renders assistant MessageBubble with Copy and Regenerate controls', () => {
    const onRegenerate = vi.fn();
    render(
      <ToastProvider>
        <MessageBubble
          message={{
            id: 'msg-1',
            role: 'assistant',
            content: 'Here is a **Markdown** response.',
            model: 'gpt-4o-mini',
            status: 'completed',
          }}
          isLatestAssistant={true}
          isStreamingGlobal={false}
          onRegenerate={onRegenerate}
        />
      </ToastProvider>,
    );

    expect(screen.getByText('BILDIT AI')).toBeInTheDocument();
    expect(screen.getByText('Copy')).toBeInTheDocument();

    const regenBtn = screen.getByText('Regenerate');
    fireEvent.click(regenBtn);
    expect(onRegenerate).toHaveBeenCalledWith('msg-1');
  });

  it('renders EmptyChatState with tagline and starter prompt actions', () => {
    const onSelectPrompt = vi.fn();
    render(
      <EmptyChatState
        activeWorkspace={{ name: 'Bengaluru Ops' }}
        onSelectPrompt={onSelectPrompt}
      />,
    );

    expect(
      screen.getByText(/Discover Opportunities\. Qualify Leads\. Grow Businesses\./i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Plan a local lead research sprint/i));
    expect(onSelectPrompt).toHaveBeenCalledTimes(1);
  });

  it('toggles between dark and light theme via ChatHeader', () => {
    render(
      <ThemeProvider initialTheme="dark">
        <ChatHeader
          onOpenMobileSidebar={() => {}}
          activeWorkspace={{ name: 'Alpha Lab' }}
          activeConversation={null}
          selectedModel="gpt-4o-mini"
          onSelectModel={() => {}}
          isStreaming={false}
          onNewConversation={() => {}}
          onOpenSettings={() => {}}
        />
      </ThemeProvider>,
    );

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    fireEvent.click(screen.getByLabelText('Toggle theme'));
    expect(document.documentElement.classList.contains('light')).toBe(true);
  });

  it('switches workspaces and triggers Create Workspace from WorkspaceSwitcher', async () => {
    const user = userEvent.setup();
    const onSelectWorkspace = vi.fn();
    const onOpenCreateWorkspace = vi.fn();

    render(
      <WorkspaceSwitcher
        workspaces={[
          { id: 'ws-1', name: 'Alpha Lab', role: 'owner' },
          { id: 'ws-2', name: 'Growth Ops', role: 'member' },
        ]}
        activeWorkspace={{ id: 'ws-1', name: 'Alpha Lab', role: 'owner' }}
        onSelectWorkspace={onSelectWorkspace}
        onOpenCreateWorkspace={onOpenCreateWorkspace}
      />,
    );

    await user.click(screen.getByRole('button', { name: /switch workspace/i }));
    await user.click(screen.getByText('Growth Ops'));
    expect(onSelectWorkspace).toHaveBeenCalledWith('ws-2');

    await user.click(screen.getByRole('button', { name: /switch workspace/i }));
    await user.click(screen.getByText(/create workspace/i));
    expect(onOpenCreateWorkspace).toHaveBeenCalledTimes(1);
  });

  it('creates an invitation link via InvitationModal and enforces email validation', async () => {
    const user = userEvent.setup();
    const onCreateInvitation = vi.fn().mockResolvedValue({
      id: 'inv-1',
      email: 'teammate@bildit.ai',
      role: 'member',
      invite_token: 'secure-tok-123',
    });

    render(
      <ToastProvider>
        <InvitationModal
          open={true}
          onOpenChange={() => {}}
          workspaceName="Alpha Lab"
          canInviteAdmin={true}
          onCreateInvitation={onCreateInvitation}
        />
      </ToastProvider>,
    );

    await user.type(screen.getByLabelText(/teammate email/i), 'teammate@bildit.ai');
    await user.click(screen.getByRole('button', { name: /generate invite link/i }));

    expect(onCreateInvitation).toHaveBeenCalledWith({
      email: 'teammate@bildit.ai',
      role: 'member',
    });
    expect(
      await screen.findByText(/invitation link ready/i),
    ).toBeInTheDocument();
  });

  it('enforces RBAC UI visibility in TeamMembers for member vs owner', async () => {
    const mockSupabase = createMockSupabase();
    mockSupabase.state.tables.profiles.push({
      id: 'u-1',
      email: 'owner@bildit.ai',
      full_name: 'Owner User',
    });
    mockSupabase.state.tables.workspace_members.push({
      id: 'm-1',
      workspace_id: 'ws-1',
      user_id: 'u-1',
      role: 'owner',
    });

    const { rerender } = render(
      <ToastProvider>
        <TeamMembers
          activeWorkspace={{ id: 'ws-1', name: 'Alpha Lab', role: 'member' }}
          currentUserId="u-2"
          client={mockSupabase}
        />
      </ToastProvider>,
    );

    expect(
      await screen.findByText(/member accounts can view teammates/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /invite member/i })).not.toBeInTheDocument();

    rerender(
      <ToastProvider>
        <TeamMembers
          activeWorkspace={{ id: 'ws-1', name: 'Alpha Lab', role: 'owner' }}
          currentUserId="u-1"
          client={mockSupabase}
        />
      </ToastProvider>,
    );

    expect(
      await screen.findByRole('button', { name: /invite member/i }),
    ).toBeInTheDocument();
  });

  it('renders mobile navigation drawer in Sidebar when mobileOpen is true', () => {
    const onCloseMobile = vi.fn();
    render(
      <ThemeProvider initialTheme="dark">
        <Sidebar
          collapsed={false}
          onToggleCollapse={() => {}}
          mobileOpen={true}
          onCloseMobile={onCloseMobile}
          workspaces={[{ id: 'ws-1', name: 'Alpha Lab', role: 'owner' }]}
          activeWorkspace={{ id: 'ws-1', name: 'Alpha Lab', role: 'owner' }}
          loadingWorkspaces={false}
          onSelectWorkspace={() => {}}
          onOpenCreateWorkspace={() => {}}
          conversations={[]}
          activeConversationId={null}
          loadingConversations={false}
          onSelectConversation={() => {}}
          onNewConversation={() => {}}
          onRenameConversation={() => {}}
          onDeleteConversation={() => {}}
          user={{ id: 'u-1', email: 'owner@bildit.ai' }}
          profile={{ full_name: 'Owner User' }}
          onOpenSettings={() => {}}
          onSignOut={() => {}}
        />
      </ThemeProvider>,
    );

    const closeBtn = screen.getByRole('button', { name: /close navigation/i });
    fireEvent.click(closeBtn);
    expect(onCloseMobile).toHaveBeenCalledTimes(1);
  });
});
