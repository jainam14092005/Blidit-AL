import { Layers, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';

export function AuthLayout({ title, description, children }) {
  const { isConfigured } = useAuth();

  return (
    <div className="relative flex min-h-screen w-full flex-col justify-center overflow-hidden bg-[var(--bildit-bg-canvas)] px-4 py-10 bildit-ambient-glow">
      <div className="mx-auto grid w-full max-w-5xl items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
        {/* Left Brand Column */}
        <div className="hidden flex-col justify-center space-y-8 pr-6 lg:flex">
          <BrandLogo size="lg" />

          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#FFB000]/30 bg-[#FFB000]/10 px-3 py-1 text-xs font-medium text-[#FFC233]">
              <Sparkles className="h-3.5 w-3.5" />
              BILDIT AI · Multi-Tenant Workspace Platform
            </div>
            <h1
              className="text-4xl font-extrabold tracking-tight text-[var(--bildit-text-primary)] xl:text-5xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Intelligence built for{' '}
              <span className="bg-gradient-to-r from-[#FFC233] via-[#FFB000] to-[#E59C00] bg-clip-text text-transparent">
                serious teams
              </span>
              .
            </h1>
            <p className="max-w-lg text-base leading-relaxed text-[var(--bildit-text-muted)]">
              Enterprise-ready AI workspaces with role-based access control, team
              invitations, PostgreSQL Row Level Security, and real-time streaming.
            </p>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--bildit-border-subtle)] bg-[var(--bildit-bg-surface)]/90 p-4">
              <div className="mb-2 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#073B50] text-[#FFB000]">
                <Layers className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-semibold text-[var(--bildit-text-primary)]">
                Multi-Tenant Organizations
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--bildit-text-muted)]">
                Switch seamlessly across customer organizations with strict data isolation.
              </p>
            </div>
            <div className="rounded-xl border border-[var(--bildit-border-subtle)] bg-[var(--bildit-bg-surface)]/90 p-4">
              <div className="mb-2 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#073B50] text-[#FFB000]">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <h3 className="text-sm font-semibold text-[var(--bildit-text-primary)]">
                RBAC &amp; PostgreSQL RLS
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--bildit-text-muted)]">
                Owner, Admin, and Member permissions enforced at the database layer.
              </p>
            </div>
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="mx-auto w-full max-w-md">
          <div className="mb-6 flex justify-center lg:hidden">
            <BrandLogo size="lg" />
          </div>

          <Card className="border-[var(--bildit-border-strong)] bg-[var(--bildit-bg-surface)]/95 shadow-2xl shadow-black/50 backdrop-blur-xl">
            <CardHeader className="space-y-1.5 pb-4">
              <div className="mb-1 hidden sm:block lg:hidden">
                <BrandLogo size="sm" />
              </div>
              <CardTitle
                className="text-xl text-[var(--bildit-text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {title}
              </CardTitle>
              {description && <CardDescription>{description}</CardDescription>}
            </CardHeader>

            <CardContent className="space-y-4">
              {!isConfigured && (
                <div className="rounded-xl border border-[#FFB000]/40 bg-[#FFB000]/10 p-3.5 text-xs text-amber-200">
                  <div className="flex items-start gap-2.5">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#FFB000]" />
                    <div className="space-y-1">
                      <p className="font-semibold text-[#FFC233]">
                        Supabase Environment Required
                      </p>
                      <p className="leading-relaxed text-amber-100/85">
                        Configure <code className="rounded bg-black/30 px-1 py-0.5">VITE_SUPABASE_URL</code> and{' '}
                        <code className="rounded bg-black/30 px-1 py-0.5">VITE_SUPABASE_ANON_KEY</code> in{' '}
                        <code className="rounded bg-black/30 px-1 py-0.5">.env</code> to enable authentication.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {children}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
