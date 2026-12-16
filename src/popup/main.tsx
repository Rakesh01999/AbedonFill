import React from 'react';
import { createRoot } from 'react-dom/client';
import {
  getVaultState,
  unlockVault,
  lockVault,
  listProfileSummaries,
  ensureHostPermissionForUrl,
  getActiveTab,
  inspectTab,
  executeAutofill,
  type ProfileSummary,
} from '@/shared/autofill-client';

const ACTIVE_PROFILE_KEY = 'activeProfileId';

export const Popup: React.FC = () => {
  const [initialized, setInitialized] = React.useState<boolean | null>(null);
  const [unlocked, setUnlocked] = React.useState(false);
  const [passphrase, setPassphrase] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const [profiles, setProfiles] = React.useState<ProfileSummary[]>([]);
  const [query, setQuery] = React.useState('');
  const [activeId, setActiveId] = React.useState('');
  const [status, setStatus] = React.useState('');

  const refreshProfiles = React.useCallback(async () => {
    const list = await listProfileSummaries();
    setProfiles(list);
    const stored = await chrome.storage.local.get([ACTIVE_PROFILE_KEY]);
    const savedId = stored[ACTIVE_PROFILE_KEY] as string | undefined;
    const initial = list.find((p) => p.id === savedId)?.id || list[0]?.id || '';
    setActiveId(initial);
  }, []);

  React.useEffect(() => {
    getVaultState()
      .then(async (s) => {
        setInitialized(s.initialized);
        setUnlocked(s.unlocked);
        if (s.unlocked) await refreshProfiles();
      })
      .catch(() => setInitialized(true))
      .finally(() => setBusy(false));
  }, [refreshProfiles]);

  const handleUnlock = async () => {
    setError('');
    setBusy(true);
    try {
      await unlockVault(passphrase);
      setUnlocked(true);
      setInitialized(true);
      setPassphrase('');
      await refreshProfiles();
    } catch (e) {
      setError((e as Error).message || 'Wrong passphrase. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleLock = async () => {
    await lockVault();
    setUnlocked(false);
    setProfiles([]);
    setStatus('');
  };

  const handleProfileChange = async (id: string) => {
    setActiveId(id);
    await chrome.storage.local.set({ [ACTIVE_PROFILE_KEY]: id });
  };

  const handleAutofill = async () => {
    setError('');
    setStatus('Inspecting page…');
    setBusy(true);
    try {
      const tab = await getActiveTab();
      if (!tab.id) throw new Error('No active tab found');
      await ensureHostPermissionForUrl(tab.url);
      const fields = await inspectTab(tab.id);
      if (!fields.length) {
        setStatus('No form fields detected on this page.');
        return;
      }
      const domain = (() => {
        try { return tab.url ? new URL(tab.url).hostname : ''; } catch { return ''; }
      })();
      setStatus(`Detected ${fields.length} fields — filling…`);
      const outcome = await executeAutofill(tab.id, domain, fields, activeId || undefined);
      setStatus(
        `Filled ${outcome.filled} of ${outcome.total} fields` +
          (outcome.needsReview ? ` (${outcome.needsReview} need review in the fill plan)` : ''),
      );
    } catch (e) {
      setError((e as Error).message);
      setStatus('');
    } finally {
      setBusy(false);
    }
  };

  const openSidePanel = async () => {
    const tab = await getActiveTab();
    if (tab.id && chrome.sidePanel?.open) {
      await chrome.sidePanel.open({ tabId: tab.id });
      window.close();
    }
  };

  const filtered = profiles.filter((p) => {
    const q = query.trim().toLowerCase();
    return !q || p.label.toLowerCase().includes(q) || p.fullName.toLowerCase().includes(q) || p.mobile.includes(q);
  });

  if (initialized === null) {
    return (
      <div className="popup">
        <div className="popup__container">
          <p className="popup__status-text">Loading…</p>
        </div>
      </div>
    );
  }

  if (!unlocked) {
    return (
      <div className="popup">
        <div className="popup__container">
          <div className="popup__header">
            <svg className="popup__logo" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            <h1 className="popup__title">AbedonFill</h1>
          </div>
          <p className="popup__status-text">
            {initialized ? 'Vault locked — enter your master passphrase.' : 'Set a master passphrase to create your encrypted vault.'}
          </p>
          <div className="popup__input-group">
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="Master passphrase"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && passphrase && handleUnlock()}
              className="popup__input"
              autoFocus
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="popup__eye-toggle"
              aria-label={showPassword ? 'Hide passphrase' : 'Show passphrase'}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
              </svg>
            </button>
          </div>
          {error && <p className="popup__error">{error}</p>}
          <button
            type="button"
            onClick={handleUnlock}
            disabled={busy || !passphrase}
            className="popup__btn popup__btn--primary"
          >
            {initialized ? 'Unlock' : 'Create vault & unlock'}
          </button>
          <p className="popup__hint" style={{ marginTop: '0.75rem' }}>
            Your data never leaves this device. There is no password recovery if you lose the passphrase (see Options → Recovery).
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="popup">
      <div className="popup__container">
        <div className="popup__header">
          <svg className="popup__logo" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          <h1 className="popup__title">AbedonFill</h1>
        </div>

        <section className="popup__section" aria-labelledby="profile-heading">
          <h2 id="profile-heading" className="popup__section-title">Profile</h2>
          {profiles.length === 0 ? (
            <p className="popup__hint">No profiles saved yet. Create one in Manage Profiles.</p>
          ) : (
            <>
              <input
                type="search"
                className="popup__search-input"
                placeholder="Quick filter (name or mobile)…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Filter profiles"
              />
              <label className="popup__label" htmlFor="profile-select">Active profile</label>
              <select
                id="profile-select"
                className="popup__select"
                value={activeId}
                onChange={(e) => handleProfileChange(e.target.value)}
              >
                {filtered.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}{p.fullName && p.fullName !== p.label ? ` — ${p.fullName}` : ''}
                  </option>
                ))}
              </select>
            </>
          )}
        </section>

        <section className="popup__section" aria-labelledby="action-heading">
          <h2 id="action-heading" className="popup__section-title">Actions</h2>
          <button
            type="button"
            onClick={handleAutofill}
            disabled={busy || profiles.length === 0}
            className="popup__btn popup__btn--primary"
          >
            Autofill this page
          </button>
          {status && <p className="popup__status-text" role="status" aria-live="polite">{status}</p>}
          {error && <p className="popup__error">{error}</p>}
        </section>

        <nav className="popup__nav" aria-label="Manage">
          <button type="button" className="popup__btn popup__btn--secondary" onClick={() => chrome.runtime.openOptionsPage()}>
            Manage Profiles
          </button>
          <button type="button" className="popup__btn popup__btn--secondary" onClick={openSidePanel}>
            Open Side Panel
          </button>
        </nav>

        <button type="button" className="popup__lock-btn" onClick={handleLock}>
          Lock vault
        </button>
      </div>
    </div>
  );
};

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(
    <React.StrictMode>
      <Popup />
    </React.StrictMode>,
  );
}
