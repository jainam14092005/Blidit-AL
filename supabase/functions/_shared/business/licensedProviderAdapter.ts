import {
  type BusinessProviderAdapter,
  type BusinessSearchParams,
  type BusinessSearchResult,
  type DataRetentionPolicy,
  type NormalizedBusiness,
  type ProviderCapabilities,
  type ProviderRateLimits,
  extractDomainFromUrl,
  getEnvVar,
} from './businessProviderInterface.ts';

interface LicensedRecordRaw {
  id?: string;
  name?: string;
  category?: string;
  address?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  country?: string;
  website?: string;
  phone?: string;
  email?: string;
  rating?: number;
  review_count?: number;
  source_url?: string;
}

export class LicensedProviderAdapter implements BusinessProviderAdapter {
  readonly providerId = 'licensed_api' as const;
  readonly displayName = 'Licensed Business Directory Adapter';

  isConfigured(): boolean {
    const key = getEnvVar('LICENSED_BUSINESS_API_KEY');
    const baseUrl = getEnvVar('LICENSED_BUSINESS_BASE_URL');
    return Boolean(key && baseUrl);
  }

  getCapabilities(): ProviderCapabilities {
    return {
      supportsSearch: true,
      supportsDetails: true,
      supportsGeoFilter: true,
      supportsRatingFilter: false,
      supportsPagination: true,
      supportsBulkExport: true,
    };
  }

  getRateLimits(): ProviderRateLimits {
    return {
      requestsPerMinute: 60,
      maxResultsPerPage: 50,
      recommendedDelayMs: 200,
    };
  }

  getDataRetentionPolicy(): DataRetentionPolicy {
    return {
      retentionTier: 'export_allowed',
      canDisplay: true,
      canPersistPlaceId: false,
      canPersistExtendedDetails: true,
      canCacheEphemeral: true,
      ephemeralCacheHours: 168,
      canEnrichFromWebsite: true,
      canExportBulk: true,
      requiresAttribution: false,
      attributionText: 'Licensed Directory Provider',
      restrictedExportFields: [],
    };
  }

  normalizeResponse(
    raw: unknown,
    context: Partial<BusinessSearchParams> = {},
  ): NormalizedBusiness | null {
    const row = raw as LicensedRecordRaw;
    if (!row || !row.id || !row.name) return null;

    return {
      externalId: String(row.id),
      providerId: 'licensed_api',
      googlePlaceId: null,
      name: String(row.name).trim(),
      category: row.category || context.industry || '',
      subcategories: [],
      address: row.address || '',
      city: row.city || context.city || '',
      state: row.state || '',
      postalCode: row.postal_code || '',
      country: row.country || context.country || '',
      website: row.website ?? null,
      normalizedDomain: extractDomainFromUrl(row.website),
      phone: row.phone ?? null,
      email: row.email ?? null,
      rating: typeof row.rating === 'number' ? row.rating : null,
      reviewCount: typeof row.review_count === 'number' ? row.review_count : 0,
      priceLevel: null,
      businessStatus: 'operational',
      sourceUrl: row.source_url ?? null,
      attributionText: 'Licensed Directory Provider',
      confidenceScore: 0.85,
      fetchedAt: new Date().toISOString(),
    };
  }

  async searchBusinesses(params: BusinessSearchParams): Promise<BusinessSearchResult> {
    if (!this.isConfigured()) {
      throw new Error('Licensed business API provider is not configured.');
    }

    const baseUrl = getEnvVar('LICENSED_BUSINESS_BASE_URL').replace(/\/$/, '');
    const apiKey = getEnvVar('LICENSED_BUSINESS_API_KEY');
    const started = Date.now();

    const searchUrl = new URL(`${baseUrl}/search`);
    if (params.query) searchUrl.searchParams.set('q', params.query);
    if (params.city) searchUrl.searchParams.set('city', params.city);
    if (params.country) searchUrl.searchParams.set('country', params.country);
    if (params.industry) searchUrl.searchParams.set('industry', params.industry);
    if (params.maxResults) searchUrl.searchParams.set('limit', String(params.maxResults));
    if (params.pageToken) searchUrl.searchParams.set('page_token', params.pageToken);

    const response = await fetch(searchUrl.toString(), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
    });

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload?.error || `Licensed provider HTTP ${response.status}`);
    }

    const rawItems = Array.isArray(payload?.results) ? payload.results : [];
    const items = rawItems
      .map((r: unknown) => this.normalizeResponse(r, params))
      .filter((item: NormalizedBusiness | null): item is NormalizedBusiness => item !== null);

    return {
      providerId: 'licensed_api',
      items,
      nextPageToken: payload?.next_page_token,
      totalReturned: items.length,
      attributionRequired: false,
      attributionText: 'Licensed Directory Provider',
      latencyMs: Date.now() - started,
    };
  }

  async getBusinessDetails(externalId: string): Promise<NormalizedBusiness | null> {
    if (!this.isConfigured()) {
      throw new Error('Licensed business API provider is not configured.');
    }

    const baseUrl = getEnvVar('LICENSED_BUSINESS_BASE_URL').replace(/\/$/, '');
    const apiKey = getEnvVar('LICENSED_BUSINESS_API_KEY');

    const response = await fetch(`${baseUrl}/businesses/${encodeURIComponent(externalId)}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: 'application/json',
      },
    });

    if (response.status === 404) return null;
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload?.error || `Licensed provider HTTP ${response.status}`);
    }
    return this.normalizeResponse(payload);
  }
}
