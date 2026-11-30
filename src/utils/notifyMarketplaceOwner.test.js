import {
  buildFormalArabicOwnerNotice,
  extractFacebookSourceUrl,
  marketplacePublicUrlForListing,
} from './notifyMarketplaceOwner';

describe('notifyMarketplaceOwner', () => {
  test('extracts Facebook Marketplace source URL from AI draft description', () => {
    const description = [
      'Nice car',
      '',
      '---',
      'Source: https://www.facebook.com/marketplace/item/123456/',
      '(AI draft — pending admin review)',
    ].join('\n');
    expect(extractFacebookSourceUrl(description)).toBe(
      'https://www.facebook.com/marketplace/item/123456/',
    );
  });

  test('returns empty when no source URL is present', () => {
    expect(extractFacebookSourceUrl('Just a normal listing')).toBe('');
  });

  test('builds a formal Arabic notice with public listing url', () => {
    const text = buildFormalArabicOwnerNotice({
      title: 'بيجو 208',
      marketplaceUrl: 'http://localhost:3000/listing/abc',
    });
    expect(text).toContain('السلام عليكم');
    expect(text).toContain('بيجو 208');
    expect(text).toContain('http://localhost:3000/listing/abc');
    expect(text).toContain('Marketplace');
  });

  test('builds a formal Arabic notice with claim url', () => {
    const text = buildFormalArabicOwnerNotice({
      title: 'بيجو 208',
      marketplaceUrl: 'http://localhost:3000/listing/abc',
      claimUrl: 'http://localhost:3000/claim/tok123',
    });
    expect(text).toContain('http://localhost:3000/claim/tok123');
    expect(text).not.toContain('http://localhost:3000/listing/abc');
    expect(text).toContain('رقم هاتفكم');
  });

  test('builds public listing urls', () => {
    expect(marketplacePublicUrlForListing('abc-123')).toMatch(/\/listing\/abc-123$/);
  });
});
