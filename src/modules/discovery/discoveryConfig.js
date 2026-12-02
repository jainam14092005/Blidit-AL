// Configurable pilot & workspace discovery defaults (overridable via workspace_discovery_settings)

export const DEFAULT_PILOT_CONFIG = {
  city: 'Bengaluru',
  country: 'India',
  currency: 'INR',
  radiusKm: 15,
  industries: [
    'Restaurants',
    'Cafes',
    'Retail',
    'Healthcare',
    'Beauty & Wellness',
    'Education',
    'Small Businesses',
    'Startups',
  ],
};

export const DISCOVERY_PROVIDER_METADATA = [
  {
    id: 'google_places',
    label: 'Google Places API (New)',
    attributionRequired: true,
    attributionText: 'Powered by Google',
    supportsBulkExport: false,
    description: 'Live geographic business discovery with Place ID tracking.',
  },
  {
    id: 'licensed_api',
    label: 'Licensed Business Directory',
    attributionRequired: false,
    attributionText: 'Licensed Directory Provider',
    supportsBulkExport: true,
    description: 'Configurable external B2B directory adapter.',
  },
  {
    id: 'csv_import',
    label: 'CSV / Spreadsheet Import',
    attributionRequired: false,
    attributionText: 'Workspace CSV Import',
    supportsBulkExport: true,
    description: 'Import and normalize workspace-owned prospect lists.',
  },
];

export function buildDiscoveryQueryPayload(input) {
  return {
    query: input.query?.trim() || '',
    city: input.city?.trim() || DEFAULT_PILOT_CONFIG.city,
    country: input.country?.trim() || DEFAULT_PILOT_CONFIG.country,
    industry: input.industry?.trim() || '',
    radiusMeters: Math.round((Number(input.radiusKm) || DEFAULT_PILOT_CONFIG.radiusKm) * 1000),
    minRating: typeof input.minRating === 'number' ? input.minRating : undefined,
    maxResults: Number(input.maxResults) || 20,
    websiteFilter: input.websiteFilter || 'all',
    providerId: input.providerId || 'google_places',
    pageToken: input.pageToken || undefined,
  };
}
