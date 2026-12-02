import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  buildDiscoveryQueryPayload,
  DEFAULT_PILOT_CONFIG,
  DISCOVERY_PROVIDER_METADATA,
} from '@/modules/discovery';
import {
  DEFAULT_SCORING_WEIGHTS,
  getQualificationTier,
} from '@/modules/leads';
import {
  discoverySearchFilterSchema,
  scoringWeightsSchema,
} from '@/schemas/discoverySchema';
import { sanitizeRecordForExport } from '../../supabase/functions/_shared/business/businessProviderInterface.ts';
import { GooglePlacesProvider } from '../../supabase/functions/_shared/business/googlePlacesProvider.ts';
import { defaultBusinessProviderRegistry } from '../../supabase/functions/_shared/business/providerRegistry.ts';
import {
  isPublicIpAddress,
  validateExternalUrl,
  validateResolvedHostname,
} from '../../supabase/functions/_shared/security/ssrfGuard.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

function collectFrontendFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFrontendFiles(full));
    } else if (/\.(js|jsx|ts|tsx|html|css)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('Phase 4 Sprint 1 — Foundation, Schema, Governance & SSRF Security', () => {
  it('defines complete Phase 4 SQL schema and workspace RLS policies', () => {
    const schemaSql = fs.readFileSync(
      path.join(rootDir, 'supabase/migrations/20261202000003_phase4_schema.sql'),
      'utf8',
    );
    const rlsSql = fs.readFileSync(
      path.join(rootDir, 'supabase/migrations/20261202000004_phase4_rls.sql'),
      'utf8',
    );

    const expectedTables = [
      'workspace_discovery_settings',
      'businesses',
      'business_sources',
      'business_contacts',
      'business_social_links',
      'research_searches',
      'research_jobs',
      'website_audits',
      'business_verifications',
      'lead_notes',
      'lead_tags',
      'lead_tag_assignments',
      'duplicate_groups',
      'duplicate_candidates',
      'do_not_pursue',
      'provider_configs',
      'provider_usage_logs',
      'import_jobs',
      'export_jobs',
    ];

    for (const table of expectedTables) {
      expect(schemaSql).toContain(`create table if not exists public.${table}`);
      expect(rlsSql).toContain(`alter table public.${table} enable row level security;`);
    }

    // Reconciles cleanly with Phase 3 public.leads without dropping/recreating it
    expect(schemaSql).toContain('alter table public.leads');
    expect(schemaSql).not.toMatch(/create table if not exists public\.leads\b/i);
    expect(rlsSql).toContain('public.is_workspace_member(workspace_id)');
    expect(rlsSql).toContain('public.is_workspace_admin(workspace_id)');
  });

  it('registers business providers and enforces Google Places data governance', () => {
    const providers = defaultBusinessProviderRegistry.listProviders();
    const ids = providers.map((p) => p.providerId);
    expect(ids).toEqual(['google_places', 'licensed_api', 'csv_import']);

    const google = new GooglePlacesProvider();
    const policy = google.getDataRetentionPolicy();
    expect(policy.retentionTier).toBe('place_id_only');
    expect(policy.canPersistPlaceId).toBe(true);
    expect(policy.canPersistExtendedDetails).toBe(false);
    expect(policy.canExportBulk).toBe(false);
    expect(policy.requiresAttribution).toBe(true);
    expect(policy.attributionText).toBe('Powered by Google');

    const sampleNormalized = google.normalizeResponse({
      id: 'ChIJ_sample_bengaluru_123',
      displayName: { text: 'Koramangala Roast House' },
      formattedAddress: '80 Feet Rd, Koramangala, Bengaluru, Karnataka 560034, India',
      addressComponents: [
        { longText: 'Koramangala', types: ['sublocality_level_1'] },
        { longText: 'Bengaluru', types: ['locality'] },
        { longText: 'Karnataka', types: ['administrative_area_level_1'] },
        { longText: 'India', types: ['country'] },
      ],
      location: { latitude: 12.9352, longitude: 77.6245 },
      websiteUri: 'https://www.roasthouse.example.in',
      nationalPhoneNumber: '080 4123 4567',
      rating: 4.4,
      userRatingCount: 312,
      businessStatus: 'OPERATIONAL',
      primaryTypeDisplayName: { text: 'Cafe' },
    });

    expect(sampleNormalized).not.toBeNull();
    expect(sampleNormalized.googlePlaceId).toBe('ChIJ_sample_bengaluru_123');
    expect(sampleNormalized.city).toBe('Bengaluru');
    expect(sampleNormalized.normalizedDomain).toBe('roasthouse.example.in');
    expect(sampleNormalized.attributionText).toBe('Powered by Google');

    // Restricted Google Places metrics must be stripped before CSV/bulk export
    const { sanitized, excludedFields } = sanitizeRecordForExport(
      {
        name: sampleNormalized.name,
        city: sampleNormalized.city,
        rating: sampleNormalized.rating,
        reviewCount: sampleNormalized.reviewCount,
        googleMapsUri: 'https://maps.google.com/?cid=123',
      },
      policy,
    );
    expect(sanitized.name).toBe('Koramangala Roast House');
    expect(sanitized.rating).toBeUndefined();
    expect(sanitized.reviewCount).toBeUndefined();
    expect(excludedFields).toContain('rating');
    expect(excludedFields).toContain('reviewCount');
  });

  it('blocks SSRF targets, private networks, metadata endpoints, and non-HTTP schemes', async () => {
    const valid = validateExternalUrl('https://www.example.com/about');
    expect(valid.ok).toBe(true);
    expect(valid.hostname).toBe('www.example.com');

    const blockedUrls = [
      'file:///etc/passwd',
      'ftp://example.com/file',
      'javascript:alert(1)',
      'http://localhost:3000',
      'http://127.0.0.1/admin',
      'http://169.254.169.254/latest/meta-data/',
      'http://metadata.google.internal/computeMetadata/v1/',
      'http://10.0.0.5/internal',
      'http://172.16.0.10/',
      'http://192.168.1.1/',
      'http://[::1]/',
      'http://[::ffff:127.0.0.1]/',
      'http://redis:6379/',
      'https://user:pass@example.com/',
      'https://example.com:8080/admin',
      'http://2130706433/',
    ];

    for (const url of blockedUrls) {
      expect(validateExternalUrl(url).ok, `Expected SSRF guard to block ${url}`).toBe(false);
    }

    expect(isPublicIpAddress('93.184.216.34')).toBe(true);
    expect(isPublicIpAddress('10.20.30.40')).toBe(false);
    expect(isPublicIpAddress('169.254.169.254')).toBe(false);

    const dnsBlocked = await validateResolvedHostname('rebind.example.com', async () => [
      '127.0.0.1',
    ]);
    expect(dnsBlocked.ok).toBe(false);

    const dnsAllowed = await validateResolvedHostname('example.com', async () => ['93.184.216.34']);
    expect(dnsAllowed.ok).toBe(true);
  });

  it('validates discovery filters, scoring weights, and qualification tiers', () => {
    expect(DEFAULT_PILOT_CONFIG.city).toBe('Bengaluru');
    expect(DISCOVERY_PROVIDER_METADATA.length).toBe(3);

    const parsedFilter = discoverySearchFilterSchema.safeParse({
      city: 'Bengaluru',
      country: 'India',
      industry: 'Restaurants',
      radiusKm: 15,
    });
    expect(parsedFilter.success).toBe(true);

    const emptyFilter = discoverySearchFilterSchema.safeParse({
      city: 'Bengaluru',
      country: 'India',
      query: '',
      industry: '',
    });
    expect(emptyFilter.success).toBe(false);

    const payload = buildDiscoveryQueryPayload({ industry: 'Cafes' });
    expect(payload.city).toBe('Bengaluru');
    expect(payload.radiusMeters).toBe(15000);

    expect(scoringWeightsSchema.safeParse(DEFAULT_SCORING_WEIGHTS).success).toBe(true);
    expect(
      scoringWeightsSchema.safeParse({ ...DEFAULT_SCORING_WEIGHTS, digital_gap: 50 }).success,
    ).toBe(false);

    expect(getQualificationTier(88)).toBe('hot');
    expect(getQualificationTier(65)).toBe('warm');
    expect(getQualificationTier(45)).toBe('cold');
    expect(getQualificationTier(20)).toBe('poor_fit');
  });

  it('keeps Phase 4 external API secrets strictly out of frontend source files', () => {
    const srcFiles = collectFrontendFiles(path.join(rootDir, 'src')).filter(
      (filePath) => !filePath.includes(`${path.sep}test${path.sep}`),
    );
    const phase4SecretPatterns = [
      /GOOGLE_PLACES_API_KEY/,
      /PAGESPEED_INSIGHTS_API_KEY/,
      /LICENSED_BUSINESS_API_KEY/,
      /CONTACT_VERIFY_API_KEY/,
      /AIza[0-9A-Za-z_-]{35}/,
    ];

    for (const file of srcFiles) {
      const content = fs.readFileSync(file, 'utf8');
      for (const pattern of phase4SecretPatterns) {
        expect(content, `Phase 4 secret pattern ${pattern} leaked in ${file}`).not.toMatch(
          pattern,
        );
      }
    }
  });
});
