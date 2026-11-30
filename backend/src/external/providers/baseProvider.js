export class ExternalListingProvider {
  constructor(sourceId) {
    this.sourceId = sourceId;
  }

  /** @returns {Promise<{ items: object[], cursor?: string }>} */
  async searchListings() {
    throw new Error('NOT_IMPLEMENTED');
  }

  /** @returns {Promise<object|null>} */
  async fetchListing() {
    throw new Error('NOT_IMPLEMENTED');
  }

  normalizeListing(raw) {
    return raw;
  }
}

export class NotConfiguredProviderError extends Error {
  constructor(sourceId) {
    super(`Provider ${sourceId} is not configured. Official API or partnership credentials required.`);
    this.code = 'NOT_CONFIGURED';
  }
}
