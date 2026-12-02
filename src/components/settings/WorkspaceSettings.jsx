import { useEffect, useRef, useState } from 'react';
import { Building2, Camera, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { usePermissions } from '@/hooks/usePermissions';
import {
  COMPANY_SIZE_OPTIONS,
  COUNTRY_OPTIONS,
  INDUSTRY_OPTIONS,
} from '@/lib/constants';
import { normalizeErrorMessage, validateImageUpload } from '@/lib/errorMessages';
import { getInitials } from '@/lib/utils';

export function WorkspaceSettings({
  activeWorkspace,
  onUpdateWorkspace,
  onUploadWorkspaceLogo,
  onDeleteWorkspace,
  onOpenCreateWorkspace,
  onCloseDialog,
  onStatus,
  onError,
}) {
  const toast = useToast();
  const permissions = usePermissions(activeWorkspace);
  const logoInputRef = useRef(null);

  const [wsName, setWsName] = useState('');
  const [wsDescription, setWsDescription] = useState('');
  const [industry, setIndustry] = useState('');
  const [companySize, setCompanySize] = useState('');
  const [country, setCountry] = useState('');
  const [stateRegion, setStateRegion] = useState('');
  const [city, setCity] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setWsName(activeWorkspace?.name || '');
    setWsDescription(activeWorkspace?.description || '');
    setIndustry(activeWorkspace?.industry || '');
    setCompanySize(activeWorkspace?.company_size || '');
    setCountry(activeWorkspace?.country || '');
    setStateRegion(activeWorkspace?.state || '');
    setCity(activeWorkspace?.city || '');
    setDeleteConfirmName('');
  }, [activeWorkspace]);

  if (!activeWorkspace) {
    return (
      <div className="py-8 text-center space-y-3">
        <Building2 className="mx-auto h-8 w-8 text-slate-500" />
        <p className="text-sm text-[#9BA9B5]">No active workspace selected.</p>
        <Button
          type="button"
          onClick={() => {
            onCloseDialog?.();
            onOpenCreateWorkspace?.();
          }}
        >
          <Plus className="h-4 w-4" />
          Create Workspace
        </Button>
      </div>
    );
  }

  const handleLogoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validationError = validateImageUpload(file);
    if (validationError) {
      onError?.(validationError);
      toast.error('Invalid logo', validationError);
      return;
    }

    setUploadingLogo(true);
    onStatus?.('');
    onError?.('');
    try {
      await onUploadWorkspaceLogo?.(activeWorkspace.id, file);
      onStatus?.('Workspace logo updated.');
      toast.success('Logo updated', 'Workspace logo uploaded successfully.');
    } catch (err) {
      const msg = normalizeErrorMessage(err, 'Failed to upload workspace logo.');
      onError?.(msg);
      toast.error('Upload failed', msg);
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) {
        logoInputRef.current.value = '';
      }
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!wsName.trim()) {
      onError?.('Workspace name is required.');
      return;
    }

    setSaving(true);
    onStatus?.('');
    onError?.('');
    try {
      await onUpdateWorkspace(activeWorkspace.id, {
        name: wsName.trim(),
        description: wsDescription.trim(),
        industry: industry.trim(),
        company_size: companySize.trim(),
        country: country.trim(),
        state: stateRegion.trim(),
        city: city.trim(),
      });
      onStatus?.('Workspace details updated.');
      toast.success('Workspace updated', `${wsName.trim()} settings saved.`);
    } catch (err) {
      const msg = normalizeErrorMessage(err, 'Failed to update workspace.');
      onError?.(msg);
      toast.error('Update failed', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!permissions.canDeleteWorkspace || !onDeleteWorkspace) return;
    if (deleteConfirmName.trim() !== activeWorkspace.name.trim()) {
      onError?.(`Type "${activeWorkspace.name}" exactly to confirm deletion.`);
      return;
    }

    setDeleting(true);
    onStatus?.('');
    onError?.('');
    try {
      await onDeleteWorkspace(activeWorkspace.id);
      toast.info('Workspace deleted', `${activeWorkspace.name} has been permanently removed.`);
      onCloseDialog?.();
    } catch (err) {
      const msg = normalizeErrorMessage(err, 'Failed to delete workspace.');
      onError?.(msg);
      toast.error('Deletion failed', msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Workspace Header & Logo */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B1117]/80 p-3.5">
        <div className="flex items-center gap-3">
          {activeWorkspace.logo_url ? (
            <img
              src={activeWorkspace.logo_url}
              alt={activeWorkspace.name}
              className="h-12 w-12 rounded-xl object-cover"
            />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#FFC233] to-[#FFB000] text-sm font-bold text-[#0B1117]">
              {getInitials(activeWorkspace.name, 'W')}
            </div>
          )}
          <div>
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-white">{activeWorkspace.name}</p>
              <Badge variant="amber" className="uppercase text-[10px]">
                {activeWorkspace.role}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-[#9BA9B5]">
              Slug: <code className="font-mono text-[#FFC233]">{activeWorkspace.slug}</code>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {permissions.canManageWorkspaceSettings && onUploadWorkspaceLogo && (
            <>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleLogoChange}
                className="hidden"
                aria-label="Upload workspace logo"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => logoInputRef.current?.click()}
                disabled={uploadingLogo}
              >
                <Camera className="h-3.5 w-3.5" />
                {uploadingLogo ? 'Uploading...' : 'Logo'}
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              onCloseDialog?.();
              onOpenCreateWorkspace?.();
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            New Workspace
          </Button>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="settings-ws-name">Workspace Name</Label>
          <Input
            id="settings-ws-name"
            value={wsName}
            onChange={(e) => setWsName(e.target.value)}
            disabled={!permissions.canManageWorkspaceSettings || saving}
            maxLength={80}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="settings-ws-industry">Industry</Label>
            <Select
              value={industry || 'none'}
              onValueChange={(v) => setIndustry(v === 'none' ? '' : v)}
              disabled={!permissions.canManageWorkspaceSettings || saving}
            >
              <SelectTrigger id="settings-ws-industry">
                <SelectValue placeholder="Select industry" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not specified</SelectItem>
                {INDUSTRY_OPTIONS.map((opt) => (
                  <SelectItem key={opt} value={opt}>
                    {opt}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="settings-ws-size">Company Size</Label>
            <Select
              value={companySize || 'none'}
              onValueChange={(v) => setCompanySize(v === 'none' ? '' : v)}
              disabled={!permissions.canManageWorkspaceSettings || saving}
            >
              <SelectTrigger id="settings-ws-size">
                <SelectValue placeholder="Select size" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not specified</SelectItem>
                {COMPANY_SIZE_OPTIONS.map((opt) => (
                  <SelectItem key={opt} value={opt}>
                    {opt}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="settings-ws-country">Country</Label>
            <Select
              value={country || 'none'}
              onValueChange={(v) => setCountry(v === 'none' ? '' : v)}
              disabled={!permissions.canManageWorkspaceSettings || saving}
            >
              <SelectTrigger id="settings-ws-country">
                <SelectValue placeholder="Country" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not specified</SelectItem>
                {COUNTRY_OPTIONS.map((opt) => (
                  <SelectItem key={opt} value={opt}>
                    {opt}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="settings-ws-state">State</Label>
            <Input
              id="settings-ws-state"
              value={stateRegion}
              onChange={(e) => setStateRegion(e.target.value)}
              disabled={!permissions.canManageWorkspaceSettings || saving}
              placeholder="Karnataka"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="settings-ws-city">City</Label>
            <Input
              id="settings-ws-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              disabled={!permissions.canManageWorkspaceSettings || saving}
              placeholder="Bengaluru"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="settings-ws-desc">Description</Label>
          <Textarea
            id="settings-ws-desc"
            rows={2}
            value={wsDescription}
            onChange={(e) => setWsDescription(e.target.value)}
            disabled={!permissions.canManageWorkspaceSettings || saving}
          />
        </div>

        {permissions.canManageWorkspaceSettings ? (
          <div className="flex justify-end">
            <Button type="submit" disabled={saving || !wsName.trim()}>
              {saving ? 'Saving...' : 'Update Workspace'}
            </Button>
          </div>
        ) : (
          <p className="text-xs text-[#9BA9B5]">
            Only workspace Owners and Admins can modify workspace settings.
          </p>
        )}
      </form>

      {permissions.canDeleteWorkspace && onDeleteWorkspace && (
        <>
          <Separator />
          <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <div className="space-y-1 text-xs">
                <p className="font-semibold text-red-300">Danger Zone — Delete Workspace</p>
                <p className="text-slate-400">
                  Deleting <strong>{activeWorkspace.name}</strong> permanently removes all
                  conversations, messages, invitations, and memberships. Only workspace owners
                  can perform this action.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={deleteConfirmName}
                onChange={(e) => setDeleteConfirmName(e.target.value)}
                placeholder={`Type "${activeWorkspace.name}" to confirm`}
                aria-label="Confirm workspace name for deletion"
                className="text-xs"
                disabled={deleting}
              />
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleDelete}
                disabled={
                  deleting || deleteConfirmName.trim() !== activeWorkspace.name.trim()
                }
                className="shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deleting ? 'Deleting...' : 'Delete Workspace'}
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
