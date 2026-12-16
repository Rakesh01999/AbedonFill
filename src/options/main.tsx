import React from 'react';
import { createRoot } from 'react-dom/client';
import {
  getVaultState,
  unlockVault,
  lockVault,
  listProfileSummaries,
  getProfile,
  createProfile,
  updateProfile,
  deleteProfile,
  rotatePassphrase,
  exportBackupJson,
  restoreBackup,
  regenerateRecoveryShares,
  type ProfileSummary,
} from '@/shared/autofill-client';
import { initializeLanguage, setLanguage, type Language } from '@/localization/i18n';

type Tab = 'general' | 'profiles' | 'vault' | 'backup' | 'recovery';

const EMPTY_FORM = {
  label: '',
  fullName: '', nameBn: '', nameEn: '', email: '', phone: '',
  nid: '', dateOfBirth: '', gender: '', nationality: '',
  presentLine1: '', presentDivision: '', presentDistrict: '', presentUpazila: '', presentPostcode: '',
  permanentLine1: '', permanentDivision: '', permanentDistrict: '', permanentUpazila: '', permanentPostcode: '',
};

export const Options: React.FC = () => {
  const [initialized, setInitialized] = React.useState<boolean | null>(null);
  const [unlocked, setUnlocked] = React.useState(false);
  const [passphrase, setPassphrase] = React.useState('');
  const [tab, setTab] = React.useState<Tab>('general');
  const [error, setError] = React.useState('');
  const [status, setStatus] = React.useState('');

  const [language, setLang] = React.useState<Language>('en');
  const [profiles, setProfiles] = React.useState<ProfileSummary[]>([]);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [form, setForm] = React.useState(EMPTY_FORM);
  const [sameAsPresent, setSameAsPresent] = React.useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);

  const [newPassphrase, setNewPassphrase] = React.useState('');
  const [confirmPassphrase, setConfirmPassphrase] = React.useState('');
  const [backupPassphrase, setBackupPassphrase] = React.useState('');
  const [shares, setShares] = React.useState<{ share1: string; share2: string; share3: string; generatedAt: string } | null>(null);

  const refreshProfiles = React.useCallback(async () => {
    setProfiles(await listProfileSummaries());
  }, []);

  React.useEffect(() => {
    initializeLanguage().then(setLang).catch(() => undefined);
    getVaultState()
      .then(async (s) => {
        setInitialized(s.initialized);
        setUnlocked(s.unlocked);
        if (s.unlocked) await refreshProfiles();
      })
      .catch(() => setInitialized(true));
  }, [refreshProfiles]);

  const setField = (key: keyof typeof EMPTY_FORM, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const handleUnlock = async () => {
    setError('');
    try {
      await unlockVault(passphrase);
      setUnlocked(true);
      setInitialized(true);
      setPassphrase('');
      await refreshProfiles();
    } catch (e) {
      setError((e as Error).message || 'Wrong passphrase. Try again.');
    }
  };

  const handleLock = async () => {
    await lockVault();
    setUnlocked(false);
    setProfiles([]);
    setShares(null);
  };

  const buildProfileData = () => ({
    personal: {
      fullName: form.fullName || undefined,
      nameBn: form.nameBn || undefined,
      nameEn: form.nameEn || undefined,
      email: form.email || undefined,
      phone: form.phone || undefined,
    },
    identity: {
      nid: form.nid || undefined,
      dateOfBirth: form.dateOfBirth || undefined,
      gender: form.gender || undefined,
      nationality: form.nationality || undefined,
    },
    address: {
      presentAddress: {
        line1: form.presentLine1 || undefined,
        division: form.presentDivision || undefined,
        district: form.presentDistrict || undefined,
        upazila: form.presentUpazila || undefined,
        postcode: form.presentPostcode || undefined,
      },
      permanentAddress: sameAsPresent
        ? {
            line1: form.presentLine1 || undefined,
            division: form.presentDivision || undefined,
            district: form.presentDistrict || undefined,
            upazila: form.presentUpazila || undefined,
            postcode: form.presentPostcode || undefined,
          }
        : {
            line1: form.permanentLine1 || undefined,
            division: form.permanentDivision || undefined,
            district: form.permanentDistrict || undefined,
            upazila: form.permanentUpazila || undefined,
            postcode: form.permanentPostcode || undefined,
          },
    },
  });

  const loadIntoForm = async (id: string) => {
    setError('');
    const profile = await getProfile(id);
    const d = profile.data;
    setEditingId(id);
    setForm({
      label: profile.label || '',
      fullName: d.personal?.fullName || '',
      nameBn: d.personal?.nameBn || '',
      nameEn: d.personal?.nameEn || '',
      email: d.personal?.email || '',
      phone: d.personal?.phone || '',
      nid: d.identity?.nid || '',
      dateOfBirth: d.identity?.dateOfBirth || '',
      gender: d.identity?.gender || '',
      nationality: d.identity?.nationality || '',
      presentLine1: d.address?.presentAddress?.line1 || '',
      presentDivision: d.address?.presentAddress?.division || '',
      presentDistrict: d.address?.presentAddress?.district || '',
      presentUpazila: d.address?.presentAddress?.upazila || '',
      presentPostcode: d.address?.presentAddress?.postcode || '',
      permanentLine1: d.address?.permanentAddress?.line1 || '',
      permanentDivision: d.address?.permanentAddress?.division || '',
      permanentDistrict: d.address?.permanentAddress?.district || '',
      permanentUpazila: d.address?.permanentAddress?.upazila || '',
      permanentPostcode: d.address?.permanentAddress?.postcode || '',
    });
    setSameAsPresent(false);
    setTab('profiles');
  };

  const handleSaveProfile = async () => {
    setError('');
    setStatus('');
    try {
      const label = form.label.trim() || form.fullName.trim() || 'Profile';
      if (editingId) {
        await updateProfile(editingId, buildProfileData() as any);
        setStatus(`Profile “${label}” updated.`);
      } else {
        await createProfile(label, buildProfileData() as any);
        setStatus(`Profile “${label}” created.`);
      }
      setEditingId(null);
      setForm(EMPTY_FORM);
      await refreshProfiles();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleDelete = async (id: string) => {
    setError('');
    try {
      await deleteProfile(id);
      if (editingId === id) { setEditingId(null); setForm(EMPTY_FORM); }
      setConfirmDeleteId(null);
      await refreshProfiles();
      setStatus('Profile deleted.');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleRotate = async () => {
    setError('');
    setStatus('');
    if (newPassphrase.length < 8) { setError('New passphrase must be at least 8 characters.'); return; }
    if (newPassphrase !== confirmPassphrase) { setError('New passphrases do not match.'); return; }
    try {
      await rotatePassphrase(newPassphrase);
      setNewPassphrase('');
      setConfirmPassphrase('');
      setStatus('Passphrase changed. Use it next time you unlock.');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleExport = async () => {
    setError('');
    try {
      const json = await exportBackupJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `abedonfill-backup-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatus('Encrypted backup downloaded.');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleImport = async (file: File | undefined) => {
    setError('');
    setStatus('');
    if (!file) return;
    if (!backupPassphrase) { setError('Enter the backup passphrase first.'); return; }
    try {
      const manifest = JSON.parse(await file.text());
      const restored = await restoreBackup(manifest, backupPassphrase);
      setStatus(`Restored ${restored} profile(s) from backup.`);
      await refreshProfiles();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleRecovery = async () => {
    setError('');
    try {
      const material = await regenerateRecoveryShares();
      setShares(material);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleLanguage = async (lang: Language) => {
    setLang(lang);
    await setLanguage(lang);
  };

  const field = (label: string, key: keyof typeof EMPTY_FORM, type = 'text') => (
    <div className="field">
      <label>{label}</label>
      <input type={type} value={form[key]} onChange={(e) => setField(key, e.target.value)} />
    </div>
  );

  const renderGeneral = () => (
    <div>
      <h2>Language</h2>
      <div className="form-row">
        <div className="field">
          <label>English <input type="radio" name="language" checked={language === 'en'} onChange={() => handleLanguage('en')} /></label>
        </div>
        <div className="field">
          <label>Bangla <input type="radio" name="language" checked={language === 'bn'} onChange={() => handleLanguage('bn')} /></label>
        </div>
      </div>
      <h2>Profiles</h2>
      <p className="text-sm text-amuted">Manage saved profile data</p>
      <div className="profile-count">{profiles.length} saved profile(s) · Vault {unlocked ? 'unlocked' : 'locked'}</div>
      <button type="button" className="btn btn-primary" onClick={() => setTab('profiles')}>View Profile Data</button>
    </div>
  );

  const renderProfiles = () => (
    <div>
      <h2>{editingId ? 'Edit Profile' : 'New Profile'}</h2>
      <div className="form-row">{field('Label', 'label')}{field('Full name', 'fullName')}</div>
      <div className="form-row">{field('Name (Bangla)', 'nameBn')}{field('Name (English)', 'nameEn')}</div>
      <div className="form-row">{field('Email', 'email', 'email')}{field('Mobile', 'phone')}</div>
      <div className="form-row">{field('NID number', 'nid')}{field('Date of birth (YYYY-MM-DD)', 'dateOfBirth')}</div>
      <div className="form-row">
        <div className="field">
          <label>Gender</label>
          <select value={form.gender} onChange={(e) => setField('gender', e.target.value)}>
            <option value="">Select…</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
          </select>
        </div>
        {field('Nationality', 'nationality')}
      </div>
      <h2>Present address</h2>
      <div className="form-row">{field('Address line', 'presentLine1')}{field('Division', 'presentDivision')}</div>
      <div className="form-row">{field('District', 'presentDistrict')}{field('Upazila', 'presentUpazila')}</div>
      <div className="form-row">{field('Postcode', 'presentPostcode')}
        <div className="field">
          <label><input type="checkbox" checked={sameAsPresent} onChange={(e) => setSameAsPresent(e.target.checked)} /> Same as present</label>
        </div>
      </div>
      {!sameAsPresent && (
        <>
          <h2>Permanent address</h2>
          <div className="form-row">{field('Address line', 'permanentLine1')}{field('Division', 'permanentDivision')}</div>
          <div className="form-row">{field('District', 'permanentDistrict')}{field('Upazila', 'permanentUpazila')}</div>
          <div className="form-row">{field('Postcode', 'permanentPostcode')}<div className="field" /></div>
        </>
      )}
      <div className="button-group">
        <button type="button" className="btn btn-primary" onClick={handleSaveProfile}>
          {editingId ? 'Save changes' : 'Create profile'}
        </button>
        {(editingId || Object.values(form).some(Boolean)) && (
          <button type="button" className="btn btn-secondary" onClick={() => { setEditingId(null); setForm(EMPTY_FORM); }}>
            Clear
          </button>
        )}
      </div>

      <h2>Saved profiles</h2>
      {profiles.length === 0 && <p className="text-sm text-amuted">No profiles saved yet.</p>}
      {profiles.map((p) => (
        <div className="profile-row" key={p.id}>
          <div className="profile-row__meta">
            <div className="profile-row__name">{p.label}</div>
            <div className="profile-row__sub">{[p.fullName, p.mobile].filter(Boolean).join(' · ')}</div>
          </div>
          <div className="profile-row__actions">
            <button type="button" className="btn btn-secondary" onClick={() => loadIntoForm(p.id)}>Edit</button>
            {confirmDeleteId === p.id ? (
              <button type="button" className="btn btn-danger" onClick={() => handleDelete(p.id)}>Confirm delete</button>
            ) : (
              <button type="button" className="btn btn-danger" onClick={() => setConfirmDeleteId(p.id)}>Delete</button>
            )}
          </div>
        </div>
      ))}
      <p className="text-sm text-amuted">Education and experience records are preserved when editing; managing them in this form is a planned follow-up.</p>
    </div>
  );

  const renderVault = () => (
    <div>
      <h2>Security</h2>
      <div className="form-row">
        <div className="field"><label>Vault state</label><p className="text-xs text-amuted">{unlocked ? 'Unlocked' : 'Locked'}</p></div>
        <div className="field"><label>Encryption</label><p className="text-xs text-amuted">AES-256-GCM · PBKDF2-SHA-256 (100,000 iterations)</p></div>
      </div>
      <button type="button" className="btn btn-secondary" onClick={handleLock}>Lock vault</button>
      <h2>Change master passphrase</h2>
      <div className="form-row">
        <div className="field"><label>New passphrase</label><input type="password" value={newPassphrase} onChange={(e) => setNewPassphrase(e.target.value)} /></div>
        <div className="field"><label>Confirm new passphrase</label><input type="password" value={confirmPassphrase} onChange={(e) => setConfirmPassphrase(e.target.value)} /></div>
      </div>
      <button type="button" className="btn btn-primary" onClick={handleRotate}>Change passphrase</button>
      <p className="status-text">All profiles are re-encrypted under the new passphrase.</p>
    </div>
  );

  const renderBackup = () => (
    <div>
      <h2>Export &amp; Import</h2>
      <p className="text-sm text-amuted">
        Backups are encrypted JSON files (schema v1) that can only be restored with your master passphrase.
      </p>
      <div className="button-group">
        <button type="button" className="btn btn-primary" onClick={handleExport}>Export encrypted backup</button>
      </div>
      <h2>Restore</h2>
      <div className="form-row">
        <div className="field">
          <label>Backup passphrase</label>
          <input type="password" value={backupPassphrase} onChange={(e) => setBackupPassphrase(e.target.value)} />
        </div>
        <div className="field">
          <label>Backup file</label>
          <input type="file" accept="application/json,.json" onChange={(e) => handleImport(e.target.files?.[0])} />
        </div>
      </div>
      <h2>Cloud Sync</h2>
      <p className="text-sm text-amuted">Data is stored locally only — there is no cloud sync.</p>
    </div>
  );

  const renderRecovery = () => (
    <div>
      <h2>Recovery Shares</h2>
      <p className="text-sm text-amuted">
        Generate three recovery shares and store them offline (for example, written down).
        Keep all three together. Note: recovery currently also requires your original
        master passphrase, so these shares are a secondary safeguard, not a full reset.
      </p>
      <button type="button" className="btn btn-primary" onClick={handleRecovery}>Generate new recovery shares</button>
      {shares && (
        <div style={{ marginTop: '1rem' }}>
          <span className="share-box"><code>Share 1: {shares.share1}</code></span>
          <span className="share-box"><code>Share 2: {shares.share2}</code></span>
          <span className="share-box"><code>Share 3: {shares.share3}</code></span>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigator.clipboard?.writeText(`AbedonFill recovery shares\n1: ${shares.share1}\n2: ${shares.share2}\n3: ${shares.share3}`)}
          >
            Copy shares
          </button>
          <p className="status-text status-text--error">Store these offline and never share them. Generating new shares replaces the previous set.</p>
        </div>
      )}
    </div>
  );

  if (initialized === null) {
    return <div className="options-page"><p className="status-text">Loading…</p></div>;
  }

  if (!unlocked) {
    return (
      <div className="options-page">
        <header className="options__brand">
          <div>
            <h1 className="options__title">AbedonFill</h1>
            <p className="options__subtitle">Password manager &amp; autofill</p>
          </div>
        </header>
        <div className="vault-status">
          <div className="vault-status__info">
            <p className="vault-status__title">Vault {initialized ? 'Locked' : 'Not created'}</p>
            <p className="vault-status__description">
              {initialized ? 'Enter your master passphrase to continue.' : 'Set a master passphrase to create your encrypted vault.'}
            </p>
          </div>
        </div>
        <div className="form-row">
          <div className="field">
            <label>Master passphrase</label>
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && passphrase && handleUnlock()}
              autoFocus
            />
          </div>
        </div>
        {error && <p className="status-text status-text--error">{error}</p>}
        <button type="button" className="btn btn-primary" onClick={handleUnlock} disabled={!passphrase}>
          {initialized ? 'Unlock vault' : 'Create vault & unlock'}
        </button>
      </div>
    );
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'general', label: 'General' },
    { id: 'profiles', label: 'Profiles' },
    { id: 'vault', label: 'Vault' },
    { id: 'backup', label: 'Backup' },
    { id: 'recovery', label: 'Recovery' },
  ];

  return (
    <div className="options-page">
      <header className="options__brand">
        <div>
          <h1 className="options__title">AbedonFill</h1>
          <p className="options__subtitle">Password manager &amp; autofill</p>
        </div>
      </header>

      <div className="vault-status vault-status--unlocked">
        <div className="vault-status__info">
          <p className="vault-status__title">Vault Unlocked</p>
          <p className="vault-status__description">Ready for autofill · {profiles.length} profile(s)</p>
        </div>
      </div>

      <nav className="tab-nav" aria-label="Options sections">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`tab-nav-btn${tab === t.id ? ' active' : ''}`}
            onClick={() => setTab(t.id)}
            aria-current={tab === t.id ? 'page' : undefined}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {error && <p className="status-text status-text--error">{error}</p>}
      {status && <p className="status-text status-text--success">{status}</p>}

      {tab === 'general' && renderGeneral()}
      {tab === 'profiles' && renderProfiles()}
      {tab === 'vault' && renderVault()}
      {tab === 'backup' && renderBackup()}
      {tab === 'recovery' && renderRecovery()}
    </div>
  );
};

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(
    <React.StrictMode>
      <Options />
    </React.StrictMode>,
  );
}
