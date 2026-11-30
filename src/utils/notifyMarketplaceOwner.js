import { APP_NAME } from '../constants/branding';
import { externalListingPathForId, listingPathForId } from './routing';

/**
 * Extract the Facebook Marketplace source URL embedded in AI draft descriptions.
 * Format: `Source: https://www.facebook.com/marketplace/item/...`
 */
export function extractFacebookSourceUrl(description) {
  const match = String(description || '').match(
    /Source:\s*(https?:\/\/(?:www\.|m\.)?facebook\.com\/marketplace\/item\/[^\s]+)/i,
  );
  if (!match?.[1]) return '';
  return match[1].replace(/[)\],.;]+$/, '').trim();
}

/**
 * Formal Modern Standard Arabic notice for the Marketplace seller.
 * Prefer the one-time claim link so they can edit details and create an account.
 */
export function buildFormalArabicOwnerNotice({ title, marketplaceUrl, claimUrl }) {
  const listingTitle = String(title || '').trim() || 'إعلانكم';
  const claim = String(claimUrl || '').trim();
  const url =
    claim ||
    String(marketplaceUrl || '').trim() ||
    (typeof window !== 'undefined' ? window.location.origin : '');
  const linkLines = claim
    ? [
        `نودّ إعلامكم بأنّ إعلانكم «${listingTitle}» قد نُشر على منصّتنا ${APP_NAME}.`,
        '',
        'يمكنكم مراجعة الإعلان وتعديل معلوماته وإضافة رقم هاتفكم لإنشاء حسابكم عبر الرابط لمرّة واحدة التالي:',
        url,
        '',
        'هذا الرابط صالح لمدّة سبعة أيّام ويُستخدم مرّة واحدة فقط.',
      ]
    : [
        `نودّ إعلامكم بأنّ إعلانكم «${listingTitle}» قد نُشر على منصّتنا ${APP_NAME}، ويمكنكم الاطّلاع عليه عبر الرابط التالي:`,
        url,
        '',
        'إن رغبتم في إزالة الإعلان أو تعديل أيّ معلومات واردة فيه، نرجو التفضّل بالردّ على هذه الرسالة.',
      ];
  return [
    'السلام عليكم ورحمة الله وبركاته،',
    '',
    ...linkLines,
    '',
    'وتفضّلوا بقبول فائق الاحترام والتقدير.',
  ].join('\n');
}

export function marketplacePublicUrlForExternal(listingId) {
  if (!listingId || typeof window === 'undefined') return '';
  return `${window.location.origin}${externalListingPathForId(listingId)}`;
}

export function marketplacePublicUrlForListing(listingId) {
  if (!listingId || typeof window === 'undefined') return '';
  return `${window.location.origin}${listingPathForId(listingId)}`;
}

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through */
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

/**
 * After approving an AI draft: copy a formal Arabic notice and open the
 * original Facebook Marketplace listing so the admin can paste it in Messenger.
 * Meta does not allow sending Marketplace seller messages via API.
 *
 * @returns {{ copied: boolean, opened: boolean, skipped: boolean }}
 */
export async function notifyMarketplaceOwnerOnMessenger({
  originalUrl,
  title,
  marketplaceUrl,
  claimUrl,
}) {
  const url = String(originalUrl || '').trim();
  if (!url) return { copied: false, opened: false, skipped: true };

  const notice = buildFormalArabicOwnerNotice({ title, marketplaceUrl, claimUrl });
  const copied = await copyText(notice);

  let opened = false;
  try {
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    opened = Boolean(win);
  } catch {
    opened = false;
  }

  return { copied, opened, skipped: false };
}

/**
 * Notify the Facebook seller after a native listing (AI draft) is approved.
 * Always prefers copying the claim link when available; opens FB only when source URL exists.
 */
export async function notifyOwnerAfterAiDraftApproved(ad, { claimUrl } = {}) {
  if (!ad?.isAiDraft) return { copied: false, opened: false, skipped: true };
  const originalUrl = extractFacebookSourceUrl(ad.description);
  const claim = String(claimUrl || '').trim();
  if (!originalUrl && !claim) {
    return { copied: false, opened: false, skipped: true };
  }

  const notice = buildFormalArabicOwnerNotice({
    title: ad.title,
    marketplaceUrl: marketplacePublicUrlForListing(ad.id),
    claimUrl: claim,
  });
  const copied = await copyText(notice);

  let opened = false;
  if (originalUrl) {
    try {
      const win = window.open(originalUrl, '_blank', 'noopener,noreferrer');
      opened = Boolean(win);
    } catch {
      opened = false;
    }
  }

  return { copied, opened, skipped: false };
}
