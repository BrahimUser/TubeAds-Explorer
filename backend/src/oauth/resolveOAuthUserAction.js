/**
 * Decide how to attach a social identity to a local user.
 * Prefer the existing provider account, then email match, otherwise create.
 */
export function resolveOAuthUserAction({ account, userByEmail }) {
  if (account?.user) {
    return { type: 'login', user: account.user };
  }
  if (userByEmail) {
    return { type: 'link', user: userByEmail };
  }
  return { type: 'create' };
}

export function shouldUpdateDisplayName(user, oauthDisplayName) {
  if (!oauthDisplayName) return false;
  const current = String(user?.displayName || '').trim();
  if (!current) return true;
  const phone = String(user?.phoneNumber || '').trim();
  return Boolean(phone) && current === phone;
}
