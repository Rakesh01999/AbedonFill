import { ProfilesRepository } from '@/core/repositories/profiles';
import type { ProfileData } from '@/core/vault/canonical-schema';
// Static imports (not dynamic import()): Vite's preload helper for dynamic
// imports references `window`, which does not exist in a service worker.
import { matchAllFields, humanizeFieldName } from '@/autofill/matching/matcher';
import { normalizeLabel } from '@/autofill/matching/alias-dictionary';
import { fieldSignature } from '@/autofill/matching/field-signature';
import { loadDomainMappings } from '@/autofill/mapping-overrides';
import { isHardSkipField, isSensitiveCanonical } from '@/autofill/field-policy';
import { getAdapterForDomain, getAllAdapters } from '@/autofill/adapters/registry';
import { generateFillPlan, determineFillAction, getLabel } from '@/autofill/engine/fill-plan';
import { exportBackup, restoreBackup } from '@/core/backup/export';

/**
 * Background service worker.
 *
 * Owns the single ProfilesRepository (vault) instance for the extension
 * and mediates all profile operations for extension pages, following the
 * reference project's background-as-store pattern. The vault key lives
 * only in this worker's memory; pages unlock/lock through messages and
 * never handle decrypted profile data beyond their own trusted context.
 *
 * Message actions:
 *  Vault:     VAULT_STATE VAULT_UNLOCK VAULT_LOCK LIST_PROFILES GET_PROFILE
 *             CREATE_PROFILE UPDATE_PROFILE DELETE_PROFILE ROTATE_KEY
 *             EXPORT_BACKUP RESTORE_BACKUP RECOVERY_REGENERATE
 *  Autofill:  INJECT_AND_INSPECT {tabId}          (message root)
 *             GET_FILL_PLAN {fieldDescriptors, profile?, profileId?, domain?}
 *             EXECUTE_FILL_APPROVED {tabId} {fillPlan, confirmedIds, profileId?}
 */

const repo = new ProfilesRepository();

/* ================= Vault Security & Auto-Lock (independent settings) =================
 * Non-sensitive settings live in chrome.storage.local:
 *   vaultSecurityEnabled (boolean, default false)  -> manual Lock/Unlock workflow
 *   autoLockEnabled      (boolean, default FALSE)  -> inactivity-based auto-lock
 *   autoLockMinutes      (5 | 10 | 15 | 30, default 10, only used when auto-lock is ON)
 *
 * Vault Security and Auto-Lock are INDEPENDENT: enabling security never arms
 * the inactivity timer, and disabling auto-lock never touches security or the
 * lock state. The inactivity deadline lives in chrome.storage.session
 * (timestamps only — never keys or passphrases). The encryption key itself is
 * NEVER persisted anywhere; a worker/browser restart always re-locks.
 * This worker is the single authority for lock decisions; pages only report
 * activity and render the broadcast state.
 */
const SEC_ENABLED_KEY = 'vaultSecurityEnabled';
const SEC_AUTO_ENABLED_KEY = 'autoLockEnabled';
const SEC_MINUTES_KEY = 'autoLockMinutes';
const SEC_SESSION_KEY = 'vaultAutoLock';
const SEC_BROADCAST_KEY = 'vaultLockBroadcast';
const SEC_ALARM = 'vault-auto-lock';
const ALLOWED_MINUTES = [5, 10, 15, 30];

let opInProgress = 0;

interface SecuritySettings { enabled: boolean; autoLockEnabled: boolean; minutes: number }
interface SessionAutoLock { lastActivityAt: number; deadline: number }

async function getSecuritySettings(): Promise<SecuritySettings> {
  const s = await chrome.storage.local.get([SEC_ENABLED_KEY, SEC_AUTO_ENABLED_KEY, SEC_MINUTES_KEY]);
  const minutes = ALLOWED_MINUTES.includes(s[SEC_MINUTES_KEY]) ? s[SEC_MINUTES_KEY] : 10;
  return {
    enabled: s[SEC_ENABLED_KEY] === true,
    autoLockEnabled: s[SEC_AUTO_ENABLED_KEY] === true, // default OFF
    minutes,
  };
}

/**
 * Drop any inactivity deadline and alarm. Used whenever Auto-Lock is (or must
 * be treated as) OFF, so a stale deadline restored from session storage or a
 * surviving chrome.alarms entry can never lock the vault.
 */
async function purgeAutoLockState(): Promise<void> {
  const session = await getSessionAutoLock();
  const alarm = await chrome.alarms.get(SEC_ALARM);
  if (session) await chrome.storage.session.remove(SEC_SESSION_KEY);
  if (alarm) await chrome.alarms.clear(SEC_ALARM);
}

/** True only when BOTH Vault Security and Auto-Lock are enabled. */
function autoLockActive(settings: SecuritySettings): boolean {
  return settings.enabled && settings.autoLockEnabled;
}

/**
 * Convenience Mode (default): the vault data key is wrapped by a
 * non-extractable device key stored in IndexedDB, so the worker can open the
 * vault without any Master Password prompt after a worker or browser restart.
 * Protected Mode keeps the passphrase-based flow untouched.
 */
let vaultReadyPromise: Promise<void> | null = null;

function resetVaultReady(): void {
  vaultReadyPromise = null;
}

function ensureVaultReady(): Promise<void> {
  if (!vaultReadyPromise) {
    vaultReadyPromise = (async () => {
      const settings = await getSecuritySettings();
      if (settings.enabled || repo.isUnlocked()) return;
      try {
        await repo.initializeConvenience();
      } catch {
        // Legacy password-only vault: it needs ONE master passphrase entry
        // before Convenience Mode can wrap its key. The UI shows the gate.
      }
    })();
  }
  return vaultReadyPromise;
}

async function getSessionAutoLock(): Promise<SessionAutoLock | null> {
  const s = await chrome.storage.session.get([SEC_SESSION_KEY]);
  return (s[SEC_SESSION_KEY] as SessionAutoLock | undefined) ?? null;
}

async function broadcastLockState(unlocked: boolean, reason: string | null): Promise<void> {
  await chrome.storage.session.set({ [SEC_BROADCAST_KEY]: { unlocked, reason, at: Date.now() } });
}

async function scheduleAutoLockAlarm(deadline: number | null): Promise<void> {
  await chrome.alarms.clear(SEC_ALARM);
  if (deadline !== null) chrome.alarms.create(SEC_ALARM, { when: deadline });
}

/** Record meaningful user activity and push the inactivity deadline out. */
async function touchActivity(): Promise<void> {
  const settings = await getSecuritySettings();
  if (!autoLockActive(settings) || !repo.isUnlocked()) return;
  const now = Date.now();
  const deadline = now + settings.minutes * 60000;
  await chrome.storage.session.set({ [SEC_SESSION_KEY]: { lastActivityAt: now, deadline } satisfies SessionAutoLock });
  await scheduleAutoLockAlarm(deadline);
}

/**
 * Lock the vault if the inactivity deadline has passed. Deferred while an
 * operation (save/backup/restore/autofill) is in flight so a lock can never
 * land mid-operation; the deferred check runs when the operation finishes.
 * Returns true if it locked.
 */
async function enforceAutoLock(): Promise<boolean> {
  const settings = await getSecuritySettings();
  // Hard guarantee: with Auto-Lock OFF (or Security OFF) no inactivity lock may
  // ever happen. Any leftover deadline/alarm is invalidated here as well.
  if (!autoLockActive(settings)) {
    await purgeAutoLockState();
    return false;
  }
  if (!repo.isUnlocked() || opInProgress > 0) return false;
  const state = await getSessionAutoLock();
  if (state && Date.now() >= state.deadline) {
    repo.lock();
    await chrome.storage.session.remove(SEC_SESSION_KEY);
    await scheduleAutoLockAlarm(null);
    await broadcastLockState(false, 'auto');
    return true;
  }
  return false;
}

async function lockNow(reason: string): Promise<void> {
  repo.lock();
  await chrome.storage.session.remove(SEC_SESSION_KEY);
  await scheduleAutoLockAlarm(null);
  await broadcastLockState(false, reason);
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === SEC_ALARM) await enforceAutoLock();
});

console.log('AbedonFill Background Service Worker initialized');

chrome.runtime.onInstalled.addListener(() => {
  console.log('AbedonFill Extension installed');
});

chrome.runtime.onStartup.addListener(async () => {
  // Browser restart: session storage is cleared by Chrome and the in-memory
  // key is gone with the previous worker, so the vault starts locked.
  // Make sure no stale alarm survives (and none if Auto-Lock is off).
  const settings = await getSecuritySettings();
  if (autoLockActive(settings)) {
    await scheduleAutoLockAlarm(null);
  } else {
    await purgeAutoLockState();
  }
});

// Worker startup sweep: a chrome.alarms entry or session deadline may survive a
// worker restart. If Auto-Lock is not fully enabled they are invalidated here
// so nothing can lock the vault from a stale deadline. Convenience Mode also
// opens the vault here so no page ever sees a spurious locked state.
void (async () => {
  const settings = await getSecuritySettings();
  if (!autoLockActive(settings)) await purgeAutoLockState();
  await ensureVaultReady();
})();

/**
 * Always answer the message channel, even when the async handler rejects.
 * Without this, an exception thrown outside a handler's own try/catch closes
 * the port and the page only sees a generic "<ACTION> failed".
 */
function respondWith(promise: Promise<any>, sendResponse: (response: any) => void): void {
  promise
    .then((response) => sendResponse(response ?? { status: 'error', message: 'Background worker returned no response' }))
    .catch((e: unknown) => {
      const err = e as Error;
      console.error('Background action failed:', err);
      sendResponse({
        status: 'error',
        error: err?.name || 'Error',
        message: err?.message || 'Unexpected background error',
      });
    });
}

chrome.runtime.onMessage.addListener(
  (
    message: { action: string; payload?: unknown; tabId?: number },
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response: any) => void,
  ): boolean => {
    const action = message.action;

    if (action === 'INJECT_AND_INSPECT') {
      const tabId = message.tabId;
      if (typeof tabId !== 'number') {
        sendResponse({ status: 'error', message: 'Missing tabId' });
        return true;
      }
      respondWith(handleInjectAndInspect(tabId), sendResponse);
      return true;
    }

    if (action === 'GET_FILL_PLAN') {
      const payload = message.payload as
        | { fieldDescriptors: any[]; profile?: any; profileId?: string; domain?: string }
        | undefined;
      if (!payload) {
        sendResponse({ status: 'error', message: 'Missing payload' });
        return true;
      }
      respondWith(handleGetFillPlan(payload), sendResponse);
      return true;
    }

    if (action === 'EXECUTE_FILL_APPROVED') {
      const tabId = message.tabId;
      const payload = message.payload as
        | { fillPlan: any; confirmedIds: string; profileId?: string }
        | undefined;
      if (typeof tabId !== 'number' || !payload) {
        sendResponse({ status: 'error', message: 'Missing tabId or payload' });
        return true;
      }
      respondWith(handleExecuteFillApproved(tabId, payload), sendResponse);
      return true;
    }

    // ---- Vault / profile API ----
    const vaultActions = [
      'VAULT_STATE', 'VAULT_UNLOCK', 'VAULT_LOCK', 'LIST_PROFILES',
      'GET_PROFILE', 'CREATE_PROFILE', 'UPDATE_PROFILE', 'DELETE_PROFILE',
      'ADD_DOCUMENT', 'DELETE_DOCUMENT', 'SUPPORTED_SITES',
      'ROTATE_KEY', 'EXPORT_BACKUP', 'RESTORE_BACKUP', 'RECOVERY_REGENERATE',
      'VAULT_ACTIVITY', 'VAULT_SECURITY_GET', 'VAULT_SECURITY_SET',
      'VAULT_ENABLE_PROTECTION', 'VAULT_DISABLE_PROTECTION',
      'EXPORT_PROFILE_JSON', 'EXPORT_PROFILES_JSON', 'PREVIEW_PROFILE_IMPORT',
      'IMPORT_PROFILE_JSON', 'IMPORT_PROFILES_JSON',
      'LIST_APPLICATIONS', 'CREATE_APPLICATION', 'UPDATE_APPLICATION', 'DELETE_APPLICATION',
      'EXPORT_APPLICATION_JSON', 'EXPORT_APPLICATIONS_JSON',
      'PREVIEW_APPLICATION_IMPORT', 'IMPORT_APPLICATIONS_JSON',
    ];
    if (vaultActions.includes(action)) {
      respondWith(handleVaultAction(action, message.payload), sendResponse);
      return true;
    }

    return false;
  },
);

async function handleVaultAction(action: string, payload: any): Promise<any> {
  // Single authority check: an expired inactivity deadline locks before any
  // vault operation runs (deferred while another operation is in flight).
  // Exception: an explicit VAULT_SECURITY_SET is applied first — disabling
  // security (or changing its duration) is a deliberate user action right
  // now and must not be pre-empted by a stale deadline. The finally-block
  // enforces afterwards with the new settings in place. Disabling never
  // unlocks: if the vault was already locked it stays locked.
  if (action !== 'VAULT_SECURITY_SET') {
    await enforceAutoLock();
  }
  opInProgress++;
  try {
    switch (action) {
      case 'VAULT_STATE': {
        await ensureVaultReady();
        const initState = await repo.getInitState();
        const sec = await getSecuritySettings();
        const session = await getSessionAutoLock();
        return {
          status: 'ok',
          initialized: initState === 'initialized',
          unlocked: repo.isUnlocked(),
          lockState: repo.getLockState(),
          mode: sec.enabled ? 'protected' : 'convenience',
          securityEnabled: sec.enabled,
          autoLockEnabled: sec.autoLockEnabled,
          autoLockMinutes: sec.minutes,
          autoLockDeadline: session?.deadline ?? null,
          lastActivityAt: session?.lastActivityAt ?? null,
        };
      }
      case 'VAULT_UNLOCK': {
        const passphrase = String(payload?.passphrase ?? '');
        const settings = await getSecuritySettings();
        if (!settings.enabled) {
          // Convenience Mode: no passphrase needed once the device wrap exists.
          await ensureVaultReady();
          if (!repo.isUnlocked()) {
            if (!passphrase) throw new Error('Passphrase is required once to migrate this vault');
            // Legacy password-only vault: unlock with the passphrase, then
            // wrap the data key for Convenience Mode so this is the LAST prompt.
            await repo.initialize(passphrase);
            await repo.enableConvenienceMode();
          }
        } else {
          if (!passphrase) throw new Error('Passphrase is required');
          await repo.initialize(passphrase);
        }
        resetVaultReady();
        await broadcastLockState(true, null);
        await touchActivity();
        return { status: 'ok', lockState: repo.getLockState() };
      }
      case 'VAULT_LOCK': {
        const settings = await getSecuritySettings();
        if (!settings.enabled) {
          // Convenience Mode: the vault is meant to stay available; never lock.
          return { status: 'ok', lockState: repo.getLockState(), skipped: true };
        }
        await lockNow('manual');
        return { status: 'ok', lockState: repo.getLockState() };
      }
      case 'VAULT_ACTIVITY':
        await touchActivity();
        return { status: 'ok' };
      case 'VAULT_SECURITY_GET': {
        const sec = await getSecuritySettings();
        const session = await getSessionAutoLock();
        return {
          status: 'ok',
          enabled: sec.enabled,
          autoLockEnabled: sec.autoLockEnabled,
          minutes: sec.minutes,
          unlocked: repo.isUnlocked(),
          deadline: session?.deadline ?? null,
          lastActivityAt: session?.lastActivityAt ?? null,
        };
      }
      case 'VAULT_SECURITY_SET': {
        const cur = await getSecuritySettings();
        if (payload?.enabled === true && !cur.enabled) {
          // Enabling protection needs the master passphrase (VAULT_ENABLE_PROTECTION).
          throw new Error('Enable Protected Mode with your master passphrase');
        }
        const enabled = payload?.enabled !== undefined ? !!payload.enabled : cur.enabled;
        if (enabled === false && cur.enabled) {
          // Turning protection off must also drop the password wrap.
          if (repo.isUnlocked()) await repo.enableConvenienceMode();
        }
        const autoLockEnabled =
          payload?.autoLockEnabled !== undefined ? !!payload.autoLockEnabled : cur.autoLockEnabled;
        const minutes = ALLOWED_MINUTES.includes(payload?.autoLockMinutes) ? payload.autoLockMinutes : cur.minutes;
        await chrome.storage.local.set({
          [SEC_ENABLED_KEY]: enabled,
          [SEC_AUTO_ENABLED_KEY]: autoLockEnabled,
          [SEC_MINUTES_KEY]: minutes,
        });
        let deadline: number | null = null;
        if (!enabled || !autoLockEnabled) {
          // Invalidate the previous deadline and clear the alarm. Turning a
          // setting off never unlocks (or locks) the vault itself.
          await chrome.storage.session.remove(SEC_SESSION_KEY);
          await scheduleAutoLockAlarm(null);
        } else if (repo.isUnlocked()) {
          // The settings change itself is user activity *now*: anchor the
          // deadline at the current time, never at a stale last-activity
          // timestamp (which could put the deadline in the past and lock
          // the vault the instant the user changes duration).
          const anchor = Date.now();
          deadline = anchor + minutes * 60000;
          await chrome.storage.session.set({ [SEC_SESSION_KEY]: { lastActivityAt: anchor, deadline } satisfies SessionAutoLock });
          await scheduleAutoLockAlarm(deadline);
        }
        return { status: 'ok', enabled, autoLockEnabled, minutes, deadline };
      }
      case 'LIST_PROFILES': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        const records = await repo.list();
        return {
          status: 'ok',
          profiles: records.map((r: any) => ({
            id: r.id,
            label: r.label,
            fullName: r.data?.personal?.fullName || r.label || '',
            mobile: r.data?.personal?.phone || '',
          })),
        };
      }
      case 'GET_PROFILE': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        const profile = await repo.read(String(payload?.id ?? ''));
        return { status: 'ok', profile };
      }
      case 'CREATE_PROFILE': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        const id = await repo.create(String(payload?.label ?? 'Profile'), payload?.data ?? {});
        return { status: 'ok', id };
      }
      case 'UPDATE_PROFILE': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        await repo.update(String(payload?.id ?? ''), payload?.data ?? {}, {
          label: typeof payload?.label === 'string' ? payload.label : undefined,
        });
        return { status: 'ok' };
      }
      case 'DELETE_PROFILE': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        await repo.delete(String(payload?.id ?? ''));
        return { status: 'ok' };
      }
      case 'EXPORT_PROFILE_JSON': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        // WARNING: decrypted plaintext JSON (contains PII) — the UI must warn.
        const json = await repo.exportProfileJson(String(payload?.id ?? ''));
        return { status: 'ok', json };
      }
      case 'EXPORT_PROFILES_JSON': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        const id = String(payload?.id ?? '');
        const json = id ? await repo.exportProfileJson(id) : await repo.exportProfilesJson();
        return { status: 'ok', json };
      }
      case 'PREVIEW_PROFILE_IMPORT': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        const json = String(payload?.json ?? '');
        if (!json) throw new Error('Profile JSON is required');
        return { status: 'ok', preview: await repo.previewProfilesJson(json) };
      }
      case 'IMPORT_PROFILE_JSON': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        const json = String(payload?.json ?? '');
        if (!json) throw new Error('Profile JSON is required');
        const id = await repo.importProfileJson(json);
        return { status: 'ok', id };
      }
      case 'IMPORT_PROFILES_JSON': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        const json = String(payload?.json ?? '');
        if (!json) throw new Error('Profile JSON is required');
        const strategy = payload?.strategy === 'copy' ? 'copy' : 'skip';
        return { status: 'ok', report: await repo.importProfilesJson(json, strategy) };
      }
      case 'LIST_APPLICATIONS': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        return { status: 'ok', applications: await repo.listApplications() };
      }
      case 'CREATE_APPLICATION': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        const application = await repo.createApplication(payload?.application ?? {});
        return { status: 'ok', application };
      }
      case 'UPDATE_APPLICATION': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        const application = await repo.updateApplication(
          String(payload?.id ?? ''),
          payload?.patch ?? {},
        );
        return { status: 'ok', application };
      }
      case 'DELETE_APPLICATION': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        await repo.deleteApplication(String(payload?.id ?? ''));
        return { status: 'ok' };
      }
      case 'EXPORT_APPLICATION_JSON': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        // WARNING: decrypted plaintext JSON (contains PII) — the UI must warn.
        return { status: 'ok', json: await repo.exportApplicationJson(String(payload?.id ?? '')) };
      }
      case 'EXPORT_APPLICATIONS_JSON': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        const id = String(payload?.id ?? '');
        const json = id ? await repo.exportApplicationJson(id) : await repo.exportApplicationsJson();
        return { status: 'ok', json };
      }
      case 'PREVIEW_APPLICATION_IMPORT': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        const json = String(payload?.json ?? '');
        if (!json) throw new Error('Application JSON is required');
        return { status: 'ok', preview: await repo.previewApplicationsJson(json) };
      }
      case 'IMPORT_APPLICATIONS_JSON': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        const json = String(payload?.json ?? '');
        if (!json) throw new Error('Application JSON is required');
        const strategy = payload?.strategy === 'copy' ? 'copy' : 'skip';
        return { status: 'ok', report: await repo.importApplicationsJson(json, strategy) };
      }
      case 'ADD_DOCUMENT': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        const contentBase64 = String(payload?.contentBase64 ?? '');
        if (!contentBase64) throw new Error('Document content is required');
        await repo.addDocument(
          String(payload?.profileId ?? ''),
          String(payload?.name ?? 'Document'),
          (payload?.type ?? 'OTHER') as any,
          contentBase64,
        );
        return { status: 'ok' };
      }
      case 'DELETE_DOCUMENT': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        await repo.deleteDocumentByIndex(String(payload?.profileId ?? ''), Number(payload?.index ?? -1));
        return { status: 'ok' };
      }
      case 'SUPPORTED_SITES': {
        const seen = new Set<any>();
        const sites = getAllAdapters()
          .filter((a: any) => (seen.has(a) ? false : (seen.add(a), true)))
          .map((a: any) => ({
            domains: a.getDomains(),
            status: a.getSupportStatus(),
            version: a.getVersion(),
            capabilities: a.getCapabilities(),
          }));
        return { status: 'ok', sites };
      }
      case 'ROTATE_KEY': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        const newPassphrase = String(payload?.newPassphrase ?? '');
        if (!newPassphrase) throw new Error('New passphrase is required');
        await repo.rotateKey(newPassphrase);
        return { status: 'ok' };
      }
      case 'EXPORT_BACKUP': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        const manifest = await exportBackup(repo, String(payload?.passphrase ?? ''));
        return { status: 'ok', manifestJson: JSON.stringify(manifest, null, 2) };
      }
      case 'RESTORE_BACKUP': {
        const manifest = payload?.manifest;
        const passphrase = String(payload?.passphrase ?? '');
        if (!manifest || !passphrase) throw new Error('Backup manifest and passphrase are required');
        if (!repo.isUnlocked()) await repo.initialize(passphrase);
        const result = await restoreBackup(manifest, passphrase, repo);
        return { status: 'ok', restored: result.profiles, restoredApplications: result.applications };
      }
      case 'RECOVERY_REGENERATE': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        const material = await repo.regenerateRecoveryKey();
        // Copy shares out first — clearRecoveryMaterial() zeroizes the
        // in-memory material (including this object reference).
        const copy = {
          share1: material.share1,
          share2: material.share2,
          share3: material.share3,
          generatedAt: material.generatedAt,
        };
        repo.clearRecoveryMaterial();
        return { status: 'ok', material: copy };
      }
      case 'VAULT_ENABLE_PROTECTION': {
        if (!repo.isUnlocked()) throw new Error('Unlock the vault before enabling Protected Mode');
        const passphrase = String(payload?.passphrase ?? '');
        if (passphrase.length < 8) throw new Error('Master passphrase must be at least 8 characters');
        await repo.enablePasswordProtection(passphrase);
        await chrome.storage.local.set({ [SEC_ENABLED_KEY]: true });
        resetVaultReady();
        if ((await getSecuritySettings()).autoLockEnabled && repo.isUnlocked()) await touchActivity();
        await broadcastLockState(true, null);
        return { status: 'ok', mode: 'protected' };
      }
      case 'VAULT_DISABLE_PROTECTION': {
        if (!repo.isUnlocked()) throw new Error('Unlock the vault before changing security mode');
        await repo.enableConvenienceMode();
        await chrome.storage.local.set({ [SEC_ENABLED_KEY]: false });
        await chrome.storage.session.remove(SEC_SESSION_KEY);
        await scheduleAutoLockAlarm(null);
        resetVaultReady();
        await broadcastLockState(true, null);
        return { status: 'ok', mode: 'convenience' };
      }
      default:
        return { status: 'error', message: `Unknown action ${action}` };
    }
  } catch (e) {
    const err = e as Error;
    return { status: 'error', error: err.name, message: err.message };
  } finally {
    opInProgress--;
    // A lock deferred during this operation applies now that it finished.
    // Never let auto-lock bookkeeping turn a completed operation into a
    // rejected message (the caller would receive no response at all).
    try {
      await enforceAutoLock();
    } catch (e) {
      console.error('Auto-lock enforcement failed after operation:', e);
    }
  }
}

/**
 * Flatten the nested canonical ProfileData into the flat key shape the
 * fill-plan engine looks up by canonical field name. Education/experience
 * use their first record (multi-record filling is a known limitation).
 */
function flattenProfile(data: ProfileData): Record<string, any> {
  const edu: any = data.education?.[0] ?? {};
  const exp: any = data.experience?.[0] ?? {};
  const LEVEL_HINTS: Record<string, RegExp> = {
    SSC: /(^|\b)(s\.?s\.?c|secondary)(\b|$)/i,
    HSC: /(^|\b)(h\.?s\.?c|higher secondary)(\b|$)/i,
    Graduation: /(bachelor|honou?rs|b\.?\s*sc|b\.?\s*a\.?|graduat)/i,
    Masters: /(master|m\.?\s*sc|m\.?\s*a\.?|mba)/i,
  };
  // Older/imported records may have no `level`; fall back to the exam name so
  // SSC/HSC/Graduation/Masters rows still resolve.
  const byLevel = (level: string): any =>
    data.education?.find((e: any) => e.level === level) ??
    data.education?.find((e: any) => LEVEL_HINTS[level]?.test(`${e.exam || ''} ${e.title || ''}`)) ??
    {};
  const ssc = byLevel('SSC');
  const hsc = byLevel('HSC');
  const gra = byLevel('Graduation');
  const mas = byLevel('Masters');
  return {
    // User-defined custom fields (e.g. professionalSummary from CV import) are
    // available for matching, but canonical profile values below win on overlap.
    ...(data.customFields ?? {}),
    ...(data.personal ?? {}),
    // Canonical fill-plan key for the phone number is 'mobile'.
    mobile: (data.personal as any)?.phone ?? (data.personal as any)?.mobile ?? '',
    ...(data.identity ?? {}),
    // The canonical alias for passport is 'passport'; the schema stores passportNo.
    passport: data.identity?.passportNo ?? '',
    presentAddress: data.address?.presentAddress ?? {},
    permanentAddress: data.address?.permanentAddress ?? {},
    division: data.address?.presentAddress?.division ?? '',
    district: data.address?.presentAddress?.district ?? '',
    upazila: data.address?.presentAddress?.upazila ?? '',
    post: data.address?.presentAddress?.post ?? '',
    careOf: data.address?.presentAddress?.careOf ?? '',
    postcode: data.address?.presentAddress?.postcode ?? '',
    presentLine: data.address?.presentAddress?.line1 ?? '',
    presentCareOf: data.address?.presentAddress?.careOf ?? '',
    presentDivision: data.address?.presentAddress?.division ?? '',
    presentDistrict: data.address?.presentAddress?.district ?? '',
    presentUpazila: data.address?.presentAddress?.upazila ?? '',
    presentPost: data.address?.presentAddress?.post ?? '',
    presentPostcode: data.address?.presentAddress?.postcode ?? '',
    permanentLine: data.address?.permanentAddress?.line1 ?? '',
    permanentCareOf: data.address?.permanentAddress?.careOf ?? '',
    permanentDivision: data.address?.permanentAddress?.division ?? '',
    permanentDistrict: data.address?.permanentAddress?.district ?? '',
    permanentUpazila: data.address?.permanentAddress?.upazila ?? '',
    permanentPost: data.address?.permanentAddress?.post ?? '',
    permanentPostcode: data.address?.permanentAddress?.postcode ?? '',
    skills: (data.skills ?? []).join(', '),
    educationRecords: data.education ?? [],
    experienceRecords: data.experience ?? [],
    exam: edu.exam ?? '',
    result: edu.result ?? '',
    year: edu.year ?? '',
    roll: edu.roll ?? '',
    registration: edu.registration ?? '',
    organization: edu.organization ?? exp.company ?? '',
    title: exp.title ?? '',
    from: exp.from ?? '',
    to: exp.to ?? '',
    responsibilities: exp.responsibilities ?? '',
    reference: exp.reference ?? '',
    // Structured Teletalk education levels
    sscExam: ssc.exam ?? '', sscRoll: ssc.roll ?? '', sscGroup: ssc.group ?? '', sscGroupOther: ssc.groupOther ?? '',
    sscBoard: ssc.board ?? '', sscBoardOther: ssc.boardOther ?? '', sscResultType: ssc.resultType ?? '',
    sscResult: ssc.result ?? '', sscYear: ssc.year ?? '',
    hscExam: hsc.exam ?? '', hscRoll: hsc.roll ?? '', hscGroup: hsc.group ?? '', hscGroupOther: hsc.groupOther ?? '',
    hscBoard: hsc.board ?? '', hscBoardOther: hsc.boardOther ?? '', hscResultType: hsc.resultType ?? '',
    hscResult: hsc.result ?? '', hscYear: hsc.year ?? '',
    graExam: gra.exam ?? '', graInstitute: gra.institute ?? gra.organization ?? '', graSubject: gra.subject ?? '',
    graResultType: gra.resultType ?? '', graResult: gra.result ?? '', graYear: gra.year ?? '', graDuration: gra.duration ?? '',
    masExam: mas.exam ?? '', masInstitute: mas.institute ?? mas.organization ?? '', masSubject: mas.subject ?? '',
    masResultType: mas.resultType ?? '', masResult: mas.result ?? '', masYear: mas.year ?? '', masDuration: mas.duration ?? '',
    bachelor: gra.exam || gra.institute ? 'Yes' : '',
    master: mas.exam || mas.institute ? 'Yes' : '',
    hasNid: data.identity?.nid ? 'Yes' : '',
    hasBirthRegNo: data.identity?.birthRegNo ? 'Yes' : '',
    hasPassport: data.identity?.passportNo ? 'Yes' : '',
    hasMasters: mas.exam || mas.institute || mas.subject ? 'Yes' : 'No',
    hasExperience: (data.experience?.length ?? 0) > 0 ? 'Yes' : 'No',
    hasProgrammingSkills: (data.skills?.length ?? 0) > 0 ? 'Yes' : 'No',
    experienceComputer: data.customFields?.experienceComputer ?? '',
    experienceSatlipi: data.customFields?.experienceSatlipi ?? '',
  };
}

async function handleInjectAndInspect(tabId: number): Promise<any> {
  try {
    let results;
    try {
      results = await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        files: ['assets/content.js'],
        world: 'ISOLATED',
      });
    } catch {
      // A cross-origin frame without host permission can make the all-frames
      // call fail. Fall back to the top frame instead of failing inspection.
      results = await chrome.scripting.executeScript({
        target: { tabId },
        files: ['assets/content.js'],
        world: 'ISOLATED',
      });
    }
    const frameIds = Array.from(
      new Set(results.map((r) => r.frameId).filter((id): id is number => typeof id === 'number')),
    );

    const collect = async () => {
      const responses = await Promise.all(
        frameIds.map(async (frameId) => {
          try {
            const response = await chrome.tabs.sendMessage(tabId, { action: 'INSPECT_PAGE' }, { frameId });
            return { frameId, response };
          } catch {
            return { frameId, response: null };
          }
        }),
      );
      const fields = responses.flatMap(({ frameId, response }) =>
        (response?.fields ?? []).map((field: any) => ({ ...field, frameId })),
      );
      const frameErrors = responses.filter((r) => !r.response).map((r) => r.frameId);
      return { fields, frameErrors };
    };

    let collected = await collect();
    if (collected.fields.length === 0) {
      // Single-page apps often render the form a moment after load.
      await new Promise((resolve) => setTimeout(resolve, 500));
      collected = await collect();
    }
    return {
      status: 'inspected',
      fields: collected.fields,
      frameCount: frameIds.length,
      frameErrors: collected.frameErrors,
    };
  } catch (error) {
    console.error('Injection or inspection failed:', error);
    return { status: 'error', message: String(error) };
  }
}

async function handleGetFillPlan(
  payload: { fieldDescriptors: any[]; profile?: any; profileId?: string; domain?: string; overrides?: Record<string, string> },
): Promise<any> {
  try {
    await enforceAutoLock();

    // Resolve profile values inside the worker so decrypted profile data
    // does not round-trip through extension pages.
    let profile: any = payload.profile || {};
    let customFieldKeys: string[] = [];
    let recordCounts = { education: 0, experience: 0 };
    if (payload.profileId) {
      if (!repo.isUnlocked()) throw new Error('Vault is locked');
      const record = await repo.read(payload.profileId);
      profile = flattenProfile(record.data);
      customFieldKeys = Object.keys(record.data.customFields || {});
      recordCounts = {
        education: record.data.education?.length ?? 0,
        experience: record.data.experience?.length ?? 0,
      };
    }

    const domain = payload.domain || '';
    const savedMappings = await loadDomainMappings(domain);
    const overrides: Record<string, string> = { ...savedMappings, ...(payload.overrides || {}) };
    const adapter = getAdapterForDomain(domain) || null;
    const matchResults = matchAllFields(payload.fieldDescriptors);

    const entries: any[] = [];
    const unmatchedFields: any[] = [];
    const excludedFields: Array<{ label: string; type: string; reason: string }> = [];

    for (const result of matchResults) {
      const descriptor = result.fieldDescriptor;
      if (isHardSkipField(descriptor)) {
        excludedFields.push({
          label: descriptor.label || descriptor.placeholder || descriptor.type,
          type: descriptor.type,
          reason: 'unsupported',
        });
        continue;
      }

      let candidates = result.candidates;
      const override = overrides[fieldSignature(descriptor)];
      if (override) {
        candidates = [{ canonical: override, alias: override, confidence: 0.95, source: 'user' as const }];
      } else {
        // The Teletalk adapter knows real form names even when the generic
        // matcher found nothing, so give it a chance on empty results too.
        if (adapter && candidates.length === 0) {
          const adapted = adapter.enhanceMatchCandidate(
            { canonical: '', alias: '', confidence: 0, source: 'unknown' },
            profile,
            descriptor,
          );
          if (adapted.canonical) candidates = [adapted];
        }
        if (candidates.length === 0 && customFieldKeys.length > 0) {
          const custom = findCustomFieldCandidate(descriptor, customFieldKeys, profile);
          if (custom) candidates = [custom];
        }
      }

      if (candidates.length === 0) {
        unmatchedFields.push(descriptor);
        continue;
      }

      const enhanced = adapter
        ? candidates.map((c: any) => adapter.enhanceMatchCandidate(c, profile, descriptor))
        : candidates;
      const plan = generateFillPlan({ ...result, candidates: enhanced }, profile);
      if (plan.length === 0 && enhanced.length > 0) {
        // The field was recognized but no plan entry could be produced (no
        // saved value, or too little confidence). Report it explicitly.
        const candidate = enhanced[0];
        const lowConfidence = candidate.confidence < 0.6;
        entries.push({
          canonical: candidate.canonical,
          label: getLabel(candidate.canonical),
          value: '',
          status: 'Skipped',
          reason: lowConfidence ? 'Low confidence - field not filled' : 'No saved value in this profile',
          reasonCode: lowConfidence ? 'low-confidence' : 'no-profile-value',
          mask: isSensitiveCanonical(candidate.canonical),
          confidence: candidate.confidence,
          descriptor,
        });
      }
      for (const entry of plan) {
        if (adapter?.normalizeFillValue) {
          entry.value = adapter.normalizeFillValue(descriptor, entry.canonical, entry.value);
        }
        entries.push({ ...entry, descriptor });
      }
    }

    const action = determineFillAction(entries as any);
    const detectedCount = payload.fieldDescriptors.length;
    const availableCanonicals = Object.keys(profile)
      .filter((key) => !key.startsWith('__') && typeof profile[key] === 'string' && profile[key])
      .sort();
    if (profile.presentAddress && Object.keys(profile.presentAddress).length) availableCanonicals.push('presentAddress');
    if (profile.permanentAddress && Object.keys(profile.permanentAddress).length) availableCanonicals.push('permanentAddress');

    await touchActivity();
    return {
      status: 'fill-plan-generated',
      fillPlan: entries,
      action,
      detectedCount,
      matchedCount: detectedCount - unmatchedFields.length - excludedFields.length,
      unmatchedCount: unmatchedFields.length,
      excludedCount: excludedFields.length,
      unmatchedFields,
      excludedFields,
      availableCanonicals: [...new Set(availableCanonicals)].sort(),
      savedMappingCount: Object.keys(savedMappings).length,
      recordCounts,
    };
  } catch (e) {
    console.error('Failed to generate fill plan:', e);
    return { status: 'error', message: (e as Error).message };
  }
}

/**
 * Last-resort automatic mapping for unfamiliar labels: compare the field's
 * own signals with the user's custom-field keys. Only a real overlap is
 * accepted, and medium scores stay in "Needs review".
 */
function findCustomFieldCandidate(
  descriptor: any,
  customKeys: string[],
  profile: Record<string, any>,
): { canonical: string; alias: string; confidence: number; source: 'custom' } | null {
  const signals = [descriptor.label, descriptor.name, descriptor.domId, descriptor.placeholder]
    .filter((value: unknown): value is string => typeof value === 'string' && value.trim().length > 0)
    .map((value: string) => normalizeLabel(value));
  if (!signals.length) return null;

  let best: { key: string; score: number } | null = null;
  for (const key of customKeys) {
    if (!key || key.startsWith('__')) continue;
    if (typeof profile[key] !== 'string' || !profile[key]) continue;
    const normalizedKey = normalizeLabel(humanizeFieldName(key));
    if (normalizedKey.length < 3) continue;
    const keyTokens = new Set(normalizedKey.split(/\s+/));
    let score = 0;
    for (const signal of signals) {
      if (signal === normalizedKey) score = Math.max(score, 1);
      else if (signal.includes(normalizedKey) || normalizedKey.includes(signal)) score = Math.max(score, 0.8);
      else {
        const overlap = signal.split(/\s+/).filter((token) => keyTokens.has(token)).length;
        if (overlap > 0) score = Math.max(score, overlap / Math.max(1, keyTokens.size));
      }
    }
    if (score >= 0.5 && (!best || score > best.score)) best = { key, score };
  }
  if (!best) return null;
  return {
    canonical: best.key,
    alias: best.key,
    confidence: best.score >= 0.9 ? 0.8 : 0.6,
    source: 'custom',
  };
}

async function handleExecuteFillApproved(
  tabId: number,
  payload: { fillPlan: any; confirmedIds: string; profileId?: string },
): Promise<any> {
  try {
    await enforceAutoLock();
    let profileData: Record<string, any> = {};
    if (repo.isUnlocked()) {
      const record = payload.profileId
        ? await repo.read(payload.profileId)
        : await repo.getCurrent();
      if (record) profileData = flattenProfile(record.data);
    }

    const enhancedFillPlan = enhanceFillPlanWithProfile(payload.fillPlan, profileData);

    // Fields carry the frame they were detected in. Fill each frame separately
    // and aggregate partial results instead of failing the whole page.
    const byFrame = new Map<number, any[]>();
    for (const entry of enhancedFillPlan) {
      const frameId = Number(entry.descriptor?.frameId ?? 0);
      const list = byFrame.get(frameId) || [];
      list.push(entry);
      byFrame.set(frameId, list);
    }

    const totals = { filled: 0, needsReview: 0, skipped: 0, total: 0, failed: 0 };
    const frameErrors: Array<{ frameId: number; message: string }> = [];
    const failures: Array<{ id: string; reason: string; frameId: number }> = [];
    for (const [frameId, entries] of byFrame) {
      try {
        const send = () =>
          chrome.tabs.sendMessage(
            tabId,
            {
              action: 'EXECUTE_FILL_APPROVED',
              payload: { fillPlan: entries, confirmedIds: frameId === 0 ? payload.confirmedIds : '' },
            },
            { frameId },
          );
        let response;
        try {
          response = await send();
        } catch (frameError) {
          if (frameId !== 0) throw frameError;
          // The page may have navigated between inspection and filling.
          await chrome.scripting.executeScript({
            target: { tabId },
            files: ['assets/content.js'],
            world: 'ISOLATED',
          });
          response = await send();
        }
        if (response?.status === 'error') throw new Error(response.message || 'Fill failed');
        totals.filled += Number(response?.filled ?? 0);
        totals.needsReview += Number(response?.needsReview ?? 0);
        totals.skipped += Number(response?.skipped ?? 0);
        totals.failed += Number(response?.failed ?? 0);
        totals.total += entries.length;
        for (const failure of response?.failures ?? []) {
          failures.push({ ...failure, frameId });
        }
      } catch (frameError) {
        frameErrors.push({ frameId, message: (frameError as Error).message });
      }
    }

    await touchActivity();
    return { status: 'fill-completed', ...totals, failures, frameErrors };
  } catch (e) {
    console.error('Failed to execute fill:', e);
    return { status: 'error', message: (e as Error).message };
  }
}

/** enrichFillPlanWithProfile walks the fill plan and injects profile values.
 *  Confirmed entries get the profile value directly.
 *  Needs review entries keep their status (require user approval).
 *  Skipped entries are left unchanged.
 */
function enhanceFillPlanWithProfile(
  fillPlan: ReadonlyArray<{
    status: 'Confirmed' | 'Needs review' | 'Skipped';
    descriptor?: any;
    value?: string;
    canonical?: string;
  }>,
  profileData: any,
): ReadonlyArray<{
  status: 'Confirmed' | 'Needs review' | 'Skipped';
  descriptor?: any;
  value?: string;
  canonical?: string;
}> {
    const result = fillPlan.map((entry) => {
      if (entry.status !== 'Confirmed' || !entry.descriptor || !entry.canonical) {
        return entry;
      }
      const profileValue = profileData?.[entry.canonical as keyof any];
      // Only plain-string profile values may replace the planned value.
      // Object values (e.g. presentAddress segments) would otherwise become
      // "[object Object]" — the fill plan already joined them correctly.
      const stringValue = typeof profileValue === 'string' ? profileValue : '';
      // The plan value is already normalized for the target field (option value,
      // local phone format, date format). Never clobber it with the raw profile
      // value; use the profile only when the plan has no value.
      const finalValue = entry.value || stringValue;
      return { ...entry, value: finalValue };
    });
    return result;
  }
