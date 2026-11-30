import { AvitoMaProvider } from './avitoMaProvider.js';
import { FacebookMarketplaceProvider } from './facebookMarketplaceProvider.js';

const providers = {
  avito_ma: new AvitoMaProvider(),
  facebook_marketplace: new FacebookMarketplaceProvider(),
};

export function getProvider(sourceId) {
  return providers[sourceId] ?? null;
}
