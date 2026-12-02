import {
  type BusinessProviderAdapter,
  type BusinessProviderId,
  type DataRetentionPolicy,
} from './businessProviderInterface.ts';
import { CsvImportProvider } from './csvImportProvider.ts';
import { GooglePlacesProvider } from './googlePlacesProvider.ts';
import { LicensedProviderAdapter } from './licensedProviderAdapter.ts';

export class BusinessProviderRegistry {
  private providers = new Map<BusinessProviderId, BusinessProviderAdapter>();

  constructor() {
    this.register(new GooglePlacesProvider());
    this.register(new LicensedProviderAdapter());
    this.register(new CsvImportProvider());
  }

  register(adapter: BusinessProviderAdapter): void {
    this.providers.set(adapter.providerId, adapter);
  }

  getProvider(providerId: BusinessProviderId): BusinessProviderAdapter | null {
    return this.providers.get(providerId) ?? null;
  }

  listProviders(): Array<{
    providerId: BusinessProviderId;
    displayName: string;
    configured: boolean;
    capabilities: ReturnType<BusinessProviderAdapter['getCapabilities']>;
    rateLimits: ReturnType<BusinessProviderAdapter['getRateLimits']>;
    retentionPolicy: DataRetentionPolicy;
  }> {
    return Array.from(this.providers.values()).map((adapter) => ({
      providerId: adapter.providerId,
      displayName: adapter.displayName,
      configured: adapter.isConfigured(),
      capabilities: adapter.getCapabilities(),
      rateLimits: adapter.getRateLimits(),
      retentionPolicy: adapter.getDataRetentionPolicy(),
    }));
  }

  getDefaultSearchProvider(): BusinessProviderAdapter | null {
    const preferredOrder: BusinessProviderId[] = ['google_places', 'licensed_api'];
    for (const id of preferredOrder) {
      const adapter = this.providers.get(id);
      if (adapter && adapter.isConfigured() && adapter.getCapabilities().supportsSearch) {
        return adapter;
      }
    }
    return null;
  }
}

export const defaultBusinessProviderRegistry = new BusinessProviderRegistry();
