import { useEffect, useRef, useState } from 'react';
import { Camera, LogOut, Save } from 'lucide-react';
import { UserAvatar } from '@/components/common/UserAvatar';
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
import { useToast } from '@/components/ui/toast';
import { COUNTRY_OPTIONS } from '@/lib/constants';
import { normalizeErrorMessage, validateImageUpload } from '@/lib/errorMessages';

export function ProfileSettings({
  user,
  profile,
  onSaveProfile,
  onUploadAvatar,
  onSignOut,
  onStatus,
  onError,
}) {
  const toast = useToast();
  const fileInputRef = useRef(null);

  const [fullName, setFullName] = useState(
    profile?.full_name || user?.user_metadata?.full_name || '',
  );
  const [phone, setPhone] = useState(profile?.phone || '');
  const [jobTitle, setJobTitle] = useState(profile?.job_title || '');
  const [companyName, setCompanyName] = useState(profile?.company_name || '');
  const [country, setCountry] = useState(profile?.country || '');
  const [stateRegion, setStateRegion] = useState(profile?.state || '');
  const [city, setCity] = useState(profile?.city || '');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  useEffect(() => {
    setFullName(profile?.full_name || user?.user_metadata?.full_name || '');
    setPhone(profile?.phone || '');
    setJobTitle(profile?.job_title || '');
    setCompanyName(profile?.company_name || '');
    setCountry(profile?.country || '');
    setStateRegion(profile?.state || '');
    setCity(profile?.city || '');
  }, [profile, user]);

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validationError = validateImageUpload(file);
    if (validationError) {
      onError?.(validationError);
      toast.error('Invalid image', validationError);
      return;
    }

    setUploadingAvatar(true);
    onStatus?.('');
    onError?.('');
    try {
      await onUploadAvatar?.(file);
      onStatus?.('Profile photo updated.');
      toast.success('Avatar updated', 'Your profile photo has been uploaded.');
    } catch (err) {
      const msg = normalizeErrorMessage(err, 'Failed to upload profile photo.');
      onError?.(msg);
      toast.error('Upload failed', msg);
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    onStatus?.('');
    onError?.('');

    if (!fullName.trim()) {
      const msg = 'Full name is required.';
      onError?.(msg);
      return;
    }

    setSaving(true);
    try {
      await onSaveProfile({
        full_name: fullName.trim(),
        phone: phone.trim(),
        job_title: jobTitle.trim(),
        company_name: companyName.trim(),
        country: country.trim(),
        state: stateRegion.trim(),
        city: city.trim(),
      });
      onStatus?.('Profile updated.');
      toast.success('Profile updated', 'Your profile changes have been saved.');
    } catch (err) {
      const msg = normalizeErrorMessage(err, 'Failed to update profile.');
      onError?.(msg);
      toast.error('Update failed', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Avatar Upload Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#0B1117]/80 p-3.5">
        <div className="flex items-center gap-3">
          <UserAvatar profile={profile} user={user} className="h-14 w-14" />
          <div>
            <p className="text-sm font-semibold text-slate-100">
              {fullName || user?.email || 'Builder'}
            </p>
            <p className="text-xs text-[#9BA9B5]">{user?.email || profile?.email || ''}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              PNG, JPEG, or WebP up to 2 MB
            </p>
          </div>
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleAvatarChange}
            className="hidden"
            aria-label="Upload profile image"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingAvatar || !onUploadAvatar}
          >
            <Camera className="h-3.5 w-3.5" />
            {uploadingAvatar ? 'Uploading...' : 'Upload Photo'}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="settings-fullname">Full Name</Label>
          <Input
            id="settings-fullname"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your display name"
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="settings-email">Email Address</Label>
          <Input
            id="settings-email"
            value={user?.email || profile?.email || ''}
            disabled
            className="opacity-70"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="settings-jobtitle">Role / Job Title</Label>
          <Input
            id="settings-jobtitle"
            value={jobTitle}
            onChange={(e) => setJobTitle(e.target.value)}
            placeholder="e.g. Principal Engineer"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="settings-phone">Phone Number</Label>
          <Input
            id="settings-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98765 43210"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="settings-company">Company Name</Label>
          <Input
            id="settings-company"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="Acme Inc."
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="settings-country">Country</Label>
          <Select value={country || 'none'} onValueChange={(v) => setCountry(v === 'none' ? '' : v)}>
            <SelectTrigger id="settings-country">
              <SelectValue placeholder="Select country" />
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
          <Label htmlFor="settings-state">State / Province</Label>
          <Input
            id="settings-state"
            value={stateRegion}
            onChange={(e) => setStateRegion(e.target.value)}
            placeholder="Karnataka"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="settings-city">City</Label>
          <Input
            id="settings-city"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Bengaluru"
          />
        </div>
      </div>

      <Separator />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onSignOut}
          className="text-red-400 hover:text-red-300"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </Button>

        <Button type="submit" disabled={saving}>
          <Save className="h-3.5 w-3.5" />
          {saving ? 'Saving...' : 'Save Profile'}
        </Button>
      </div>
    </form>
  );
}
