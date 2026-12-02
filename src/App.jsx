import { useEffect, useState } from 'react';
import {
  BrowserRouter,
  MemoryRouter,
  Navigate,
  Route,
  Routes,
  useInRouterContext,
  useLocation,
} from 'react-router-dom';
import { AuthCallbackPage } from '@/components/auth/AuthCallbackPage';
import { ForgotPasswordForm } from '@/components/auth/ForgotPasswordForm';
import { LoginForm } from '@/components/auth/LoginForm';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { RegisterForm } from '@/components/auth/RegisterForm';
import { ChatWorkspace } from '@/components/chat/ChatWorkspace';
import { OnboardingWizard } from '@/components/onboarding/OnboardingWizard';
import { SettingsDialog } from '@/components/settings/SettingsDialog';
import { Sidebar } from '@/components/sidebar/Sidebar';
import { ToastProvider, useToast } from '@/components/ui/toast';
import { AcceptInvitationPage } from '@/components/workspace/AcceptInvitationPage';
import { WorkspaceCreationModal } from '@/components/workspace/WorkspaceCreationModal';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider, useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/hooks/useAuth';
import { useChat } from '@/hooks/useChat';
import { useWorkspace } from '@/hooks/useWorkspace';
import { supabase } from '@/lib/supabase';

function PublicAuthGate({ children }) {
  const { user, profile, loading, passwordRecoveryMode } = useAuth();
  const location = useLocation();

  if (loading) {
    return children;
  }

  if (user && !passwordRecoveryMode) {
    if (profile && profile.onboarding_completed === false) {
      return <Navigate to="/onboarding" replace />;
    }
    const target = location.state?.from || '/';
    return <Navigate to={target} replace />;
  }

  return children;
}

function DashboardWorkspaceShell({
  client,
  streamImpl,
  workspaceState,
  defaultSettingsOpen = false,
}) {
  const {
    user,
    session,
    profile,
    preferences,
    signOut,
    updateProfile,
    uploadAvatar,
    savePreferences,
    updatePassword,
  } = useAuth();
  const toast = useToast();
  const { setTheme } = useTheme();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    Boolean(preferences?.compact_sidebar),
  );
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [createWorkspaceOpen, setCreateWorkspaceOpen] = useState(false);
  const [settingsState, setSettingsState] = useState({
    open: defaultSettingsOpen,
    tab: 'profile',
  });

  useEffect(() => {
    if (preferences?.theme) {
      setTheme(preferences.theme);
    }
    if (preferences?.compact_sidebar !== undefined) {
      setSidebarCollapsed(Boolean(preferences.compact_sidebar));
    }
  }, [preferences?.theme, preferences?.compact_sidebar, setTheme]);

  const {
    workspaces,
    activeWorkspace,
    activeWorkspaceId,
    setActiveWorkspaceId,
    aiSettings,
    loadingWorkspaces,
    workspaceError,
    createWorkspace,
    updateWorkspace,
    uploadWorkspaceLogo,
    deleteWorkspace,
    saveAiSettings,
  } = workspaceState;

  const {
    conversations,
    activeConversation,
    activeConversationId,
    messages,
    selectedModel,
    setSelectedModel,
    loadingConversations,
    loadingMessages,
    isStreaming,
    chatError,
    setChatError,
    selectConversation,
    startNewConversation,
    sendMessage,
    stopGeneration,
    regenerateResponse,
    renameConversation,
    deleteConversation,
  } = useChat({
    userId: user?.id,
    workspaceId: activeWorkspaceId,
    session,
    aiSettings,
    client,
    streamImpl,
  });

  useEffect(() => {
    const handleShortcut = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        startNewConversation();
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [startNewConversation]);

  const displayName =
    profile?.full_name?.trim() ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'User';

  const openSettings = (tab = 'profile') => {
    const validTab = typeof tab === 'string' ? tab : 'profile';
    setSettingsState({ open: true, tab: validTab });
  };

  const handleRenameConversation = async (id, title) => {
    await renameConversation(id, title);
    toast.success('Conversation renamed');
  };

  const handleDeleteConversation = async (id) => {
    await deleteConversation(id);
    toast.info('Conversation deleted');
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[var(--bildit-bg-canvas)] text-[var(--bildit-text-primary)]">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        workspaces={workspaces}
        activeWorkspace={activeWorkspace}
        loadingWorkspaces={loadingWorkspaces}
        onSelectWorkspace={setActiveWorkspaceId}
        onOpenCreateWorkspace={() => setCreateWorkspaceOpen(true)}
        conversations={conversations}
        activeConversationId={activeConversationId}
        loadingConversations={loadingConversations}
        onSelectConversation={selectConversation}
        onNewConversation={startNewConversation}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleDeleteConversation}
        user={user}
        profile={profile}
        onOpenSettings={openSettings}
        onSignOut={signOut}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <ChatWorkspace
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
          activeWorkspace={activeWorkspace}
          loadingWorkspaces={loadingWorkspaces}
          onOpenCreateWorkspace={() => setCreateWorkspaceOpen(true)}
          activeConversation={activeConversation}
          messages={messages}
          loadingMessages={loadingMessages}
          selectedModel={selectedModel}
          onSelectModel={setSelectedModel}
          isStreaming={isStreaming}
          chatError={chatError || workspaceError}
          onDismissError={() => setChatError('')}
          onSendMessage={sendMessage}
          onStopGeneration={stopGeneration}
          onRegenerate={regenerateResponse}
          onNewConversation={startNewConversation}
          onOpenSettings={() => openSettings('profile')}
          userName={displayName}
        />
      </main>

      <WorkspaceCreationModal
        open={createWorkspaceOpen}
        onOpenChange={setCreateWorkspaceOpen}
        onCreateWorkspace={createWorkspace}
      />

      <SettingsDialog
        open={settingsState.open}
        initialTab={settingsState.tab}
        onOpenChange={(open) => setSettingsState((prev) => ({ ...prev, open }))}
        user={user}
        profile={profile}
        preferences={preferences}
        onSaveProfile={updateProfile}
        onUploadAvatar={uploadAvatar}
        onSavePreferences={savePreferences}
        onUpdatePassword={updatePassword}
        aiSettings={aiSettings}
        onSaveAiSettings={saveAiSettings}
        activeWorkspace={activeWorkspace}
        onUpdateWorkspace={updateWorkspace}
        onUploadWorkspaceLogo={uploadWorkspaceLogo}
        onDeleteWorkspace={deleteWorkspace}
        onOpenCreateWorkspace={() => setCreateWorkspaceOpen(true)}
        onSignOut={signOut}
        client={client}
      />
    </div>
  );
}

function BilditRoutes({ client = supabase, streamImpl }) {
  const { user } = useAuth();
  const workspaceState = useWorkspace(user?.id, client);

  const handleWorkspaceJoined = async (workspace) => {
    await workspaceState.refreshWorkspaces();
    if (workspace?.id) {
      workspaceState.setActiveWorkspaceId(workspace.id);
    }
  };

  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicAuthGate>
            <LoginForm />
          </PublicAuthGate>
        }
      />
      <Route
        path="/register"
        element={
          <PublicAuthGate>
            <RegisterForm />
          </PublicAuthGate>
        }
      />
      <Route
        path="/forgot-password"
        element={<ForgotPasswordForm mode="request" />}
      />
      <Route
        path="/reset-password"
        element={<ForgotPasswordForm mode="reset" />}
      />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route
        path="/invite/:token"
        element={
          <AcceptInvitationPage
            client={client}
            onWorkspaceJoined={handleWorkspaceJoined}
          />
        }
      />
      <Route
        path="/onboarding"
        element={
          <ProtectedRoute requireOnboarding={false}>
            <OnboardingWizard
              workspaces={workspaceState.workspaces}
              onCreateWorkspace={workspaceState.createWorkspace}
            />
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoute>
            <DashboardWorkspaceShell
              client={client}
              streamImpl={streamImpl}
              workspaceState={workspaceState}
              defaultSettingsOpen
            />
          </ProtectedRoute>
        }
      />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <DashboardWorkspaceShell
              client={client}
              streamImpl={streamImpl}
              workspaceState={workspaceState}
            />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function BilditAppShell({ client = supabase, streamImpl, initialEntries }) {
  const inRouter = useInRouterContext();
  const content = (
    <ThemeProvider>
      <ToastProvider>
        <BilditRoutes client={client} streamImpl={streamImpl} />
      </ToastProvider>
    </ThemeProvider>
  );

  if (inRouter) {
    return content;
  }

  return (
    <MemoryRouter initialEntries={initialEntries || ['/']}>
      {content}
    </MemoryRouter>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <BilditAppShell />
      </AuthProvider>
    </BrowserRouter>
  );
}
