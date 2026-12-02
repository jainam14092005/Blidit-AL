import {
  type BusinessProviderAdapter,
  type BusinessSearchParams,
  type BusinessSearchResult,
  type DataRetentionPolicy,
  type NormalizedBusiness,
  type ProviderCapabilities,
  type ProviderRateLimits,
  extractDomainFromUrl,
} from './businessProviderInterface.ts';

export class CsvImportProvider implements BusinessProviderAdapter {
  readonly providerId = 'csv_import' as const;
  readonly displayName = 'Workspace CSV / Spreadsheet Import';

  isConfigured(): boolean {
    return true;
  }

  getCapabilities(): ProviderCapabilities {
    return {
      supportsSearch: false,
      supportsDetails: false,
      supportsGeoFilter: false,
      supportsRatingFilter: false,
      supportsPagination: false,
      supportsBulkExport: true,
    };
  }

  getRateLimits(): ProviderRateLimits {
    return {
      requestsPerMinute: 120,
      maxResultsPerPage: 1000,
      recommendedDelayMs: 0,
    };
  }

  getDataRetentionPolicy(): DataRetentionPolicy {
    return {
      retentionTier: 'export_allowed',
      canDisplay: true,
      canPersistPlaceId: true,
      canPersistExtendedDetails: true,
      canCacheEphemeral: false,
      ephemeralCacheHours: 0,
      canEnrichFromWebsite: true,
      canExportBulk: true,
      requiresAttribution: false,
      attributionText: 'Workspace CSV Import',
      restrictedExportFields: [],
    };
  }

  normalizeResponse(
    raw: unknown,
    context: Partial<BusinessSearchParams> = {},
  ): NormalizedBusiness | null {
    const row = raw as Record<string, unknown>;
    const name = typeof row?.name === 'string' ? row.name.trim() : '';
    if (!name) return null;

    const website = typeof row.website === 'string' && row.website.trim() ? row.website.trim() : null;
    return {
      externalId: String(row.externalId || row.id || `${name.toLowerCase()}:${row.city || ''}`),
      providerId: 'csv_import',
      googlePlaceId: typeof row.googlePlaceId === 'string' ? row.googlePlaceId : null,
      name,
      category: String(row.category || row.industry || context.industry || ''),
      subcategories: [],
      address: String(row.address || ''),
      city: String(row.city || context.city || ''),
      state: String(row.state || ''),
      postalCode: String(row.postalCode || row.postal_code || ''),
      country: String(row.country || context.country || ''),
      website,
      normalizedDomain: extractDomainFromUrl(website),
      phone: typeof row.phone === 'string' && row.phone.trim() ? row.phone.trim() : null,
      email: typeof row.email === 'string' && row.email.trim() ? row.email.trim() : null,
      rating: typeof row.rating === 'number' ? row.rating : null,
      reviewCount: typeof row.reviewCount === 'number' ? row.reviewCount : 0,
      priceLevel: null,
      businessStatus: 'operational',
      sourceUrl: null,
      attributionText: 'Workspace CSV Import',
      confidenceScore: 0.75,
      fetchedAt: new Date().toISOString(),
    };
  }

  async searchBusinesses(): Promise<BusinessSearchResult> {
    throw new Error('CSV Import provider operates via uploaded records rather than live search.');
  }

  async getBusinessDetails(): Promise<NormalizedBusiness | null> {
    return null;
  }
}
