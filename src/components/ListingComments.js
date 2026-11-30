/**
 * Listing comments — public thread on the product detail page.
 * Supports authenticated members and guest (name + email) comments.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import useIsAdmin from '../hooks/useIsAdmin';
import { useListingComments } from '../queries/useComments';
import { useCreateListingComment, useDeleteListingComment } from '../mutations/useComments';
import { Icon } from './Icons';

const GUEST_STORAGE_KEY = 'marketplace-comment-guest';
const MAX_BODY = 2000;

function loadGuestDraft() {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return { name: '', email: '' };
    const parsed = JSON.parse(raw);
    return {
      name: typeof parsed?.name === 'string' ? parsed.name : '',
      email: typeof parsed?.email === 'string' ? parsed.email : '',
    };
  } catch {
    return { name: '', email: '' };
  }
}

function saveGuestDraft({ name, email }) {
  try {
    localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify({ name, email }));
  } catch {
    // ignore quota / private mode
  }
}

function relativeTime(ts, t) {
  if (!ts) return '';
  const ms = ts instanceof Date ? ts.getTime() : new Date(ts).getTime();
  if (!Number.isFinite(ms)) return '';
  const minutes = Math.round((Date.now() - ms) / 60000);
  if (minutes < 1) return t('product.timeJustNow');
  if (minutes < 60) return t('product.timeMinutesAgo', { minutes });
  const h = Math.round(minutes / 60);
  if (h < 24) return t('product.timeHoursAgo', { hours: h });
  const d = Math.round(h / 24);
  if (d < 14) return t('product.timeDaysAgo', { days: d });
  return t('product.timeWeeksAgo', { weeks: Math.round(d / 7) });
}

function initialLetter(name) {
  const ch = String(name || '').trim().charAt(0);
  return ch ? ch.toUpperCase() : '?';
}

function validateClient({ body, isLoggedIn, guestName, guestEmail, t }) {
  const text = body.trim();
  if (!text) return t('comments.errors.empty');
  if (text.length > MAX_BODY) return t('comments.errors.tooLong');
  if (!isLoggedIn) {
    const name = guestName.trim();
    if (name.length < 2) return t('comments.errors.nameRequired');
    const email = guestEmail.trim();
    if (!email) return t('comments.errors.emailRequired');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return t('comments.errors.emailInvalid');
  }
  return null;
}

function CommentAvatar({ name, logoUrl, isGuest }) {
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt=""
        className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-slate-100"
      />
    );
  }
  return (
    <div
      className={
        'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ring-2 ' +
        (isGuest
          ? 'bg-slate-100 text-slate-500 ring-slate-100'
          : 'bg-brand-50 text-brand-600 ring-brand-100')
      }
      aria-hidden
    >
      {initialLetter(name)}
    </div>
  );
}

function CommentItem({ comment, t, canDelete, onDelete, deleting }) {
  const name = comment.author?.displayName || (comment.isGuest ? t('comments.guest') : t('comments.member'));
  const timeLabel = relativeTime(comment.createdAt, t);

  return (
    <article className="flex gap-3 border-b border-slate-100 py-4 last:border-b-0">
      <CommentAvatar
        name={name}
        logoUrl={comment.author?.shopLogoUrl}
        isGuest={comment.isGuest}
      />
      <div className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="min-w-0 flex-1 truncate text-sm font-bold text-slate-900 sm:flex-none">{name}</p>
          {comment.author?.isPro && !comment.isGuest && (
            <span className="text-emerald-600" title={t('product.proAccount')}>
              <Icon name="check" className="h-3.5 w-3.5" />
            </span>
          )}
          <span
            className={
              'rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ' +
              (comment.isGuest
                ? 'bg-slate-100 text-slate-500'
                : 'bg-brand-50 text-brand-600')
            }
          >
            {comment.isGuest ? t('comments.badgeGuest') : t('comments.badgeMember')}
          </span>
          {timeLabel && (
            <time
              className="text-xs font-medium text-slate-400"
              dateTime={comment.createdAt ? new Date(comment.createdAt).toISOString() : undefined}
            >
              {timeLabel}
            </time>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => onDelete?.(comment)}
              disabled={deleting}
              aria-label={t('comments.delete')}
              title={t('comments.delete')}
              className="ms-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
            >
              <Icon name="trash" className="h-4 w-4" />
            </button>
          )}
        </header>
        <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{comment.body}</p>
      </div>
    </article>
  );
}

export default function ListingComments({ listingId }) {
  const { t } = useTranslation();
  const { user, userProfile, isLoggedIn } = useAuth();
  const { isAdmin } = useIsAdmin();
  const formId = useId();
  const bodyRef = useRef(null);

  const { data, isLoading, isError, error, refetch, isFetching } = useListingComments(listingId);
  const createComment = useCreateListingComment(listingId);
  const deleteComment = useDeleteListingComment(listingId);

  const [body, setBody] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [fieldError, setFieldError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const [deleteError, setDeleteError] = useState(null);

  useEffect(() => {
    if (isLoggedIn) return;
    const draft = loadGuestDraft();
    setGuestName(draft.name);
    setGuestEmail(draft.email);
  }, [isLoggedIn]);

  useEffect(() => {
    if (!successMsg) return undefined;
    const timer = setTimeout(() => setSuccessMsg(null), 4000);
    return () => clearTimeout(timer);
  }, [successMsg]);

  useEffect(() => {
    if (!deleteError) return undefined;
    const timer = setTimeout(() => setDeleteError(null), 5000);
    return () => clearTimeout(timer);
  }, [deleteError]);

  const comments = data?.comments ?? [];
  const total = typeof data?.total === 'number' ? data.total : comments.length;
  const deletingId = deleteComment.isPending ? deleteComment.variables : null;

  const memberName =
    (userProfile?.shopName || userProfile?.displayName || user?.displayName || '').trim() ||
    t('comments.member');

  async function handleDelete(comment) {
    if (!comment?.id || !isAdmin) return;
    const confirmed = window.confirm(t('comments.deleteConfirm'));
    if (!confirmed) return;
    setDeleteError(null);
    try {
      await deleteComment.mutateAsync(comment.id);
    } catch (err) {
      setDeleteError(err?.message || t('comments.errors.deleteFailed'));
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSuccessMsg(null);

    const clientError = validateClient({
      body,
      isLoggedIn,
      guestName,
      guestEmail,
      t,
    });
    if (clientError) {
      setFieldError(clientError);
      bodyRef.current?.focus();
      return;
    }

    setFieldError(null);
    const text = body.trim();

    try {
      const payload = isLoggedIn
        ? { body: text }
        : {
            body: text,
            guestName: guestName.trim(),
            guestEmail: guestEmail.trim().toLowerCase(),
          };

      await createComment.mutateAsync(payload);

      if (!isLoggedIn) {
        saveGuestDraft({ name: guestName.trim(), email: guestEmail.trim().toLowerCase() });
      }
      setBody('');
      setSuccessMsg(t('comments.posted'));
      bodyRef.current?.focus();
    } catch (err) {
      setFieldError(err?.message || t('comments.errors.submitFailed'));
    }
  }

  const submitting = createComment.isPending;
  const canSubmit = body.trim().length > 0 && !submitting;

  return (
    <section aria-labelledby={`${formId}-heading`} className="scroll-mt-24">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2
          id={`${formId}-heading`}
          className="text-lg font-extrabold tracking-tight text-slate-900"
        >
          {t('comments.title')}
        </h2>
        {!isLoading && (
          <p className="text-xs font-semibold tabular-nums text-slate-400">
            {t('comments.count', { count: total })}
          </p>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_14px_rgba(15,23,42,0.04)] sm:p-5"
        noValidate
      >
        {isLoggedIn ? (
          <p className="mb-3 text-xs font-medium text-slate-500">
            {t('comments.commentingAs', { name: memberName })}
          </p>
        ) : (
          <div className="mb-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${formId}-name`}
                className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-400"
              >
                {t('comments.nameLabel')}
              </label>
              <input
                id={`${formId}-name`}
                type="text"
                name="guestName"
                autoComplete="name"
                maxLength={100}
                value={guestName}
                onChange={(e) => {
                  setGuestName(e.target.value);
                  if (fieldError) setFieldError(null);
                }}
                disabled={submitting}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-brand-400 focus:bg-white focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60"
                placeholder={t('comments.namePlaceholder')}
              />
            </div>
            <div>
              <label
                htmlFor={`${formId}-email`}
                className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-400"
              >
                {t('comments.emailLabel')}
              </label>
              <input
                id={`${formId}-email`}
                type="email"
                name="guestEmail"
                autoComplete="email"
                maxLength={255}
                value={guestEmail}
                onChange={(e) => {
                  setGuestEmail(e.target.value);
                  if (fieldError) setFieldError(null);
                }}
                disabled={submitting}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-brand-400 focus:bg-white focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60"
                placeholder={t('comments.emailPlaceholder')}
                dir="ltr"
              />
            </div>
          </div>
        )}

        <label htmlFor={`${formId}-body`} className="sr-only">
          {t('comments.placeholder')}
        </label>
        <textarea
          ref={bodyRef}
          id={`${formId}-body`}
          name="body"
          rows={3}
          maxLength={MAX_BODY}
          value={body}
          onChange={(e) => {
            setBody(e.target.value);
            if (fieldError) setFieldError(null);
          }}
          disabled={submitting}
          aria-invalid={Boolean(fieldError)}
          aria-describedby={
            fieldError ? `${formId}-error` : successMsg ? `${formId}-success` : undefined
          }
          className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-3 text-sm leading-relaxed text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-brand-400 focus:bg-white focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60"
          placeholder={t('comments.placeholder')}
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] font-medium tabular-nums text-slate-400">
            {body.length}/{MAX_BODY}
          </p>
          <button
            type="submit"
            disabled={!canSubmit}
            aria-busy={submitting}
            className="inline-flex min-h-[2.75rem] items-center justify-center gap-2 rounded-2xl bg-brand-500 px-5 py-2.5 text-sm font-extrabold text-white shadow-md transition hover:bg-brand-600 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon name="send" className="h-4 w-4 shrink-0 opacity-95" />
            {submitting ? t('comments.posting') : t('comments.post')}
          </button>
        </div>

        <div className="mt-2 min-h-[1.25rem]" aria-live="polite">
          {fieldError && (
            <p id={`${formId}-error`} className="text-xs font-medium text-red-600" role="alert">
              {fieldError}
            </p>
          )}
          {!fieldError && successMsg && (
            <p id={`${formId}-success`} className="text-xs font-medium text-emerald-700">
              {successMsg}
            </p>
          )}
        </div>

        {!isLoggedIn && (
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{t('comments.guestHint')}</p>
        )}
      </form>

      <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/40 px-4 sm:px-5">
        {deleteError && (
          <p className="pt-3 text-xs font-medium text-red-600" role="alert">
            {deleteError}
          </p>
        )}
        {isLoading ? (
          <div className="space-y-4 py-6" aria-busy="true" aria-live="polite">
            <p className="text-sm text-slate-500">{t('comments.loading')}</p>
            {[0, 1].map((i) => (
              <div key={i} className="flex animate-pulse gap-3 py-2">
                <div className="h-10 w-10 rounded-full bg-slate-200" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-3 w-1/3 rounded bg-slate-200" />
                  <div className="h-3 w-full rounded bg-slate-200" />
                  <div className="h-3 w-2/3 rounded bg-slate-200" />
                </div>
              </div>
            ))}
          </div>
        ) : isError ? (
          <div className="py-8 text-center">
            <p className="text-sm text-slate-700">{t('comments.loadFailed')}</p>
            <p className="mt-1 text-xs text-slate-500">{String(error?.message || error)}</p>
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="mt-4 rounded-xl border-2 border-brand-500 bg-white px-4 py-2 text-sm font-extrabold text-brand-600 transition hover:bg-brand-50 disabled:opacity-60"
            >
              {t('comments.retry')}
            </button>
          </div>
        ) : comments.length === 0 ? (
          <div className="py-10 text-center">
            <p className="font-semibold text-slate-900">{t('comments.emptyTitle')}</p>
            <p className="mt-1 text-sm text-slate-500">{t('comments.emptyHint')}</p>
          </div>
        ) : (
          <ul className="divide-y-0">
            {comments.map((comment) => (
              <li key={comment.id}>
                <CommentItem
                  comment={comment}
                  t={t}
                  canDelete={isAdmin}
                  onDelete={handleDelete}
                  deleting={deletingId === comment.id}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
