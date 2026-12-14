import React from 'react';
import { createRoot } from 'react-dom/client';
import { ProfilesRepository } from '@/core/repositories/profiles';

const repository = new ProfilesRepository();

export const Options: React.FC = () => {
  const [vault, setVault] = React.useState<boolean | null>(null);
  const [tab, setTab] = React.useState<'general' | 'vault' | 'backup' | 'recovery'>('general');
  void setTab;

  React.useEffect(() => {
    repository
      .createVault('password1', 'password1')
      .then(() => repository.unlockVault('password1'))
      .then(() => {
        setVault(true);
      })
      .catch(() => {
      });
  }, []);

  const renderLanguageButtons = () => (
    <div className="form-row">
      <div className="field">
        <label>English</label>
        <input type="radio" name="language" defaultChecked />
      </div>
      <div className="field">
        <label>Bangla</label>
        <input type="radio" name="language" />
      </div>
    </div>
  );

  const renderProfileInfo = () => (
    <div className="profile-count">
      Current session version: active
    </div>
  );

  const renderExportImport = () => (
    <div className="form-row">
      <div className="field">
        <button className="btn btn-secondary">Export Vault</button>
      </div>
      <div className="field">
        <button className="btn btn-secondary">Import Vault</button>
      </div>
    </div>
  );

  const renderBackupStatus = () => (
    <div className="backup-status">
      <p className="text-sm text-amuted mb-1">Last backup: Never</p>
      <p className="text-xs text-amuted">Enable automatic backups to secure your data</p>
      <button className="btn btn-primary mt-2">Create Manual Backup</button>
    </div>
  );

  const renderCloudSync = () => (
    <p className="text-sm text-amuted">Data is stored locally only</p>
  );

  const renderRecoveryPhrase = () => (
    <code>{'████ ████ ████ ████ ████ ████ ████'}</code>
  );

  const renderWarningItems = () => (
    <ul className="list-disc pl-5 text-sm text-amuted">
      <li>Losing both your master password and recovery phrase means permanent data loss</li>
      <li>Do not store your recovery phrase digitally or cloud-synced</li>
      <li>Keep this phrase in a secure physical location</li>
    </ul>
  );

  const renderGeneralTab = () => (
    <div>
      <h2>Language</h2>
      {renderLanguageButtons()}

      <h2 className="mb-3">Profiles</h2>
      <p className="text-sm text-amuted mb-2">Manage saved profile data</p>
      {renderProfileInfo()}

      <button className="btn btn-primary w-full rounded-md border border-aprimary bg-aprimary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 transition-opacity">
        View Profile Data
      </button>
    </div>
  );

  const renderVaultTab = () => (
    <div>
      <h2>Security</h2>
      <div className="form-row">
        <div className="field">
          <label>Master Password</label>
          <p className="text-xs text-amuted">Required for vault access</p>
        </div>
        <div className="field">
          <label>Session Timeout</label>
          <p className="text-xs text-amuted">15 minutes</p>
        </div>
      </div>

      <button className="btn btn-primary w-full rounded-md border border-aprimary bg-aprimary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 transition-opacity">
        Change Master Password
      </button>

      <h2>Account Security</h2>
      <div className="space-y-3">
        <div className="rounded-md p-3 bg-muted/50">
          <span className="text-xs text-amuted">Two-factor</span>
          <span className="font-medium">Not enabled</span>
        </div>
        <div className="rounded-md p-3 bg-muted/50">
          <span className="text-xs text-amuted">Active sessions</span>
          <span className="font-medium">1 session</span>
        </div>
      </div>

      <button className="btn btn-primary w-full rounded-md border border-aprimary bg-aprimary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 transition-opacity">
        Revoke All Sessions
      </button>
    </div>
  );

  const renderBackupTab = () => (
    <div>
      <h2>Export & Import</h2>
      {renderExportImport()}

      <h2 className="mb-3">Backup Status</h2>
      {renderBackupStatus()}

      <h2>Cloud Sync</h2>
      {renderCloudSync()}
    </div>
  );

  const renderRecoveryTab = () => (
    <div>
      <h2>Recovery Phrase</h2>
      <p className="text-sm text-amuted mb-3">
        Your recovery phrase is the only way to restore your vault if you forget your master password.
      </p>
      <div className="mb-3">
        {renderRecoveryPhrase()}
        <button className="text-primary text-xs hover:underline">
          Copy recovery phrase
        </button>
      </div>
      <p className="text-xs text-adestructive mt-3">
        ⚠️ Store this phrase offline and never share it
      </p>

      <h2>Recovery Options</h2>
      <div className="space-y-2">
        <button className="btn btn-secondary rounded-md border border-aborder bg-abg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-aprimary focus:ring-offset-2">
          Generate New Phrase
        </button>
        <button className="btn btn-secondary rounded-md border border-aborder bg-abg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-aprimary focus:ring-offset-2">
          Delete Phrase
        </button>
      </div>

      <h2 className="text-adestructive mb-3">Important</h2>
      {renderWarningItems()}
    </div>
  );

  const renderTabsContent = () => {
    switch (tab) {
      case 'general':
        return renderGeneralTab();
      case 'vault':
        return renderVaultTab();
      case 'backup':
        return renderBackupTab();
      case 'recovery':
        return renderRecoveryTab();
    }
  };

  return (
    <div className="options-page">
      <header className="options__brand">
        <svg className="options__logo" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 3v2h2l11 16-5 4h14l-5-4 2 3-7.5-5L21 6L3 3z" />
          <circle cx="3.5" cy="3.5" r="1.5" />
          <path d="M13 3v2h6l-2 8h-3l-2-8H6v2H4l4 11 4-11h4z" />
        </svg>
        <div>
          <h1 className="options__title">AbedonFill</h1>
          <p className="options__subtitle">Password manager & autofill</p>
        </div>
      </header>

      {/* Vault Status */}
      <div className="vault-status {vault ? 'vault-status--unlocked' : ''}">
        <svg className="vault-status__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
        <div className="vault-status__info">
          <p className="vault-status__title">{vault ? 'Vault Unlocked' : 'Vault Locked'}</p>
          <p className="vault-status__description">{vault ? 'Ready for autofill' : 'Set a master password to secure your credentials'}</p>
        </div>
      </div>

      {/* Tabs */}
      {renderTabsContent()}
    </div>
  );
};

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(
    <React.StrictMode>
      <Options />
    </React.StrictMode>
  );
}