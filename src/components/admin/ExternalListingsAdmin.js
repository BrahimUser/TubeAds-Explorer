import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CATEGORIES } from '../../services/categories';
import {
  useExternalAdminConfig,
  useAdminExternalListings,
  useExternalSyncLog,
  useAiDraftJobs,
} from '../../queries/useExternalListings';
import {
  useUpdateExternalGlobal,
  useUpdateExternalCategory,
  useBulkCreateExternalListings,
  useApproveExternalListing,
  useRejectExternalListing,
  useRunExternalDiscover,
  useEnqueueAiDraft,
  useUpdateExternalListing,
  useRefreshExternalListingMetadata,
} from '../../mutations/useExternalAdmin';
import { mapExternalApiError } from '../../services/externalListings';
import { displayExternalTitle } from '../../services/externalListingsDisplay';
import AdminToast from '../AdminToast';

const TABS = ['settings', 'categories', 'queue', 'add', 'aiDrafts', 'log'];

const DISPLAY_MODES = [
  { value: null, labelKey: 'externalAdmin.displayInherit' },
  { value: 'OWN_ONLY', labelKey: 'externalAdmin.displayOwn' },
  { value: 'EXTERNAL_ONLY', labelKey: 'externalAdmin.displayExternal' },
  { value: 'BOTH', labelKey: 'externalAdmin.displayBoth' },
];

export default function ExternalListingsAdmin() {
  const { t } = useTranslation();
  const [tab, setTab] = useState('settings');
  const [toast, setToast] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(CATEGORIES[0]?.id || 'vehicles');
  const [bulkUrls, setBulkUrls] = useState('');
  const [autoApprove, setAutoApprove] = useState(false);
  const [bulkPriceMad, setBulkPriceMad] = useState('');
  const [queuePrices, setQueuePrices] = useState({});

  const { data: adminConfig, isLoading: configLoading } = useExternalAdminConfig();
  const { data: queueData } = useAdminExternalListings(
    { status: 'PENDING_REVIEW', limit: 50 },
    { enabled: tab === 'queue' },
  );
  const { data: activeExternal } = useAdminExternalListings(
    { status: 'ACTIVE', limit: 40 },
    { enabled: tab === 'aiDrafts' },
  );
  const { data: aiJobsData } = useAiDraftJobs({ limit: 40 }, { enabled: tab === 'aiDrafts' });
  const { data: syncLog } = useExternalSyncLog({ enabled: tab === 'log' });

  const updateGlobal = useUpdateExternalGlobal();
  const updateCategory = useUpdateExternalCategory();
  const bulkCreate = useBulkCreateExternalListings();
  const approve = useApproveExternalListing();
  const reject = useRejectExternalListing();
  const discover = useRunExternalDiscover();
  const enqueueAi = useEnqueueAiDraft();
  const updateListing = useUpdateExternalListing();
  const refreshMeta = useRefreshExternalListingMetadata();

  const global = adminConfig?.global;

  const categoryRow = useMemo(
    () => adminConfig?.categories?.find((c) => c.categoryId === selectedCategory),
    [adminConfig?.categories, selectedCategory],
  );

  async function handleGlobalToggle(field, value) {
    try {
      await updateGlobal.mutateAsync({ [field]: value });
      setToast({ tone: 'success', message: t('externalAdmin.saved') });
    } catch (e) {
      setToast({ tone: 'error', message: mapExternalApiError(e) });
    }
  }

  async function handleCategoryPatch(body) {
    try {
      await updateCategory.mutateAsync({ categoryId: selectedCategory, body });
      setToast({ tone: 'success', message: t('externalAdmin.saved') });
    } catch (e) {
      setToast({ tone: 'error', message: mapExternalApiError(e) });
    }
  }

  async function handleBulkAdd() {
    try {
      const mad = Number(String(bulkPriceMad).replace(/[^\d.]/g, ''));
      const priceCents = Number.isFinite(mad) && mad > 0 ? Math.round(mad * 100) : null;
      const result = await bulkCreate.mutateAsync({
        categoryId: selectedCategory,
        urls: bulkUrls,
        autoApprove,
        priceCents,
      });
      setBulkUrls('');
      setBulkPriceMad('');
      setToast({
        tone: 'success',
        message: t('externalAdmin.bulkResult', {
          added: result.added?.length ?? 0,
          dup: result.duplicates?.length ?? 0,
        }),
      });
    } catch (e) {
      setToast({ tone: 'error', message: mapExternalApiError(e) });
    }
  }

  async function handleDiscover() {
    try {
      await discover.mutateAsync({
        categoryId: selectedCategory,
        body: { sourceId: 'facebook_marketplace' },
      });
      setToast({ tone: 'success', message: t('externalAdmin.discoverDone') });
      setTab('queue');
    } catch (e) {
      setToast({ tone: 'error', message: mapExternalApiError(e) });
    }
  }

  return (
    <div className="mt-10 border-t border-slate-200 pt-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">{t('externalAdmin.title')}</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">{t('externalAdmin.subtitle')}</p>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {TABS.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-xl px-3.5 py-2 text-sm font-bold transition ${
              tab === id
                ? 'bg-violet-600 text-white shadow'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t(`externalAdmin.tabs.${id}`)}
          </button>
        ))}
      </div>

      {configLoading && tab === 'settings' ? (
        <p className="mt-6 text-sm text-slate-600">{t('common.loading')}</p>
      ) : null}

      {tab === 'settings' && global ? (
        <div className="mt-6 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <label className="flex items-center gap-3 text-sm font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={!!global.externalEnabledGlobally}
              onChange={(e) => handleGlobalToggle('externalEnabledGlobally', e.target.checked)}
            />
            {t('externalAdmin.globalEnabled')}
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="font-semibold text-slate-700">{t('externalAdmin.defaultMax')}</span>
              <input
                type="number"
                min={1}
                max={50}
                defaultValue={global.defaultMaxListings}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
                onBlur={(e) =>
                  handleGlobalToggle('defaultMaxListings', Number(e.target.value) || 5)
                }
              />
            </label>
            <label className="block text-sm">
              <span className="font-semibold text-slate-700">{t('externalAdmin.defaultDisplay')}</span>
              <select
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
                value={global.defaultDisplayMode}
                onChange={(e) => handleGlobalToggle('defaultDisplayMode', e.target.value)}
              >
                <option value="BOTH">{t('externalAdmin.displayBoth')}</option>
                <option value="OWN_ONLY">{t('externalAdmin.displayOwn')}</option>
                <option value="EXTERNAL_ONLY">{t('externalAdmin.displayExternal')}</option>
              </select>
            </label>
          </div>
          <label className="flex items-center gap-3 text-sm font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={!!global.ogMetadataFetchEnabled}
              onChange={(e) => handleGlobalToggle('ogMetadataFetchEnabled', e.target.checked)}
            />
            {t('externalAdmin.ogFetch')}
          </label>
          <p className="text-xs text-slate-500">{t('externalAdmin.complianceHint')}</p>
        </div>
      ) : null}

      {tab === 'categories' && categoryRow ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
          <div className="flex flex-col gap-1">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCategory(c.id)}
                className={`rounded-lg px-3 py-2 text-left text-sm font-bold ${
                  selectedCategory === c.id ? 'bg-violet-100 text-violet-900' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="font-extrabold text-slate-900">{categoryRow.label}</h3>
            <label className="flex items-center gap-3 text-sm font-semibold">
              <input
                type="checkbox"
                checked={!!categoryRow.enabled}
                onChange={(e) => handleCategoryPatch({ enabled: e.target.checked })}
              />
              {t('externalAdmin.categoryEnabled')}
            </label>
            <label className="block text-sm">
              <span className="font-semibold">{t('externalAdmin.maxListings')}</span>
              <input
                type="number"
                min={1}
                max={50}
                defaultValue={categoryRow.maxListings}
                key={`max-${selectedCategory}-${categoryRow.maxListings}`}
                className="mt-1 w-full max-w-xs rounded-lg border border-slate-200 px-3 py-2"
                onBlur={(e) =>
                  handleCategoryPatch({ maxListings: Number(e.target.value) || 5 })
                }
              />
            </label>
            <label className="block text-sm">
              <span className="font-semibold">{t('externalAdmin.displayMode')}</span>
              <select
                className="mt-1 w-full max-w-md rounded-lg border border-slate-200 px-3 py-2"
                value={categoryRow.displayMode ?? ''}
                onChange={(e) => {
                  const v = e.target.value || null;
                  handleCategoryPatch({ displayMode: v });
                }}
              >
                {DISPLAY_MODES.map((m) => (
                  <option key={String(m.value)} value={m.value ?? ''}>
                    {t(m.labelKey)}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                disabled={discover.isPending}
                className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-extrabold text-white hover:bg-violet-700 disabled:opacity-50"
                onClick={handleDiscover}
              >
                {discover.isPending ? t('externalAdmin.discovering') : t('externalAdmin.runDiscover')}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'queue' ? (
        <div className="mt-6 space-y-4">
          {(queueData?.items || []).length === 0 ? (
            <p className="rounded-2xl border border-slate-200 bg-white px-5 py-10 text-center text-sm text-slate-600">
              {t('externalAdmin.queueEmpty')}
            </p>
          ) : (
            queueData.items.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold uppercase text-violet-600">{item.sourceName}</p>
                  <p className="font-extrabold text-slate-900">{displayExternalTitle(item)}</p>
                  <a
                    href={item.originalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-block text-xs font-semibold text-brand-600 hover:underline"
                  >
                    {t('externalListing.viewOriginal', { defaultValue: 'View original listing' })}
                  </a>
                  <p className="mt-1 text-xs text-slate-500">
                    {t('externalAdmin.priceHint')}
                    {item.priceCents != null
                      ? ` · ${Math.round(item.priceCents / 100).toLocaleString('fr-FR')} MAD`
                      : ` · ${t('externalAdmin.priceMissing')}`}
                  </p>
                  <div className="mt-2 flex flex-wrap items-end gap-2">
                    <label className="text-xs font-semibold text-slate-600">
                      {t('externalAdmin.priceMad')}
                      <input
                        type="number"
                        min={0}
                        step={1}
                        className="mt-1 w-36 rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
                        value={
                          queuePrices[item.id] ??
                          (item.priceCents != null ? String(Math.round(item.priceCents / 100)) : '')
                        }
                        onChange={(e) =>
                          setQueuePrices((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="e.g. 45000"
                      />
                    </label>
                    <button
                      type="button"
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      disabled={updateListing.isPending}
                      onClick={async () => {
                        try {
                          const raw =
                            queuePrices[item.id] ??
                            (item.priceCents != null ? String(Math.round(item.priceCents / 100)) : '');
                          const mad = Number(String(raw).replace(/[^\d.]/g, ''));
                          if (!Number.isFinite(mad) || mad <= 0) {
                            setToast({ tone: 'error', message: t('externalAdmin.priceRequired') });
                            return;
                          }
                          await updateListing.mutateAsync({
                            id: item.id,
                            body: { priceCents: Math.round(mad * 100) },
                          });
                          setToast({ tone: 'success', message: t('externalAdmin.priceSaved') });
                        } catch (e) {
                          setToast({ tone: 'error', message: mapExternalApiError(e) });
                        }
                      }}
                    >
                      {t('externalAdmin.savePrice')}
                    </button>
                    <button
                      type="button"
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      disabled={refreshMeta.isPending}
                      onClick={async () => {
                        try {
                          await refreshMeta.mutateAsync(item.id);
                          setToast({ tone: 'success', message: t('externalAdmin.metaRefreshed') });
                        } catch (e) {
                          setToast({ tone: 'error', message: mapExternalApiError(e) });
                        }
                      }}
                    >
                      {t('externalAdmin.refreshMeta')}
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="rounded-lg bg-violet-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"
                    disabled={enqueueAi.isPending}
                    onClick={async () => {
                      try {
                        await enqueueAi.mutateAsync(item.id);
                        setToast({ tone: 'success', message: t('externalAdmin.aiDraftQueued') });
                      } catch (e) {
                        setToast({ tone: 'error', message: mapExternalApiError(e) });
                      }
                    }}
                  >
                    {t('externalAdmin.aiDraft')}
                  </button>
                  <button
                    type="button"
                    className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-bold text-white"
                    disabled={approve.isPending}
                    onClick={async () => {
                      try {
                        await approve.mutateAsync(item.id);
                        setToast({ tone: 'success', message: t('externalAdmin.approved') });
                      } catch (e) {
                        setToast({ tone: 'error', message: mapExternalApiError(e) });
                      }
                    }}
                  >
                    {t('adminModeration.approve')}
                  </button>
                  <button
                    type="button"
                    className="rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-700"
                    disabled={reject.isPending}
                    onClick={async () => {
                      try {
                        await reject.mutateAsync(item.id);
                        setToast({ tone: 'success', message: t('externalAdmin.rejected') });
                      } catch (e) {
                        setToast({ tone: 'error', message: mapExternalApiError(e) });
                      }
                    }}
                  >
                    {t('adminModeration.reject')}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : null}

      {tab === 'add' ? (
        <div className="mt-6 max-w-2xl space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <label className="block text-sm font-semibold text-slate-700">
            {t('externalAdmin.category')}
            <select
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            {t('externalAdmin.pasteUrls')}
            <textarea
              rows={8}
              value={bulkUrls}
              onChange={(e) => setBulkUrls(e.target.value)}
              placeholder="https://www.facebook.com/marketplace/item/..."
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
            />
          </label>
          <label className="block text-sm font-semibold text-slate-700">
            {t('externalAdmin.priceMad')}
            <input
              type="number"
              min={0}
              step={1}
              value={bulkPriceMad}
              onChange={(e) => setBulkPriceMad(e.target.value)}
              placeholder="45000"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
            />
            <span className="mt-1 block text-xs font-normal text-slate-500">
              {t('externalAdmin.priceHint')}
            </span>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={autoApprove}
              onChange={(e) => setAutoApprove(e.target.checked)}
            />
            {t('externalAdmin.autoApprove')}
          </label>
          <button
            type="button"
            disabled={bulkCreate.isPending || !bulkUrls.trim()}
            className="rounded-xl bg-brand-500 px-4 py-2 text-sm font-extrabold text-white hover:bg-brand-600 disabled:opacity-50"
            onClick={handleBulkAdd}
          >
            {bulkCreate.isPending ? t('common.saving') : t('externalAdmin.addUrls')}
          </button>
        </div>
      ) : null}

      {tab === 'aiDrafts' ? (
        <div className="mt-6 space-y-8">
          <p className="text-sm text-slate-600">{t('externalAdmin.aiDraftHint')}</p>
          <div className="space-y-3">
            <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-500">
              {t('externalAdmin.aiActiveSource')}
            </h3>
            {(activeExternal?.items || []).length === 0 ? (
              <p className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-center text-sm text-slate-600">
                {t('externalAdmin.aiNoActive')}
              </p>
            ) : (
              activeExternal.items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900">{displayExternalTitle(item)}</p>
                    <p className="text-xs text-slate-500">{item.categoryId}</p>
                  </div>
                  <button
                    type="button"
                    className="rounded-lg bg-violet-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"
                    disabled={enqueueAi.isPending}
                    onClick={async () => {
                      try {
                        await enqueueAi.mutateAsync(item.id);
                        setToast({ tone: 'success', message: t('externalAdmin.aiDraftQueued') });
                      } catch (e) {
                        setToast({ tone: 'error', message: mapExternalApiError(e) });
                      }
                    }}
                  >
                    {t('externalAdmin.aiDraft')}
                  </button>
                </div>
              ))
            )}
          </div>
          <div className="space-y-3">
            <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-500">
              {t('externalAdmin.aiJobs')}
            </h3>
            {(aiJobsData?.items || []).length === 0 ? (
              <p className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-center text-sm text-slate-600">
                {t('externalAdmin.aiJobsEmpty')}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-sm">
                {aiJobsData.items.map((job) => (
                  <li key={job.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div>
                      <p className="font-semibold text-slate-900">{job.status}</p>
                      <p className="text-xs text-slate-500">
                        {job.payload?.title || job.externalListingId}
                        {job.listingId ? ` → listing ${job.listingId.slice(0, 8)}…` : ''}
                      </p>
                      {job.error ? <p className="mt-1 text-xs text-red-600">{job.error}</p> : null}
                    </div>
                    <span className="text-xs text-slate-400">
                      {job.createdAt ? new Date(job.createdAt).toLocaleString() : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}

      {tab === 'log' ? (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">{t('externalAdmin.logWhen')}</th>
                <th className="px-4 py-3">{t('externalAdmin.logCategory')}</th>
                <th className="px-4 py-3">{t('externalAdmin.logStatus')}</th>
                <th className="px-4 py-3">{t('externalAdmin.logAdded')}</th>
                <th className="px-4 py-3">{t('externalAdmin.logError')}</th>
              </tr>
            </thead>
            <tbody>
              {(syncLog?.items || []).map((f) => (
                <tr key={f.id} className="border-b border-slate-50">
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {f.startedAt ? new Date(f.startedAt).toLocaleString() : '—'}
                  </td>
                  <td className="px-4 py-3">{f.categoryId || '—'}</td>
                  <td className="px-4 py-3 font-semibold">{f.status}</td>
                  <td className="px-4 py-3 tabular-nums">{f.addedCount ?? 0}</td>
                  <td className="max-w-xs truncate px-4 py-3 text-xs text-red-600">{f.lastError || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <AdminToast message={toast?.message} tone={toast?.tone} onDismiss={() => setToast(null)} />
    </div>
  );
}
