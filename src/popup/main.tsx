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
  requestFillPlan,
  executeFillPlan,
  startActivityTracking,
  onVaultLockBroadcast,
  type ProfileSummary,
} from '@/shared/autofill-client';

/**
 * Popup UI — Select Profile → Inspect Current Page → Review → Autofill.
 * All strings live in `T` so Bangla localization can be wired in one place
 * (the i18n catalog is not yet connected to this popup — do not claim otherwise).
 */
const T = {
  appTagline: 'Fill job applications from your saved profiles.',
  vaultLocked: 'Vault locked',
  vaultLockedHint: 'Enter your master passphrase to continue.',
  vaultCreateHint: 'Set a master passphrase to create your encrypted vault.',
  passphraseLabel: 'Master passphrase',
  passphrasePlaceholder: 'Master passphrase',
  unlock: 'Unlock',
  createVault: 'Create vault & unlock',
  lockNote: 'Your information is encrypted and stays on this device. There is no password recovery if you lose the passphrase, so keep it safe.',
  lock: 'Lock',
  step1: 'Profile',
  step2: 'Inspect page',
  step3: 'Review & fill',
  searchPlaceholder: 'Search by name or mobile…',
  activeProfile: 'Active profile',
  noProfilesTitle: 'No profiles yet',
  noProfilesText: 'Create a profile once, then fill applications in seconds.',
  createProfile: 'Create a profile',
  inspectButton: 'Inspect this page',
  inspectHint: 'AbedonFill needs access to this site to read the form. Nothing is uploaded.',
  inspecting: 'Looking at this page…',
  buildingPlan: 'Checking which fields match your profile…',
  noFields: 'No form fields found on this page. Open an application form and try again.',
  noMatches: 'No fields on this page match your profile yet.',
  fillButton: 'Fill the form',
  filling: 'Filling…',
  reviewHint: 'Fields marked “Needs review” belong to you — tick “Fill” only for ones you want to complete. Sensitive values are never shown here.',
  chipReady: 'Ready',
  chipReview: 'Needs review',
  chipSkipped: 'Skipped',
  approveLabel: 'Fill',
  manageProfiles: 'Manage profiles',
  openSidePanel: 'Open side panel',
  reinspect: 'Inspect again',
  doneSummary: (filled: number, total: number, review: number) =>
    `Filled ${filled} of ${total} fields.` +
    (review > 0 ? ` ${review} left unfilled for your review (inspect again to approve them).` : ''),
  summaryLine: (ready: number, review: number, skipped: number) =>
    `${ready} ready` + (review ? ` · ${review} need review` : '') + (skipped ? ` · ${skipped} skipped` : ''),
};

const ACTIVE_PROFILE_KEY = 'activeProfileId';

/* Inline SVG icons (Lucide-style geometry, currentColor, no icon library). */
const Icon = ({ path, className = 'icon' }: { path: React.ReactNode; className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {path}
  </svg>
);
const I = {
  lock: (<><rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>),
  eye: (<><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></>),
  eyeOff: (<><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a2.13 2.13 0 0 1 1.72-1.1" /><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" /><path d="M1 1l22 22" /></>),
  search: (<><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></>),
  scan: (<><path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" /><path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" /><circle cx="12" cy="12" r="3" /></>),
  wand: (<><path d="M9.9 3.1 11 5.5l2.4 1.1-2.4 1.1L9.9 10 8.8 7.7 6.4 6.6 8.8 5.5z" /><path d="M18.4 11.9l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7z" /><path d="M5 15.5l.5 1.1 1.1.5-1.1.5L5 18.7l-.5-1.1-1.1-.5 1.1-.5z" /><path d="M14.5 19.5 12 22" /></>),
  user: (<><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>),
  panel: (<><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M15 3v18" /></>),
  check: (<><circle cx="12" cy="12" r="10" /><path d="m8.5 12.5 2.5 2.5 4.5-5" /></>),
  alert: (<><circle cx="12" cy="12" r="10" /><path d="M12 8v4" /><path d="M12 16h.01" /></>),
  shield: (<><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1 1 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /></>),
  settings: (<><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l-.22-.38a2 2 0 0 0-.73-2.73l-.15-.1a2 2 0 0 1-1-1.72v-.51a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></>),
};

interface InspectedState {
  tabId: number;
  domain: string;
  plan: any[];
  action: string;
}

const chipClass = (status: string) =>
  status === 'Confirmed' ? 'chip chip--ready' : status === 'Needs review' ? 'chip chip--review' : 'chip chip--skipped';
const chipText = (status: string) =>
  status === 'Confirmed' ? T.chipReady : status === 'Needs review' ? T.chipReview : T.chipSkipped;
const rowClass = (status: string) =>
  `review-row ${status === 'Confirmed' ? 'review-row--ready' : status === 'Needs review' ? 'review-row--review' : 'review-row--skipped'}`;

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
  const [inspected, setInspected] = React.useState<InspectedState | null>(null);
  const [approved, setApproved] = React.useState<number[]>([]);
  const [success, setSuccess] = React.useState('');

  const refreshProfiles = React.useCallback(async () => {
    const list = await listProfileSummaries();
    setProfiles(list);
    const stored = await chrome.storage.local.get([ACTIVE_PROFILE_KEY]);
    const savedId = stored[ACTIVE_PROFILE_KEY] as string | undefined;
    setActiveId(list.find((p) => p.id === savedId)?.id || list[0]?.id || '');
  }, []);

  React.useEffect(() => {
    getVaultState()
      .then(async (s) => {
        setInitialized(s.initialized);
        setUnlocked(s.unlocked);
        if (s.unlocked) await refreshProfiles();
      })
      .catch(() => setInitialized(true));
  }, [refreshProfiles]);

  // Auto-lock activity tracking + live lock sync from the service worker.
  React.useEffect(() => {
    const stopTracking = startActivityTracking();
    const unsubscribe = onVaultLockBroadcast((isUnlocked, reason) => {
      if (!isUnlocked) {
        setUnlocked(false);
        setInspected(null);
        setApproved([]);
        setSuccess('');
        setProfiles([]);
        if (reason === 'auto') {
          setError('Your vault locked automatically after a period of inactivity. Enter your passphrase to continue.');
        }
      }
    });
    return () => {
      stopTracking();
      unsubscribe();
    };
  }, []);

  const resetInspection = () => {
    setInspected(null);
    setApproved([]);
    setSuccess('');
  };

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
      setError((e as Error).message || 'Wrong passphrase. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleLock = async () => {
    await lockVault();
    setUnlocked(false);
    setProfiles([]);
    resetInspection();
    setError('');
  };

  const handleProfileChange = async (id: string) => {
    setActiveId(id);
    resetInspection();
    await chrome.storage.local.set({ [ACTIVE_PROFILE_KEY]: id });
  };

  const handleInspect = async () => {
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      const tab = await getActiveTab();
      if (!tab.id) throw new Error('No active tab found. Open the application form tab first.');
      await ensureHostPermissionForUrl(tab.url);
      setStatusHint(T.inspecting);
      const fields = await inspectTab(tab.id);
      if (!fields.length) {
        resetInspection();
        setError(T.noFields);
        return;
      }
      setStatusHint(T.buildingPlan);
      const domain = (() => { try { return tab.url ? new URL(tab.url).hostname : ''; } catch { return ''; } })();
      const { fillPlan, action } = await requestFillPlan(domain, fields, activeId || undefined);
      setInspected({ tabId: tab.id, domain, plan: fillPlan, action });
      setApproved([]);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
      setStatusHint('');
    }
  };

  const [statusHint, setStatusHint] = React.useState('');

  const handleFill = async () => {
    if (!inspected) return;
    setError('');
    setBusy(true);
    try {
      const entries = inspected.plan.map((e: any, i: number) =>
        e.status === 'Needs review' && approved.includes(i) ? { ...e, status: 'Confirmed' } : e,
      );
      const outcome = await executeFillPlan(inspected.tabId, entries, activeId || undefined, inspected.action);
      const stillReview = entries.filter((e: any) => e.status === 'Needs review').length;
      resetInspection();
      setSuccess(T.doneSummary(outcome.filled, outcome.total, stillReview));
    } catch (e) {
      setError(friendlyError(e));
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

  const counts = React.useMemo(() => {
    const plan = inspected?.plan ?? [];
    return {
      ready: plan.filter((e: any) => e.status === 'Confirmed').length,
      review: plan.filter((e: any) => e.status === 'Needs review').length,
      skipped: plan.filter((e: any) => e.status === 'Skipped').length,
    };
  }, [inspected]);

  if (initialized === null) {
    return (
      <div className="popup">
        <div className="loading-wrap"><span className="spinner" aria-hidden="true" /><span>Loading…</span></div>
      </div>
    );
  }

  /* ---------------- Locked state ---------------- */
  if (!unlocked) {
    return (
      <div className="popup">
        <header className="popup__header">
          <span className="brand-mark" aria-hidden="true">A</span>
          <div className="popup__heading">
            <h1 className="popup__title">AbedonFill</h1>
            <p className="popup__tagline">{T.appTagline}</p>
          </div>
        </header>

        <section className="popup__section" aria-labelledby="vault-heading">
          <h2 id="vault-heading" className="section-title">
            <Icon path={I.lock} className="icon--sm" /> {T.vaultLocked}
          </h2>
          <p className="hint">{initialized ? T.vaultLockedHint : T.vaultCreateHint}</p>
          <label className="field-label" htmlFor="passphrase-input">{T.passphraseLabel}</label>
          <div className="input-wrap">
            <input
              id="passphrase-input"
              type={showPassword ? 'text' : 'password'}
              placeholder={T.passphrasePlaceholder}
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && passphrase && handleUnlock()}
              className="input"
              autoFocus
              autoComplete="current-password"
            />
            <button
              type="button"
              className="eye-btn"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide passphrase' : 'Show passphrase'}
            >
              <Icon path={showPassword ? I.eyeOff : I.eye} className="icon--sm" />
            </button>
          </div>
          {error && (
            <p className="banner banner--error" role="alert">
              <Icon path={I.alert} className="icon--sm" /><span>{error}</span>
            </p>
          )}
          <button type="button" onClick={handleUnlock} disabled={busy || !passphrase} className="btn btn--primary">
            {busy ? <span className="spinner" aria-hidden="true" /> : <Icon path={I.lock} className="icon--sm" />}
            {initialized ? T.unlock : T.createVault}
          </button>
          <p className="lock-note">
            <Icon path={I.shield} className="icon--sm" /><span>{T.lockNote}</span>
          </p>
        </section>
      </div>
    );
  }

  /* ---------------- Unlocked state: 1 Profile · 2 Inspect · 3 Review & fill ---------------- */
  return (
    <div className="popup">
      <header className="popup__header">
        <span className="brand-mark" aria-hidden="true">A</span>
        <div className="popup__heading">
          <h1 className="popup__title">AbedonFill</h1>
          <p className="popup__tagline">{T.appTagline}</p>
        </div>
        <button type="button" className="icon-btn" onClick={handleLock} aria-label="Lock vault">
          <Icon path={I.lock} className="icon--sm" /> {T.lock}
        </button>
      </header>

      {error && (
        <p className="banner banner--error" role="alert">
          <Icon path={I.alert} className="icon--sm" /><span>{error}</span>
        </p>
      )}
      {success && (
        <p className="banner banner--success" role="status" aria-live="polite">
          <Icon path={I.check} className="icon--sm" /><span>{success}</span>
        </p>
      )}

      {/* Step 1 — Profile */}
      <section className="popup__section" aria-labelledby="profile-heading">
        <h2 id="profile-heading" className={`section-title${inspected ? ' section-title--done' : ''}`}>
          <span className="step-num" aria-hidden="true">{inspected ? '✓' : '1'}</span> {T.step1}
        </h2>
        {profiles.length === 0 ? (
          <div className="empty-card">
            <span className="empty-icon"><Icon path={I.user} className="icon--lg" /></span>
            <p className="empty-card__title">{T.noProfilesTitle}</p>
            <p className="empty-card__text">{T.noProfilesText}</p>
            <button type="button" className="btn btn--secondary" onClick={() => chrome.runtime.openOptionsPage()}>
              {T.createProfile}
            </button>
          </div>
        ) : (
          <>
            <div className="search-wrap">
              <span className="search-icon"><Icon path={I.search} className="icon--sm" /></span>
              <input
                type="search"
                className="search-input"
                placeholder={T.searchPlaceholder}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search profiles"
              />
            </div>
            <label className="field-label" htmlFor="profile-select">{T.activeProfile}</label>
            <select
              id="profile-select"
              className="select"
              value={activeId}
              onChange={(e) => handleProfileChange(e.target.value)}
            >
              {filtered.map((p) => (
                <option key={p.id} value={p.id} title={p.label}>
                  {p.fullName || p.label}
                </option>
              ))}
            </select>
            {filtered.length === 0 && <p className="hint">No profiles match your search.</p>}
          </>
        )}
      </section>

      {/* Step 2 — Inspect */}
      <section className="popup__section" aria-labelledby="inspect-heading">
        <h2 id="inspect-heading" className={`section-title${inspected ? ' section-title--done' : ''}`}>
          <span className="step-num" aria-hidden="true">{inspected ? '✓' : '2'}</span> {T.step2}
        </h2>
        <button
          type="button"
          className="btn btn--secondary"
          onClick={handleInspect}
          disabled={busy || profiles.length === 0}
        >
          {busy && !inspected ? <span className="spinner" aria-hidden="true" /> : <Icon path={I.scan} />}
          {inspected ? T.reinspect : T.inspectButton}
        </button>
        {!inspected && <p className="hint">{T.inspectHint}</p>}
        {statusHint && <p className="hint" role="status" aria-live="polite">{statusHint}</p>}
      </section>

      {/* Step 3 — Review & fill */}
      {inspected && (
        <section className="popup__section" aria-labelledby="review-heading">
          <h2 id="review-heading" className="section-title">
            <span className="step-num" aria-hidden="true">3</span> {T.step3}
          </h2>
          {inspected.plan.length === 0 ? (
            <p className="hint">{T.noMatches}</p>
          ) : (
            <>
              <p className="review-summary">{T.summaryLine(counts.ready, counts.review, counts.skipped)}</p>
              <ul className="review-list">
                {inspected.plan.map((e: any, i: number) => (
                  <li key={i} className={rowClass(e.status)}>
                    <span className="review-row__label" title={e.descriptor?.label || e.label || e.canonical}>
                      {e.descriptor?.label || e.label || e.canonical}
                    </span>
                    {e.status === 'Needs review' && (
                      <label className="approve-label" htmlFor={`approve-${i}`}>
                        <input
                          id={`approve-${i}`}
                          type="checkbox"
                          checked={approved.includes(i)}
                          onChange={(ev) =>
                            setApproved((prev) =>
                              ev.target.checked ? [...prev, i] : prev.filter((x) => x !== i),
                            )
                          }
                        />
                        {T.approveLabel}
                      </label>
                    )}
                    <span className={chipClass(e.status)}>{chipText(e.status)}</span>
                  </li>
                ))}
              </ul>
              {counts.review > 0 && <p className="hint">{T.reviewHint}</p>}
              <button type="button" className="btn btn--primary" onClick={handleFill} disabled={busy}>
                {busy ? <span className="spinner" aria-hidden="true" /> : <Icon path={I.wand} className="icon--sm" />}
                {busy ? T.filling : T.fillButton}
              </button>
            </>
          )}
        </section>
      )}

      {/* Navigation */}
      <nav className="popup__nav" aria-label="Manage">
        <button type="button" className="btn btn--secondary" onClick={() => chrome.runtime.openOptionsPage()}>
          <Icon path={I.settings} className="icon--sm" /> {T.manageProfiles}
        </button>
        <button type="button" className="btn btn--secondary" onClick={openSidePanel}>
          <Icon path={I.panel} className="icon--sm" /> {T.openSidePanel}
        </button>
      </nav>
    </div>
  );
};

function friendlyError(e: unknown): string {
  const msg = (e as Error)?.message || String(e);
  if (/permission/i.test(msg)) return 'Site access was not allowed. AbedonFill needs permission to read this form — tap “Inspect this page” and choose Allow.';
  if (/Cannot access|No active tab|Cannot run on/.test(msg)) return 'Open a job application form in this tab first, then tap “Inspect this page”.';
  return msg;
}

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(
    <React.StrictMode>
      <Popup />
    </React.StrictMode>,
  );
}
