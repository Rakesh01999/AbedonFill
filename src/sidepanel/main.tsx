import React from 'react';
import { createRoot } from 'react-dom/client';
import {
  getVaultState,
  listProfileSummaries,
  ensureHostPermissionForUrl,
  getActiveTab,
  inspectTab,
  executeAutofill,
  startActivityTracking,
  onVaultLockBroadcast,
  type ProfileSummary,
} from '@/shared/autofill-client';

const ACTIVE_PROFILE_KEY = 'activeProfileId';

const SidePanel: React.FC = () => {
  const [unlocked, setUnlocked] = React.useState<boolean | null>(null);
  const [profiles, setProfiles] = React.useState<ProfileSummary[]>([]);
  const [activeId, setActiveId] = React.useState('');
  const [fields, setFields] = React.useState<any[]>([]);
  const [tabId, setTabId] = React.useState<number | null>(null);
  const [domain, setDomain] = React.useState('');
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
      setDomain((() => { try { return tab.url ? new URL(tab.url).hostname : ''; } catch { return ''; } })());
      const detected = await inspectTab(tab.id);
      setFields(detected);
      setStatus(detected.length ? `Detected ${detected.length} fields.` : 'No form fields detected on this page.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleFill = async () => {
    if (tabId === null) return;
    setError('');
    setBusy(true);
    try {
      const outcome = await executeAutofill(tabId, domain, fields, activeId || undefined);
      setStatus(
        `Filled ${outcome.filled} of ${outcome.total} fields` +
          (outcome.needsReview ? ` (${outcome.needsReview} need review in the fill plan)` : ''),
      );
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
        <p className="sidepanel__subtitle">Job application autofill</p>
      </div>

      {unlocked === null && <p className="sidepanel__status">Loading…</p>}

      {unlocked === false && (
        <p className="sidepanel__status">
          Vault is locked. Unlock it from the AbedonFill popup first, then reopen this panel.
        </p>
      )}

      {unlocked && (
        <>
          {profiles.length > 0 ? (
            <>
              <label className="sidepanel__label" htmlFor="sidepanel-profile">Profile</label>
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
            <p className="sidepanel__status">No profiles saved yet — create one from Manage Profiles in the popup.</p>
          )}

          <button type="button" className="sidepanel__btn sidepanel__btn--secondary" onClick={handleInspect} disabled={busy}>
            Inspect page
          </button>

          {fields.length > 0 && (
            <ul className="sidepanel__fields">
              {fields.slice(0, 30).map((f: any, i: number) => (
                <li className="sidepanel__field" key={f.id || i}>
                  <span>{f.label || f.name || f.placeholder || f.type}</span>
                  <span className="sidepanel__field-type">{f.type}</span>
                </li>
              ))}
            </ul>
          )}

          <button
            type="button"
            className="sidepanel__btn sidepanel__btn--primary"
            onClick={handleFill}
            disabled={busy || tabId === null || fields.length === 0 || profiles.length === 0}
          >
            Fill confirmed fields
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
