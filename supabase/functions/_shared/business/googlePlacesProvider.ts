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

interface GooglePlaceRaw {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  addressComponents?: Array<{ longText?: string; types?: string[] }>;
  location?: { latitude?: number; longitude?: number };
  websiteUri?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string;
  businessStatus?: string;
  primaryTypeDisplayName?: { text?: string };
  types?: string[];
  googleMapsUri?: string;
}

const SEARCH_FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.addressComponents',
  'places.location',
  'places.websiteUri',
  'places.nationalPhoneNumber',
  'places.internationalPhoneNumber',
  'places.rating',
  'places.userRatingCount',
  'places.priceLevel',
  'places.businessStatus',
  'places.primaryTypeDisplayName',
  'places.types',
  'places.googleMapsUri',
  'nextPageToken',
].join(',');

const DETAILS_FIELD_MASK = [
  'id',
  'displayName',
  'formattedAddress',
  'addressComponents',
  'location',
  'websiteUri',
  'nationalPhoneNumber',
  'internationalPhoneNumber',
  'rating',
  'userRatingCount',
  'priceLevel',
  'businessStatus',
  'primaryTypeDisplayName',
  'types',
  'googleMapsUri',
].join(',');

function mapBusinessStatus(raw?: string): NormalizedBusiness['businessStatus'] {
  if (raw === 'OPERATIONAL') return 'operational';
  if (raw === 'CLOSED_TEMPORARILY') return 'closed_temporarily';
  if (raw === 'CLOSED_PERMANENTLY') return 'closed_permanently';
  return 'unknown';
}

function findAddressPart(
  components: GooglePlaceRaw['addressComponents'],
  typeName: string,
): string {
  if (!Array.isArray(components)) return '';
  const match = components.find((c) => Array.isArray(c.types) && c.types.includes(typeName));
  return match?.longText ?? '';
}

export class GooglePlacesProvider implements BusinessProviderAdapter {
  readonly providerId = 'google_places' as const;
  readonly displayName = 'Google Places API (New)';

  isConfigured(): boolean {
    const key = getEnvVar('GOOGLE_PLACES_API_KEY');
    return Boolean(key && !key.startsWith('your-'));
  }

  getCapabilities(): ProviderCapabilities {
    return {
      supportsSearch: true,
      supportsDetails: true,
      supportsGeoFilter: true,
      supportsRatingFilter: true,
      supportsPagination: true,
      supportsBulkExport: false,
    };
  }

  getRateLimits(): ProviderRateLimits {
    return {
      requestsPerMinute: 60,
      maxResultsPerPage: 20,
      recommendedDelayMs: 250,
    };
  }

  /**
   * Google Maps / Places Platform Terms governance:
   * - Persist Place IDs permanently; refresh or keep extended Places attributes ephemeral.
   * - Allow independent enrichment & verification from public business websites.
   * - Exclude Places-sourced proprietary metrics from bulk commercial exports unless verified externally.
   */
  getDataRetentionPolicy(): DataRetentionPolicy {
    return {
      retentionTier: 'place_id_only',
      canDisplay: true,
      canPersistPlaceId: true,
      canPersistExtendedDetails: false,
      canCacheEphemeral: true,
      ephemeralCacheHours: 24,
      canEnrichFromWebsite: true,
      canExportBulk: false,
      requiresAttribution: true,
      attributionText: 'Powered by Google',
      restrictedExportFields: [
        'rating',
        'reviewCount',
        'priceLevel',
        'googleMapsUri',
        'rawPlacesPayload',
      ],
    };
  }

  normalizeResponse(
    raw: unknown,
    context: Partial<BusinessSearchParams> = {},
  ): NormalizedBusiness | null {
    const place = raw as GooglePlaceRaw;
    if (!place || !place.id || !place.displayName?.text) {
      return null;
    }

    const locality =
      findAddressPart(place.addressComponents, 'sublocality_level_1') ||
      findAddressPart(place.addressComponents, 'sublocality');
    const city =
      findAddressPart(place.addressComponents, 'locality') ||
      findAddressPart(place.addressComponents, 'administrative_area_level_2') ||
      context.city ||
      '';
    const state = findAddressPart(place.addressComponents, 'administrative_area_level_1');
    const postalCode = findAddressPart(place.addressComponents, 'postal_code');
    const country =
      findAddressPart(place.addressComponents, 'country') || context.country || '';

    const website = place.websiteUri ?? null;
    const phone = place.internationalPhoneNumber || place.nationalPhoneNumber || null;

    return {
      externalId: place.id,
      providerId: 'google_places',
      googlePlaceId: place.id,
      name: place.displayName.text.trim(),
      category:
        place.primaryTypeDisplayName?.text ||
        context.industry ||
        (Array.isArray(place.types) && place.types[0] ? place.types[0].replace(/_/g, ' ') : ''),
      subcategories: Array.isArray(place.types) ? place.types.slice(0, 6) : [],
      address: place.formattedAddress ?? '',
      locality,
      city,
      state,
      postalCode,
      country,
      latitude: place.location?.latitude ?? null,
      longitude: place.location?.longitude ?? null,
      website,
      normalizedDomain: extractDomainFromUrl(website),
      phone,
      email: null,
      rating: typeof place.rating === 'number' ? place.rating : null,
      reviewCount: typeof place.userRatingCount === 'number' ? place.userRatingCount : 0,
      priceLevel: place.priceLevel ?? null,
      businessStatus: mapBusinessStatus(place.businessStatus),
      sourceUrl: place.googleMapsUri ?? null,
      attributionText: 'Powered by Google',
      confidenceScore: 0.9,
      fetchedAt: new Date().toISOString(),
    };
  }

  async searchBusinesses(params: BusinessSearchParams): Promise<BusinessSearchResult> {
    const apiKey = getEnvVar('GOOGLE_PLACES_API_KEY');
    if (!apiKey || apiKey.startsWith('your-')) {
      throw new Error('GOOGLE_PLACES_API_KEY is not configured on the server.');
    }

    const baseUrl = getEnvVar('GOOGLE_PLACES_BASE_URL') || 'https://places.googleapis.com/v1';
    const timeoutMs = Number(getEnvVar('GOOGLE_PLACES_TIMEOUT_MS') || '15000');

    const queryParts = [params.query, params.industry, params.city, params.country]
      .map((s) => (typeof s === 'string' ? s.trim() : ''))
      .filter(Boolean);
    const textQuery = queryParts.join(' ');
    if (!textQuery) {
      throw new Error('Search query, industry, or location is required.');
    }

    const body: Record<string, unknown> = {
      textQuery,
      pageSize: Math.min(Math.max(params.maxResults ?? 20, 1), 20),
    };

    if (typeof params.minRating === 'number' && params.minRating > 0) {
      body.minRating = Math.min(Math.max(params.minRating, 0), 5);
    }
    if (params.pageToken) {
      body.pageToken = params.pageToken;
    }
    if (typeof params.latitude === 'number' && typeof params.longitude === 'number') {
      body.locationBias = {
        circle: {
          center: { latitude: params.latitude, longitude: params.longitude },
          radius: Math.min(Math.max(params.radiusMeters ?? 10000, 500), 50000),
        },
      };
    }

    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${baseUrl}/places:searchText`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': SEARCH_FIELD_MASK,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      const payload = await response.json();
      if (!response.ok) {
        const message = payload?.error?.message || `Google Places returned HTTP ${response.status}`;
        throw new Error(message);
      }

      const rawPlaces = Array.isArray(payload?.places) ? payload.places : [];
      const items = rawPlaces
        .map((p: unknown) => this.normalizeResponse(p, params))
        .filter((item: NormalizedBusiness | null): item is NormalizedBusiness => item !== null);

      return {
        providerId: 'google_places',
        items,
        nextPageToken: payload?.nextPageToken,
        totalReturned: items.length,
        attributionRequired: true,
        attributionText: 'Powered by Google',
        latencyMs: Date.now() - started,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async getBusinessDetails(externalId: string): Promise<NormalizedBusiness | null> {
    const apiKey = getEnvVar('GOOGLE_PLACES_API_KEY');
    if (!apiKey || apiKey.startsWith('your-')) {
      throw new Error('GOOGLE_PLACES_API_KEY is not configured on the server.');
    }

    const cleanId = externalId.replace(/^places\//, '').trim();
    if (!cleanId) return null;

    const baseUrl = getEnvVar('GOOGLE_PLACES_BASE_URL') || 'https://places.googleapis.com/v1';
    const timeoutMs = Number(getEnvVar('GOOGLE_PLACES_TIMEOUT_MS') || '15000');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${baseUrl}/places/${encodeURIComponent(cleanId)}`, {
        method: 'GET',
        headers: {
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': DETAILS_FIELD_MASK,
        },
        signal: controller.signal,
      });

      if (response.status === 404) return null;
      const payload = await response.json();
      if (!response.ok) {
        const message = payload?.error?.message || `Google Places details HTTP ${response.status}`;
        throw new Error(message);
      }
      return this.normalizeResponse(payload);
    } finally {
      clearTimeout(timer);
    }
  }
}
