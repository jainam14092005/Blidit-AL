import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Building2,
  CheckCircle2,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Shield,
  Sliders,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { useTheme } from '@/context/ThemeContext';
import { AVAILABLE_MODELS } from '@/lib/constants';
import { normalizeErrorMessage, validatePasswordStrength } from '@/lib/errorMessages';
import { supabase } from '@/lib/supabase';
import { ProfileSettings } from './ProfileSettings';
import { TeamMembers } from './TeamMembers';
import { WorkspaceSettings } from './WorkspaceSettings';

export function SettingsDialog({
  open,
  onOpenChange,
  initialTab = 'profile',
  user,
  profile,
  preferences,
  onSaveProfile,
  onUploadAvatar,
  onSavePreferences,
  onUpdatePassword,
  aiSettings,
  onSaveAiSettings,
  activeWorkspace,
  onUpdateWorkspace,
  onUploadWorkspaceLogo,
  onDeleteWorkspace,
  onOpenCreateWorkspace,
  onSignOut,
  client = supabase,
}) {
  const toast = useToast();
  const { theme, setTheme } = useTheme();

  const [activeTab, setActiveTab] = useState(initialTab || 'profile');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [saving, setSaving] = useState(false);

  // AI settings state
  const [defaultModel, setDefaultModel] = useState('gpt-4o-mini');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(2048);
  const [streamResponses, setStreamResponses] = useState(true);

  // Security password change state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Appearance & Notification preferences
  const [compactSidebar, setCompactSidebar] = useState(false);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [workspaceAlerts, setWorkspaceAlerts] = useState(true);
  const [securityAlerts, setSecurityAlerts] = useState(true);
  const [productUpdates, setProductUpdates] = useState(false);

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab || 'profile');
    setStatusMessage('');
    setErrorMessage('');
    setNewPassword('');
    setConfirmPassword('');

    setDefaultModel(aiSettings?.default_model || 'gpt-4o-mini');
    setSystemPrompt(aiSettings?.system_prompt || '');
    setTemperature(Number(aiSettings?.temperature ?? 0.7));
    setMaxTokens(Number(aiSettings?.max_tokens ?? 2048));
    setStreamResponses(aiSettings?.stream_responses ?? true);

    setCompactSidebar(Boolean(preferences?.compact_sidebar));
    setEmailNotifications(preferences?.email_notifications ?? true);
    setWorkspaceAlerts(preferences?.workspace_alerts ?? true);
    setSecurityAlerts(preferences?.security_alerts ?? true);
    setProductUpdates(preferences?.product_updates ?? false);
  }, [open, initialTab, aiSettings, preferences]);

  const handleSaveAi = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      await onSaveAiSettings({
        default_model: defaultModel,
        system_prompt: systemPrompt,
        temperature: Number(temperature),
        max_tokens: Number(maxTokens),
        stream_responses: streamResponses,
      });
      setStatusMessage('AI preferences saved.');
      toast.success('AI preferences saved');
    } catch (err) {
      const msg = normalizeErrorMessage(err, 'Failed to save AI settings.');
      setErrorMessage(msg);
      toast.error('Save failed', msg);
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setStatusMessage('');
    setErrorMessage('');

    const strengthErr = validatePasswordStrength(newPassword);
    if (strengthErr) {
      setErrorMessage(strengthErr);
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('New passwords do not match.');
      return;
    }

    setSaving(true);
    try {
      await onUpdatePassword?.(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      setStatusMessage('Password updated successfully.');
      toast.success('Password updated', 'Your account password has been changed.');
    } catch (err) {
      const msg = normalizeErrorMessage(err, 'Failed to change password.');
      setErrorMessage(msg);
      toast.error('Password change failed', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleSavePrefs = async (overrides = {}) => {
    const nextPrefs = {
      theme: overrides.theme || theme,
      compact_sidebar:
        overrides.compact_sidebar !== undefined ? overrides.compact_sidebar : compactSidebar,
      email_notifications:
        overrides.email_notifications !== undefined
          ? overrides.email_notifications
          : emailNotifications,
      workspace_alerts:
        overrides.workspace_alerts !== undefined ? overrides.workspace_alerts : workspaceAlerts,
      security_alerts:
        overrides.security_alerts !== undefined ? overrides.security_alerts : securityAlerts,
      product_updates:
        overrides.product_updates !== undefined ? overrides.product_updates : productUpdates,
    };

    if (overrides.theme) {
      setTheme(overrides.theme);
    }

    if (!onSavePreferences) return;
    setSaving(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      await onSavePreferences(nextPrefs);
      setStatusMessage('Preferences updated.');
      toast.success('Preferences saved');
    } catch (err) {
      const msg = normalizeErrorMessage(err, 'Failed to save preferences.');
      setErrorMessage(msg);
      toast.error('Save failed', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle style={{ fontFamily: 'var(--font-display)' }}>
            Account &amp; Workspace Settings
          </DialogTitle>
          <DialogDescription>
            Manage your BILDIT profile, multi-tenant workspace, team access, security,
            appearance, and AI defaults.
          </DialogDescription>
        </DialogHeader>

        {statusMessage && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        <Tabs
          value={activeTab}
          onValueChange={(next) => {
            setActiveTab(next);
            setStatusMessage('');
            setErrorMessage('');
          }}
        >
          <TabsList className="grid w-full grid-cols-4 sm:grid-cols-7 h-auto gap-1 p-1">
            <TabsTrigger value="profile" className="gap-1.5 text-xs py-1.5">
              <User className="h-3.5 w-3.5" />
              <span className="hidden md:inline">My Profile</span>
            </TabsTrigger>
            <TabsTrigger value="workspace" className="gap-1.5 text-xs py-1.5">
              <Building2 className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Workspace</span>
            </TabsTrigger>
            <TabsTrigger value="members" className="gap-1.5 text-xs py-1.5">
              <Users className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Team</span>
            </TabsTrigger>
            <TabsTrigger value="security" className="gap-1.5 text-xs py-1.5">
              <Shield className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Security</span>
            </TabsTrigger>
            <TabsTrigger value="appearance" className="gap-1.5 text-xs py-1.5">
              <Palette className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Appearance</span>
            </TabsTrigger>
            <TabsTrigger value="notifications" className="gap-1.5 text-xs py-1.5">
              <Bell className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Alerts</span>
            </TabsTrigger>
            <TabsTrigger value="ai" className="gap-1.5 text-xs py-1.5">
              <Sliders className="h-3.5 w-3.5" />
              <span className="hidden md:inline">AI Model</span>
            </TabsTrigger>
          </TabsList>

          {/* 1. My Profile */}
          <TabsContent value="profile">
            <ProfileSettings
              user={user}
              profile={profile}
              onSaveProfile={onSaveProfile}
              onUploadAvatar={onUploadAvatar}
              onSignOut={() => {
                onOpenChange(false);
                onSignOut();
              }}
              onStatus={setStatusMessage}
              onError={setErrorMessage}
            />
          </TabsContent>

          {/* 2. Workspace Settings */}
          <TabsContent value="workspace">
            <WorkspaceSettings
              activeWorkspace={activeWorkspace}
              onUpdateWorkspace={onUpdateWorkspace}
              onUploadWorkspaceLogo={onUploadWorkspaceLogo}
              onDeleteWorkspace={onDeleteWorkspace}
              onOpenCreateWorkspace={onOpenCreateWorkspace}
              onCloseDialog={() => onOpenChange(false)}
              onStatus={setStatusMessage}
              onError={setErrorMessage}
            />
          </TabsContent>

          {/* 3. Team Members */}
          <TabsContent value="members">
            <TeamMembers
              activeWorkspace={activeWorkspace}
              currentUserId={user?.id}
              client={client}
              onStatus={setStatusMessage}
              onError={setErrorMessage}
            />
          </TabsContent>

          {/* 4. Security */}
          <TabsContent value="security" className="space-y-5">
            {onUpdatePassword && (
              <form
                onSubmit={handlePasswordChange}
                className="rounded-xl border border-slate-800 bg-[#0B1117] p-4 space-y-3"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                  <KeyRound className="h-4 w-4 text-[#FFB000]" />
                  Change Password
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="sec-new-password">New Password</Label>
                    <Input
                      id="sec-new-password"
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 8 chars, upper, lower & number"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="sec-confirm-password">Confirm Password</Label>
                    <Input
                      id="sec-confirm-password"
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm new password"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button type="submit" size="sm" disabled={saving || !newPassword}>
                    {saving ? 'Updating...' : 'Update Password'}
                  </Button>
                </div>
              </form>
            )}

            <div className="rounded-xl border border-slate-800 bg-[#0B1117] p-4 space-y-2.5 text-xs">
              <p className="font-semibold text-slate-100">
                Multi-Tenant Security Posture
              </p>
              <ul className="space-y-1.5 text-[#9BA9B5] list-disc pl-4">
                <li>
                  PostgreSQL Row Level Security (RLS) isolates workspaces, members,
                  invitations, conversations, and messages across tenants.
                </li>
                <li>
                  Role-based access control (Owner, Admin, Member) is enforced via
                  database triggers and SECURITY DEFINER RPCs.
                </li>
                <li>
                  LLM API keys remain strictly server-side inside Supabase Edge Functions.
                </li>
                <li>
                  Authenticated User ID:{' '}
                  <code className="font-mono text-[#FFC233]">{user?.id || 'N/A'}</code>
                </li>
              </ul>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-red-500/25 bg-red-500/5 p-4">
              <div>
                <p className="text-sm font-semibold text-slate-100">Sign Out</p>
                <p className="text-xs text-[#9BA9B5]">
                  End your active session on this browser.
                </p>
              </div>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  onOpenChange(false);
                  onSignOut();
                }}
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </Button>
            </div>
          </TabsContent>

          {/* 5. Appearance */}
          <TabsContent value="appearance" className="space-y-4">
            <div className="space-y-2">
              <Label>Theme Preference</Label>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { id: 'dark', label: 'Dark Navy', icon: Moon },
                  { id: 'light', label: 'Light Clean', icon: Sun },
                  { id: 'system', label: 'System', icon: Monitor },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSavePrefs({ theme: opt.id })}
                      className={`flex flex-col items-center gap-2 rounded-xl border p-3 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[#FFB000] bg-[#FFB000]/10 text-[#FFC233]'
                          : 'border-slate-800 bg-[#0B1117] text-[#9BA9B5] hover:border-slate-700'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <Separator />

            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0B1117] p-3.5">
              <div>
                <p className="text-sm font-medium text-slate-100">Compact Sidebar Default</p>
                <p className="text-xs text-[#9BA9B5]">
                  Collapse navigation rail by default for wider workspace canvas.
                </p>
              </div>
              <Switch
                checked={compactSidebar}
                onCheckedChange={(checked) => {
                  setCompactSidebar(checked);
                  handleSavePrefs({ compact_sidebar: checked });
                }}
                aria-label="Compact Sidebar Default"
              />
            </div>
          </TabsContent>

          {/* 6. Notifications */}
          <TabsContent value="notifications" className="space-y-3">
            {[
              {
                key: 'email_notifications',
                label: 'Email Notifications',
                desc: 'Receive important workspace summaries and account updates.',
                value: emailNotifications,
                setter: setEmailNotifications,
              },
              {
                key: 'workspace_alerts',
                label: 'Workspace & Team Alerts',
                desc: 'Get notified about team invitations, role changes, and membership updates.',
                value: workspaceAlerts,
                setter: setWorkspaceAlerts,
              },
              {
                key: 'security_alerts',
                label: 'Security & Sign-In Alerts',
                desc: 'Alerts for password resets, new logins, and access changes.',
                value: securityAlerts,
                setter: setSecurityAlerts,
              },
              {
                key: 'product_updates',
                label: 'Product Release Notes',
                desc: 'Occasional updates about new BILDIT AI capabilities.',
                value: productUpdates,
                setter: setProductUpdates,
              },
            ].map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0B1117] p-3.5"
              >
                <div>
                  <p className="text-sm font-medium text-slate-100">{item.label}</p>
                  <p className="text-xs text-[#9BA9B5]">{item.desc}</p>
                </div>
                <Switch
                  checked={item.value}
                  onCheckedChange={(checked) => {
                    item.setter(checked);
                    handleSavePrefs({ [item.key]: checked });
                  }}
                  aria-label={item.label}
                />
              </div>
            ))}
          </TabsContent>

          {/* 7. AI Model Preferences (Phase 1 preserved) */}
          <TabsContent value="ai">
            <form onSubmit={handleSaveAi} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="settings-default-model">Default Model</Label>
                  <Select value={defaultModel} onValueChange={setDefaultModel}>
                    <SelectTrigger id="settings-default-model">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {AVAILABLE_MODELS.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="settings-max-tokens">Max Response Tokens</Label>
                  <Input
                    id="settings-max-tokens"
                    type="number"
                    min={128}
                    max={16384}
                    step={128}
                    value={maxTokens}
                    onChange={(e) => setMaxTokens(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="settings-temperature">
                    Temperature ({Number(temperature).toFixed(2)})
                  </Label>
                  <span className="text-xs text-[#9BA9B5]">
                    {temperature < 0.4
                      ? 'Focused & Deterministic'
                      : temperature > 1.0
                        ? 'Creative'
                        : 'Balanced'}
                  </span>
                </div>
                <input
                  id="settings-temperature"
                  type="range"
                  min="0"
                  max="1.5"
                  step="0.05"
                  value={temperature}
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                  className="h-2 w-full cursor-pointer accent-[#FFB000]"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0B1117] p-3">
                <div>
                  <p className="text-sm font-medium text-slate-100">
                    Stream AI Responses
                  </p>
                  <p className="text-xs text-[#9BA9B5]">
                    Render tokens live via Server-Sent Events as they generate.
                  </p>
                </div>
                <Switch
                  checked={streamResponses}
                  onCheckedChange={setStreamResponses}
                  aria-label="Stream AI Responses"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="settings-system-prompt">
                  Custom System Instructions
                </Label>
                <Textarea
                  id="settings-system-prompt"
                  rows={4}
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  placeholder="Optional instructions prepended to your conversations..."
                  maxLength={4000}
                />
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving...' : 'Save AI Preferences'}
                </Button>
              </div>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
