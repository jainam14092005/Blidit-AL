import { useState } from 'react';
import { AlertCircle, Building2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import {
  COMPANY_SIZE_OPTIONS,
  COUNTRY_OPTIONS,
  INDUSTRY_OPTIONS,
} from '@/lib/constants';
import { normalizeErrorMessage } from '@/lib/errorMessages';

export function WorkspaceCreationModal({ open, onOpenChange, onCreateWorkspace }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [industry, setIndustry] = useState(INDUSTRY_OPTIONS[0]);
  const [companySize, setCompanySize] = useState(COMPANY_SIZE_OPTIONS[1]);
  const [country, setCountry] = useState(COUNTRY_OPTIONS[0]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Workspace name is required.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await onCreateWorkspace({
        name: trimmed,
        description,
        industry,
        companySize,
        country,
      });
      toast.success('Workspace created', `${created.name} is now active.`);
      setName('');
      setDescription('');
      onOpenChange(false);
    } catch (err) {
      const msg = normalizeErrorMessage(err, 'Failed to create workspace.');
      setError(msg);
      toast.error('Workspace creation failed', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="mb-1 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#FFB000]/30 bg-[#FFB000]/15 text-[#FFB000]">
            <Building2 className="h-5 w-5" />
          </div>
          <DialogTitle>Create New Workspace</DialogTitle>
          <DialogDescription>
            Create an isolated multi-tenant workspace for your organization or team.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="workspace-name">Workspace Name</Label>
            <Input
              id="workspace-name"
              placeholder="e.g. Platform Core"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              disabled={submitting}
              autoFocus
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="workspace-industry">Industry</Label>
              <Select value={industry} onValueChange={setIndustry} disabled={submitting}>
                <SelectTrigger id="workspace-industry">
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
              <Label htmlFor="workspace-size">Company Size</Label>
              <Select value={companySize} onValueChange={setCompanySize} disabled={submitting}>
                <SelectTrigger id="workspace-size">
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

          <div className="space-y-1.5">
            <Label htmlFor="workspace-country">Country</Label>
            <Select value={country} onValueChange={setCountry} disabled={submitting}>
              <SelectTrigger id="workspace-country">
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

          <div className="space-y-1.5">
            <Label htmlFor="workspace-desc">Description (optional)</Label>
            <Textarea
              id="workspace-desc"
              placeholder="What will your team build in this workspace?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              disabled={submitting}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !name.trim()}>
              {submitting ? 'Creating...' : 'Create Workspace'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
