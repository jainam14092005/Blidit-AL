// Provider-independent Business Discovery Interface & Data Governance Policy

export type BusinessProviderId =
  | 'google_places'
  | 'licensed_api'
  | 'public_registry'
  | 'csv_import';

export interface ProviderCapabilities {
  supportsSearch: boolean;
  supportsDetails: boolean;
  supportsGeoFilter: boolean;
  supportsRatingFilter: boolean;
  supportsPagination: boolean;
  supportsBulkExport: boolean;
}

export interface ProviderRateLimits {
  requestsPerMinute: number;
  maxResultsPerPage: number;
  recommendedDelayMs: number;
}

export interface DataRetentionPolicy {
  retentionTier: 'place_id_only' | 'ephemeral_cache' | 'workspace_standard' | 'export_allowed';
  canDisplay: boolean;
  canPersistPlaceId: boolean;
  canPersistExtendedDetails: boolean;
  canCacheEphemeral: boolean;
  ephemeralCacheHours: number;
  canEnrichFromWebsite: boolean;
  canExportBulk: boolean;
  requiresAttribution: boolean;
  attributionText: string;
  restrictedExportFields: string[];
}

export interface BusinessSearchParams {
  query?: string;
  city?: string;
  country?: string;
  industry?: string;
  latitude?: number;
  longitude?: number;
  radiusMeters?: number;
  minRating?: number;
  maxResults?: number;
  pageToken?: string;
}

export interface NormalizedBusiness {
  externalId: string;
  providerId: BusinessProviderId;
  googlePlaceId?: string | null;
  name: string;
  category: string;
  subcategories: string[];
  address: string;
  locality?: string;
  city: string;
  state?: string;
  postalCode?: string;
  country: string;
  latitude?: number | null;
  longitude?: number | null;
  website?: string | null;
  normalizedDomain?: string | null;
  phone?: string | null;
  email?: string | null;
  rating?: number | null;
  reviewCount: number;
  priceLevel?: string | null;
  businessStatus: 'operational' | 'closed_temporarily' | 'closed_permanently' | 'unknown';
  sourceUrl?: string | null;
  attributionText: string;
  confidenceScore: number;
  fetchedAt: string;
}

export interface BusinessSearchResult {
  providerId: BusinessProviderId;
  items: NormalizedBusiness[];
  nextPageToken?: string;
  totalReturned: number;
  attributionRequired: boolean;
  attributionText: string;
  latencyMs: number;
}

export interface BusinessProviderAdapter {
  readonly providerId: BusinessProviderId;
  readonly displayName: string;
  isConfigured(): boolean;
  getCapabilities(): ProviderCapabilities;
  getRateLimits(): ProviderRateLimits;
  getDataRetentionPolicy(): DataRetentionPolicy;
  searchBusinesses(params: BusinessSearchParams): Promise<BusinessSearchResult>;
  getBusinessDetails(externalId: string): Promise<NormalizedBusiness | null>;
  normalizeResponse(raw: unknown, context?: Partial<BusinessSearchParams>): NormalizedBusiness | null;
}

export function getEnvVar(key: string): string {
  const denoGlobal = (globalThis as { Deno?: { env?: { get?: (k: string) => string | undefined } } }).Deno;
  if (denoGlobal?.env?.get) {
    return denoGlobal.env.get(key) ?? '';
  }
  const procGlobal = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  if (procGlobal?.env) {
    return procGlobal.env[key] ?? '';
  }
  return '';
}

export function extractDomainFromUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const withProto = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
    const u = new URL(withProto);
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

export function sanitizeRecordForExport(
  record: Record<string, unknown>,
  policy: DataRetentionPolicy,
): { sanitized: Record<string, unknown>; excludedFields: string[] } {
  const excludedFields: string[] = [];
  if (policy.canExportBulk && policy.restrictedExportFields.length === 0) {
    return { sanitized: { ...record }, excludedFields };
  }

  const restricted = new Set(policy.restrictedExportFields);
  const sanitized: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(record)) {
    if (restricted.has(key)) {
      excludedFields.push(key);
      continue;
    }
    sanitized[key] = value;
  }

  return { sanitized, excludedFields };
}
