import React from 'react';
import { createRoot } from 'react-dom/client';
import {
  getVaultState,
  listProfileSummaries,
  ensureHostPermissionForUrl,
  getActiveTab,
  inspectTab,
  requestFillPlan,
  executeFillPlan,
  startActivityTracking,
  onVaultLockBroadcast,
  type ProfileSummary,
} from '@/shared/autofill-client';
import { translate, translatef, useLanguage } from '@/localization/i18n';
import { fieldSignature } from '@/autofill/matching/field-signature';
import { clearDomainMappings, saveDomainMapping } from '@/autofill/mapping-overrides';

const ACTIVE_PROFILE_KEY = 'activeProfileId';

const prettyKey = (key: string): string =>
  key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());

const SidePanel: React.FC = () => {
  const [, langReady] = useLanguage();
  const [unlocked, setUnlocked] = React.useState<boolean | null>(null);
  const [profiles, setProfiles] = React.useState<ProfileSummary[]>([]);
  const [activeId, setActiveId] = React.useState('');
  const [fields, setFields] = React.useState<any[]>([]);
  const [plan, setPlan] = React.useState<any[]>([]);
  const [approved, setApproved] = React.useState<number[]>([]);
  const [counts, setCounts] = React.useState({ detected: 0, matched: 0, unmatched: 0 });
  const [action, setAction] = React.useState('');
  const [domain, setDomain] = React.useState('');
  const [unmatchedFields, setUnmatchedFields] = React.useState<any[]>([]);
  const [availableCanonicals, setAvailableCanonicals] = React.useState<string[]>([]);
  const [savedMappingCount, setSavedMappingCount] = React.useState(0);
  const [mappingBusy, setMappingBusy] = React.useState(false);
  const [tabId, setTabId] = React.useState<number | null>(null);
  const [status, setStatus] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  // Stay in sync with worker-side lock state (auto-lock, lock from another page).
  React.useEffect(() => {
    const stopTracking = startActivityTracking();
    const unsubscribe = onVaultLockBroadcast(() => {
      window.location.reload();
    });
    return () => {
      stopTracking();
      unsubscribe();
    };
  }, []);

  React.useEffect(() => {
    (async () => {
      const state = await getVaultState().catch(() => null);
      setUnlocked(!!state?.unlocked);
      if (state?.unlocked) {
        const list = await listProfileSummaries().catch(() => [] as ProfileSummary[]);
        setProfiles(list);
        const stored = await chrome.storage.local.get([ACTIVE_PROFILE_KEY]);
        const savedId = stored[ACTIVE_PROFILE_KEY] as string | undefined;
        setActiveId(list.find((p) => p.id === savedId)?.id || list[0]?.id || '');
      }
    })();
  }, []);

  const handleInspect = async () => {
    setError('');
    setStatus('');
    setBusy(true);
    try {
      const tab = await getActiveTab();
      if (!tab.id) throw new Error('No active tab found');
      await ensureHostPermissionForUrl(tab.url);
      setTabId(tab.id);
      const nextDomain = (() => {
        try {
          return tab.url ? new URL(tab.url).hostname : '';
        } catch {
          return '';
        }
      })();
      setDomain(nextDomain);
      const detected = await inspectTab(tab.id);
      setFields(detected);
      if (!detected.length) {
        setPlan([]);
        setCounts({ detected: 0, matched: 0, unmatched: 0 });
        setStatus(translate('side.noFields'));
        return;
      }
      const result = await requestFillPlan(nextDomain, detected, activeId || undefined);
      setPlan(result.fillPlan);
      setAction(result.action);
      setApproved([]);
      setCounts({ detected: result.detectedCount, matched: result.matchedCount, unmatched: result.unmatchedCount });
      setUnmatchedFields(result.unmatchedFields);
      setAvailableCanonicals(result.availableCanonicals);
      setSavedMappingCount(result.savedMappingCount);
      setStatus(translatef('side.detected', String(detected.length)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const rePlan = async (overrides?: Record<string, string>) => {
    if (!domain || !fields.length) return;
    setMappingBusy(true);
    setError('');
    try {
      const result = await requestFillPlan(domain, fields, activeId || undefined, overrides);
      setPlan(result.fillPlan);
      setApproved([]);
      setCounts({ detected: result.detectedCount, matched: result.matchedCount, unmatched: result.unmatchedCount });
      setUnmatchedFields(result.unmatchedFields);
      setAvailableCanonicals(result.availableCanonicals);
      setSavedMappingCount(result.savedMappingCount);
      setAction(result.action);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setMappingBusy(false);
    }
  };

  const mapField = async (field: any, canonical: string) => {
    if (!canonical) return;
    try {
      await saveDomainMapping(domain, fieldSignature(field), canonical);
      await rePlan({ [fieldSignature(field)]: canonical });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const forgetMappings = async () => {
    try {
      await clearDomainMappings(domain);
      await rePlan({});
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleFill = async () => {
    if (tabId === null || plan.length === 0) return;
    setError('');
    setBusy(true);
    try {
      const entries = plan.map((entry: any, index: number) =>
        entry.status === 'Needs review' && approved.includes(index) ? { ...entry, status: 'Confirmed' } : entry,
      );
      const outcome = await executeFillPlan(tabId, entries, activeId || undefined, action);
      const stillReview = entries.filter((entry: any) => entry.status === 'Needs review').length;
      setStatus(
        translatef('side.filledSummary', String(outcome.filled), String(outcome.total)) +
          (outcome.failed ? translatef('side.failedLeft', String(outcome.failed)) : '') +
          (stillReview ? translatef('side.reviewLeft', String(stillReview)) : ''),
      );
      if (stillReview === 0) {
        setPlan([]);
      } else {
        setPlan(entries.filter((entry: any) => entry.status === 'Needs review'));
        setApproved([]);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sidepanel">
      <div>
        <h1 className="sidepanel__title">AbedonFill</h1>
        <p className="sidepanel__subtitle">{translate('side.subtitle')}</p>
      </div>

      {(unlocked === null || !langReady) && <p className="sidepanel__status">{translate('common.loading')}</p>}

      {unlocked === false && (
        <p className="sidepanel__status">
          {translate('side.lockedText')}
        </p>
      )}

      {unlocked && langReady && (
        <>
          {profiles.length > 0 ? (
            <>
              <label className="sidepanel__label" htmlFor="sidepanel-profile">{translate('side.profile')}</label>
              <select
                id="sidepanel-profile"
                className="sidepanel__select"
                value={activeId}
                onChange={async (e) => {
                  setActiveId(e.target.value);
                  await chrome.storage.local.set({ [ACTIVE_PROFILE_KEY]: e.target.value });
                }}
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}{p.fullName && p.fullName !== p.label ? ` — ${p.fullName}` : ''}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <p className="sidepanel__status">{translate('side.noProfiles')}</p>
          )}

          <button type="button" className="sidepanel__btn sidepanel__btn--secondary" onClick={handleInspect} disabled={busy || profiles.length === 0}>
            {translate('side.inspect')}
          </button>

          {fields.length > 0 && (
            <>
              <p className="sidepanel__status">
                {translatef('side.detectedSummary', String(counts.detected), String(counts.matched), String(counts.unmatched))}
              </p>
              <ul className="sidepanel__fields">
                {fields.slice(0, 30).map((f: any, i: number) => (
                  <li className="sidepanel__field" key={f.id || i}>
                    <span>{f.label || f.placeholder || f.name || translate('side.unlabeled')}</span>
                    <span className="sidepanel__field-type">{f.type}</span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {plan.length > 0 && (
            <div className="sidepanel__review">
              <p className="sidepanel__label">{translate('side.matchedTitle')}</p>
              <ul className="sidepanel__fields">
                {plan.map((entry: any, i: number) => (
                  <li className="sidepanel__field sidepanel__field--plan" key={`${entry.canonical}-${i}`}>
                    <span>
                      <strong>{entry.descriptor?.label || entry.label || entry.canonical}</strong>
                      <span className="sidepanel__field-type"> → {entry.label}</span>
                      {entry.status === 'Needs review' && (
                        <label className="sidepanel__approve">
                          <input
                            type="checkbox"
                            checked={approved.includes(i)}
                            onChange={(e) =>
                              setApproved((previous) =>
                                e.target.checked ? [...previous, i] : previous.filter((x) => x !== i),
                              )
                            }
                          />
                          {translate('side.approve')}
                        </label>
                      )}
                    </span>
                    <span
                      className={`sidepanel__tag sidepanel__tag--${
                        entry.status === 'Confirmed' ? 'ok' : entry.status === 'Needs review' ? 'review' : 'skip'
                      }`}
                    >
                      {entry.status}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {unmatchedFields.length > 0 && (
            <div className="sidepanel__review">
              <p className="sidepanel__label">{translate('side.unmappedTitle')}</p>
              {unmatchedFields.slice(0, 15).map((field: any, index: number) => (
                <div className="sidepanel__field sidepanel__field--map" key={field.id || index}>
                  <span className="sidepanel__map-label">
                    {field.label || field.placeholder || field.name || translate('side.unlabeled')}
                  </span>
                  <select
                    className="sidepanel__select sidepanel__select--compact"
                    defaultValue=""
                    disabled={mappingBusy}
                    aria-label={translatef('side.mapAria', field.label || field.type)}
                    onChange={(e) => void mapField(field, e.target.value)}
                  >
                    <option value="">{translate('side.mapChoose')}</option>
                    {availableCanonicals.map((key) => (
                      <option key={key} value={key}>{prettyKey(key)}</option>
                    ))}
                  </select>
                </div>
              ))}
              {savedMappingCount > 0 && (
                <button
                  type="button"
                  className="sidepanel__btn sidepanel__btn--secondary"
                  onClick={() => void forgetMappings()}
                  disabled={mappingBusy}
                >
                  {translatef('side.forgetMappings', String(savedMappingCount))}
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            className="sidepanel__btn sidepanel__btn--primary"
            onClick={handleFill}
            disabled={busy || tabId === null || plan.length === 0 || profiles.length === 0}
          >
            {translate('side.fill')}
          </button>
        </>
      )}

      {status && <p className="sidepanel__status" role="status" aria-live="polite">{status}</p>}
      {error && <p className="sidepanel__status sidepanel__status--error">{error}</p>}
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SidePanel />
  </React.StrictMode>,
);
