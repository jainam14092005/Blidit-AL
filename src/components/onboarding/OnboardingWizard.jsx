import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Globe,
  Rocket,
  User,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/hooks/useAuth';
import {
  COMPANY_SIZE_OPTIONS,
  COUNTRY_OPTIONS,
  INDUSTRY_OPTIONS,
} from '@/lib/constants';
import { normalizeErrorMessage } from '@/lib/errorMessages';
import { cn } from '@/lib/utils';

const STEPS = [
  { id: 1, label: 'Profile', icon: User },
  { id: 2, label: 'Organization', icon: Building2 },
  { id: 3, label: 'Location', icon: Globe },
  { id: 4, label: 'Workspace', icon: Building2 },
  { id: 5, label: 'Launch', icon: Rocket },
];

export function OnboardingWizard({
  workspaces = [],
  onCreateWorkspace,
  onCompleteRedirect = '/',
}) {
  const { user, profile, updateProfile } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Step 1: Profile
  const [fullName, setFullName] = useState(
    profile?.full_name || user?.user_metadata?.full_name || '',
  );
  const [jobTitle, setJobTitle] = useState(profile?.job_title || '');
  const [phone, setPhone] = useState(profile?.phone || '');

  // Step 2: Organization
  const [companyName, setCompanyName] = useState(profile?.company_name || '');
  const [industry, setIndustry] = useState(INDUSTRY_OPTIONS[0]);
  const [companySize, setCompanySize] = useState(COMPANY_SIZE_OPTIONS[1]);

  // Step 3: Location
  const [country, setCountry] = useState(profile?.country || COUNTRY_OPTIONS[0]);
  const [stateRegion, setStateRegion] = useState(profile?.state || '');
  const [city, setCity] = useState(profile?.city || '');

  // Step 4: Workspace
  const [workspaceName, setWorkspaceName] = useState(
    workspaces[0]?.name || '',
  );
  const [workspaceDesc, setWorkspaceDesc] = useState('');

  const handleNext = () => {
    setError('');
    if (step === 1 && !fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (step === 2 && !companyName.trim()) {
      setError('Please enter your company or organization name.');
      return;
    }
    if (step === 3 && !country.trim()) {
      setError('Please select your country.');
      return;
    }
    if (step === 4) {
      if (workspaces.length === 0 && !workspaceName.trim()) {
        setError('Please provide a workspace name to create.');
        return;
      }
      if (workspaceName && workspaceName.trim().length > 80) {
        setError('Workspace name must be 80 characters or fewer.');
        return;
      }
    }

    if (step === 3 && !workspaceName.trim() && companyName.trim()) {
      setWorkspaceName(companyName.trim());
    }

    setStep((prev) => Math.min(5, prev + 1));
  };

  const handleCompleteOnboarding = async () => {
    setError('');
    setSubmitting(true);
    try {
      const targetWorkspaceName = workspaceName.trim() || companyName.trim() || 'Primary Workspace';
      const existingMatch = workspaces.find(
        (w) => w.name.toLowerCase() === targetWorkspaceName.toLowerCase(),
      );

      if (!existingMatch && (workspaces.length === 0 || workspaceName.trim())) {
        await onCreateWorkspace({
          name: targetWorkspaceName,
          description: workspaceDesc.trim(),
          industry,
          companySize,
          country,
          state: stateRegion,
          city,
        });
      }

      await updateProfile({
        full_name: fullName.trim(),
        job_title: jobTitle.trim(),
        phone: phone.trim(),
        company_name: companyName.trim(),
        country,
        state: stateRegion.trim(),
        city: city.trim(),
        onboarding_completed: true,
      });

      toast.success('Workspace ready', 'Welcome to BILDIT AI!');
      navigate(onCompleteRedirect, { replace: true });
    } catch (err) {
      const msg = normalizeErrorMessage(err, 'Failed to complete onboarding.');
      setError(msg);
      toast.error('Onboarding error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[var(--bildit-bg-canvas)] px-4 py-10 bildit-ambient-glow">
      <div className="w-full max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <BrandLogo size="md" />
          <span className="rounded-full border border-[#FFB000]/30 bg-[#FFB000]/10 px-3 py-1 text-xs font-medium text-[#FFC233]">
            Step {step} of 5
          </span>
        </div>

        {/* Stepper Progress */}
        <div className="grid grid-cols-5 gap-2">
          {STEPS.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === step;
            const isDone = item.id < step;
            return (
              <div
                key={item.id}
                className={cn(
                  'flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs transition-colors',
                  isActive
                    ? 'border-[#FFB000]/60 bg-[#151E27] text-white'
                    : isDone
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : 'border-slate-800 bg-[#0B1117]/70 text-[#9BA9B5]',
                )}
              >
                {isDone ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                ) : (
                  <Icon className={cn('h-3.5 w-3.5 shrink-0', isActive && 'text-[#FFB000]')} />
                )}
                <span className="hidden truncate sm:inline">{item.label}</span>
              </div>
            );
          })}
        </div>

        <Card className="border-slate-800/90 bg-[#151E27]/95 shadow-2xl">
          <CardHeader>
            <CardTitle style={{ fontFamily: 'var(--font-display)' }}>
              {step === 1 && 'Tell us about yourself'}
              {step === 2 && 'Your organization details'}
              {step === 3 && 'Where are you based?'}
              {step === 4 && 'Create your first workspace'}
              {step === 5 && 'Ready to launch BILDIT AI'}
            </CardTitle>
            <CardDescription>
              {step === 1 && 'Personalize your BILDIT profile for teammates and workspaces.'}
              {step === 2 && 'Help tailor AI workspace context for your company.'}
              {step === 3 && 'Configure regional context for your organization.'}
              {step === 4 && 'Workspaces isolate conversations, team members, and roles.'}
              {step === 5 && 'Review your setup and launch your BILDIT dashboard.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {step === 1 && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="onb-fullname">Full Name</Label>
                  <Input
                    id="onb-fullname"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Morgan"
                    required
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="onb-jobtitle">Job Title</Label>
                    <Input
                      id="onb-jobtitle"
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      placeholder="VP of Engineering"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="onb-phone">Phone (optional)</Label>
                    <Input
                      id="onb-phone"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+1 (555) 234-5678"
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="onb-company">Company / Organization Name</Label>
                  <Input
                    id="onb-company"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Acme Robotics Inc."
                    required
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="onb-industry">Industry</Label>
                    <Select value={industry} onValueChange={setIndustry}>
                      <SelectTrigger id="onb-industry">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {INDUSTRY_OPTIONS.map((opt) => (
                          <SelectItem key={opt} value={opt}>
                            {opt}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="onb-size">Business Size</Label>
                    <Select value={companySize} onValueChange={setCompanySize}>
                      <SelectTrigger id="onb-size">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {COMPANY_SIZE_OPTIONS.map((opt) => (
                          <SelectItem key={opt} value={opt}>
                            {opt}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="onb-country">Country</Label>
                  <Select value={country} onValueChange={setCountry}>
                    <SelectTrigger id="onb-country">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {COUNTRY_OPTIONS.map((opt) => (
                        <SelectItem key={opt} value={opt}>
                          {opt}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="onb-state">State / Province</Label>
                    <Input
                      id="onb-state"
                      value={stateRegion}
                      onChange={(e) => setStateRegion(e.target.value)}
                      placeholder="California"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="onb-city">City</Label>
                    <Input
                      id="onb-city"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="San Francisco"
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                {workspaces.length > 0 && (
                  <div className="rounded-xl border border-[#FFB000]/30 bg-[#FFB000]/10 p-3 text-xs text-amber-100">
                    You already belong to <strong>{workspaces[0].name}</strong>. You can
                    keep it or enter a new workspace name below.
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="onb-ws-name">Workspace Name</Label>
                  <Input
                    id="onb-ws-name"
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    placeholder="e.g. Acme Core Engineering"
                    maxLength={80}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="onb-ws-desc">Workspace Description (optional)</Label>
                  <Textarea
                    id="onb-ws-desc"
                    rows={3}
                    value={workspaceDesc}
                    onChange={(e) => setWorkspaceDesc(e.target.value)}
                    placeholder="Primary AI research and engineering workspace"
                  />
                </div>
              </div>
            )}

            {step === 5 && (
              <div className="space-y-3 rounded-xl border border-slate-800 bg-[#0B1117] p-4 text-xs">
                <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                  <CheckCircle2 className="h-4 w-4" />
                  Setup Summary
                </div>
                <dl className="grid gap-2 sm:grid-cols-2 text-[#9BA9B5]">
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-slate-500">Name</dt>
                    <dd className="text-slate-100 font-medium">{fullName}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-slate-500">Organization</dt>
                    <dd className="text-slate-100 font-medium">{companyName} ({companySize})</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-slate-500">Location</dt>
                    <dd className="text-slate-100 font-medium">
                      {[city, stateRegion, country].filter(Boolean).join(', ')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-wider text-slate-500">Workspace</dt>
                    <dd className="text-[#FFC233] font-semibold">
                      {workspaceName.trim() || workspaces[0]?.name || 'Primary Workspace'}
                    </dd>
                  </div>
                </dl>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setError('');
                  setStep((prev) => Math.max(1, prev - 1));
                }}
                disabled={step === 1 || submitting}
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>

              {step < 5 ? (
                <Button type="button" onClick={handleNext}>
                  Continue
                  <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={handleCompleteOnboarding}
                  disabled={submitting}
                >
                  {submitting ? 'Completing setup...' : 'Launch Dashboard'}
                  {!submitting && <Rocket className="h-4 w-4" />}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
