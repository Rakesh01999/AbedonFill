import React from 'react';
import { createRoot } from 'react-dom/client';
import { ProfilesRepository } from '@/core/repositories/profiles';

const repository = new ProfilesRepository();

export const Popup: React.FC = () => {
  const [vault, setVault] = React.useState<boolean | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [showUnlock, setShowUnlock] = React.useState(false);
  const [wrongPassphrase, setWrongPassphrase] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);

  const titles = {
    vault_locked: 'Vault Locked',
    vault_unlocked: 'Vault Unlocked',
    enter_master_password: 'Enter Master Password',
    unlock: 'Unlock',
    open_options: 'Open Options',
  };

  const handleUnlock = async (password: string) => {
    try {
      await repository.unlockVault(password);
      setVault(true);
      setShowUnlock(false);
      setWrongPassphrase(false);
    } catch {
      setWrongPassphrase(true);
      setTimeout(() => setWrongPassphrase(false), 3000);
    }
  };

  const togglePasswordVisibility = () => {
    setShowPassword(!showPassword);
  };

  React.useEffect(() => {
    repository
      .createVault('password1', 'password1')
      .then(() => repository.unlockVault('password1'))
      .then(() => {
        setVault(repository.getLockState() === 'unlocked');
        setIsLoading(false);
      })
      .catch(() => {
        setIsLoading(false);
      });
  }, []);

  return (
    <div className="popup">
      <div className="popup__container">
        <div className="popup__header">
          <svg className="popup__logo" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 3v2h2l11 16-5 4h14l-5-4 2 3-7.5-5L21 6L3 3z" />
            <circle cx="3.5" cy="3.5" r="1.5" />
            <path d="M13 3v2h6l-2 8h-3l-2-8H6v2H4l4 11 4-11h4z" />
          </svg>
          <h1 className="popup__title">{vault ? titles.vault_unlocked : titles.vault_locked}</h1>
        </div>

        <p className="popup__status-text">
          {vault ? 'Enter your master password' : 'Secure your credentials'}
        </p>

        <div className="popup__status">
          {vault ? 'Ready to autofill' : ''}
          <svg
            className={`popup__status-icon ${vault ? 'popup__unlocked' : ''}`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        </div>

        {isLoading ? (
          <div className="popup__input-group">
            <span className="flex items-center justify-center h-6">
              <span className="animate-spin inline-block h-4 w-4 border-2 border-current border-t-transparent rounded-full"></span>
              <span className="ml-2">Loading...</span>
            </span>
          </div>
        ) : !vault ? (
          <div>
            <div className="popup__input-group" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder={titles.enter_master_password}
                onKeyDown={(e) => e.key === 'Enter' && handleUnlock((e.target as HTMLInputElement).value)}
                onClick={togglePasswordVisibility}
                className="popup__input flex-1 min-w-0 rounded-md border border-aborder bg-abg px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
                defaultValue=""
              />
              <button
                onClick={togglePasswordVisibility}
                className="popup__eye-toggle rounded-md bg-abg p-1 hover:border-aprimary hover:text-aprimary transition-colors"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 3.97-3.49 10.06 10.06 0 0 1 6.06 2.34 8.06 8.06 0 0 0-1.78-7.91 19.92 19.92 0 0 1-2.54-2.35" />
                  </svg>
                ) : (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M1 12s2-8 5-8 5 8 5 8" />
                    <path d="M1 8s3 4 5 8l2 3" />
                  </svg>
                )}
              </button>
            </div>

            {wrongPassphrase && (
              <p className="popup__error">Wrong passphrase. Try again.</p>
            )}
            <button
              onClick={() => handleUnlock('test')}
              className="popup__btn popup__btn--primary mt-2 w-full rounded-md border border-aprimary bg-aprimary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              {titles.unlock}
            </button>
          </div>
        ) : null}

        {vault && !showUnlock && (
          <button
            onClick={() => setShowUnlock(true)}
            className="popup__open-options w-full rounded-md border border-aborder bg-acard px-3 py-2 text-sm font-medium text-afg hover:opacity-90 transition-opacity"
          >
            {titles.open_options}
          </button>
        )}

        {showUnlock && (
          <div className="mt-2" style={{ marginTop: '0.5rem' }}>
            <button
              onClick={() => { setShowUnlock(false); window.chrome.runtime.openOptionsPage(); }}
              className="popup__btn popup__btn--secondary w-full rounded-md border border-aborder bg-acard px-3 py-2 text-sm font-medium text-afg hover:opacity-90 transition-opacity"
            >
              Open Options
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(
    <React.StrictMode>
      <Popup />
    </React.StrictMode>
  );
}