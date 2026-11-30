import { ExternalListingProvider, NotConfiguredProviderError } from './baseProvider.js';

/** Stub — Meta has no public Marketplace listing feed for third parties. */
export class FacebookMarketplaceProvider extends ExternalListingProvider {
  constructor() {
    super('facebook_marketplace');
  }

  async searchListings() {
    throw new NotConfiguredProviderError(this.sourceId);
  }

  async fetchListing() {
    throw new NotConfiguredProviderError(this.sourceId);
  }
}
