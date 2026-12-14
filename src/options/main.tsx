import React, { useState } from 'react';
import ReactDOM from 'react-dom/client';
import { ProfilesRepository } from '@/core/repositories/profiles';
import { WrongPassphraseError } from '@/core/errors';

const Options = () => {
  const [language, setLanguage] = useState<'bangla' | 'english'>('english');
  const [vaultUnlocked, setVaultUnlocked] = useState(false);
  const [masterPassword, setMasterPassword] = useState<string>('');
  const [backupError, setBackupError] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [backupProgress, setBackupProgress] = useState<'idle' | 'creating' | 'done'>('idle');
  const [showRecoveryKey, setShowRecoveryKey] = useState(false);
  const [recoveryShares, setRecoveryShares] = useState<{ share1: string; share2: string; share3: string } | null>(null);

  // Authentication state
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const repo = new ProfilesRepository();

  // Remove fake useEffect that unlocked vault on password length alone.
  // Authentication happens only through explicit Unlock button action.

  const handleUnlock = async () => {
    const pw = masterPassword.trim();
    if (!pw) {
      setAuthError('Please enter a master passphrase');
      return;
    }
    setIsAuthenticating(true);
    setAuthError(null);
    try {
      await repo.unlock(pw);
      setVaultUnlocked(true);
      setAuthError(null);
    } catch (e: any) {
      if (e instanceof WrongPassphraseError) {
        setAuthError('Incorrect master passphrase. Please try again.');
      } else {
        setAuthError(e.message || 'Authentication failed');
      }
      // vaultUnlocked stays false; vault remains locked
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleLock = async () => {
    await repo.lock();
    setVaultUnlocked(false);
    setMasterPassword('');
    setAuthError(null);
  };

  const handleCreateBackup = async () => {
    if (!vaultUnlocked) {
      setBackupError('Please unlock the vault first');
      return;
    }
    setBackupProgress('creating');
    setBackupError(null);
    try {
      // TODO: Call exportBackup and save file
      // For now, simulate
      setBackupProgress('done');
    } catch (e: any) {
      setBackupError(e.message || 'Backup failed');
      setBackupProgress('idle');
    }
  };

  const handleRestoreBackup = async () => {
    if (!vaultUnlocked) {
      setRestoreError('Please unlock the vault first');
      return;
    }
    // TODO: Implement file import, decrypt, and restore
    try {
      // TODO: Read file, call restoreBackup
      setRestoreError(null);
    } catch (e: any) {
      setRestoreError(e.message || 'Restore failed');
    }
  };

  const handleGenerateRecoveryKey = async () => {
    if (!vaultUnlocked) {
      setBackupError('Please unlock the vault first');
      return;
    }
    try {
      // TODO: uncomment when repo method is connected
      // const material = await repoRef?.generateAndStoreRecoveryKey();
      // For now, simulate recovery key generation
      const simulatedMaterial = {
        share1: 'base64share1==',
        share2: 'base64share2==',
        share3: 'base64share3==',
      };
      setRecoveryShares({
        share1: simulatedMaterial.share1,
        share2: simulatedMaterial.share2,
        share3: simulatedMaterial.share3,
      });
      setShowRecoveryKey(true);
    } catch (e: any) {
      setBackupError(e.message || 'Failed to generate recovery key');
    }
  };

  const handleCloseRecoveryKey = () => {
    setShowRecoveryKey(false);
    // Zeroize recovery material from memory after user has viewed/shares it
    // TODO: call repo.clearRecoveryMaterial()
    setRecoveryShares(null);
  };

  return (
    <div style={{ padding: '24px', fontFamily: 'system-ui, sans-serif', overflowY: 'auto', width: '440px' }}>
      <h1>Options</h1>

      <section>
        <h2>Language</h2>
        <label>
          <input
            type="radio"
            value="english"
            checked={language === 'english'}
            onChange={() => setLanguage('english')}
          />
          English
        </label>
        <label>
          <input
            type="radio"
            value="bangla"
            checked={language === 'bangla'}
            onChange={() => setLanguage('bangla')}
          />
          বাংলা (Bangla)
        </label>
      </section>

      <section>
        <h2>Vault</h2>
        {vaultUnlocked ? (
          <>
            <p>Vault is unlocked</p>
            <button onClick={handleLock}>Lock Vault</button>
          </>
        ) : (
          <>
            <p>Vault is locked</p>
            <input
              type="password"
              placeholder="Master passphrase"
              value={masterPassword}
              onChange={(e) => setMasterPassword(e.target.value)}
            />
            <button
              onClick={handleUnlock}
              disabled={isAuthenticating}
            >
              {isAuthenticating ? 'Unlocking...' : 'Unlock Vault'}
            </button>
            {authError && (
              <p style={{ color: 'red', marginTop: '8' }}>{authError}</p>
            )}
          </>
        )}
      </section>

      <section>
        <h2>Backup & Restore</h2>
        {backupProgress === 'creating' ? (
          <p>Creating backup...</p>
        ) : (
          <div>
            <button onClick={handleCreateBackup} disabled={!vaultUnlocked}>
              Create Encrypted Backup
            </button>
            {backupError && <p style={{ color: 'red' }}>{backupError}</p>}
          </div>
        )}

        <div style={{ marginTop: '16px' }}>
          <button onClick={handleRestoreBackup} disabled={!vaultUnlocked}>
            Restore from Backup
          </button>
          {restoreError && <p style={{ color: 'red' }}>{restoreError}</p>}
        </div>
      </section>

      <section>
        <h2>Vault Recovery</h2>
        <p>
          If you lose your master passphrase, you can regain vault access using
          your recovery shares. Please store them securely (e.g., write down on
          paper). Do not store digitally or share online.
        </p>
        {showRecoveryKey ? (
          <div>
            <p>Your recovery shares (store these securely):</p>
            <div style={{ fontFamily: 'monospace', background: '#f3f4f4', padding: '12px', margin: '16px 0' }}>
              <span>{recoveryShares?.share1}</span>
              <span>{recoveryShares?.share2}</span>
              <span>{recoveryShares?.share3}</span>
            </div>
            <button onClick={handleCloseRecoveryKey}>I've stored them securely</button>
          </div>
        ) : (
          <button onClick={handleGenerateRecoveryKey} disabled={!vaultUnlocked}>
            Generate Recovery Shares
          </button>
        )}
      </section>
    </div>
  );
};

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Options />
  </React.StrictMode>
);