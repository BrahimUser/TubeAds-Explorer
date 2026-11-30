import { ExternalListingProvider, NotConfiguredProviderError } from './baseProvider.js';

/** Stub until Avito.ma partnership or licensed feed is available. */
export class AvitoMaProvider extends ExternalListingProvider {
  constructor() {
    super('avito_ma');
  }

  async searchListings() {
    throw new NotConfiguredProviderError(this.sourceId);
  }

  async fetchListing() {
    throw new NotConfiguredProviderError(this.sourceId);
  }
}
