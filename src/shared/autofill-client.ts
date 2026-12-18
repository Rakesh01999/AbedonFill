/**
 * Shared extension-page client for the AbedonFill service worker.
 *
 * All vault/profile operations are mediated by the background service
 * worker (which owns the single unlocked ProfilesRepository instance),
 * following the reference project's background-as-store pattern while
 * keeping the primary project's encrypted IndexedDB vault. Extension
 * pages never instantiate ProfilesRepository directly.
 */
import type { JobApplicationRecord } from '@/core/vault/canonical-schema';
import type {
  ImportConflictStrategy,
  ImportPreview,
  ImportReport,
} from '@/core/transfer/report';

export type { JobApplicationRecord, ImportConflictStrategy, ImportPreview, ImportReport };

export interface VaultState {
  initialized: boolean;
  unlocked: boolean;
  lockState: 'locked' | 'unlocked';
  mode?: 'convenience' | 'protected';
  securityEnabled?: boolean;
  autoLockMinutes?: number;
  autoLockDeadline?: number | null;
  lastActivityAt?: number | null;
}

export interface SecuritySettings {
  enabled: boolean;
  autoLockEnabled: boolean;
  minutes: number;
  unlocked: boolean;
  deadline: number | null;
  lastActivityAt: number | null;
}

export async function getSecuritySettings(): Promise<SecuritySettings> {
  const r = await send('VAULT_SECURITY_GET');
  return {
    enabled: !!r.enabled,
    autoLockEnabled: !!r.autoLockEnabled,
    minutes: Number(r.minutes ?? 10),
    unlocked: !!r.unlocked,
    deadline: r.deadline ?? null,
    lastActivityAt: r.lastActivityAt ?? null,
  };
}

export async function setSecuritySettings(patch: {
  enabled?: boolean;
  autoLockEnabled?: boolean;
  autoLockMinutes?: number;
}): Promise<SecuritySettings> {
  const payload: Record<string, unknown> = {};
  if (patch.enabled !== undefined) payload.enabled = patch.enabled;
  if (patch.autoLockEnabled !== undefined) payload.autoLockEnabled = patch.autoLockEnabled;
  if (patch.autoLockMinutes !== undefined) payload.autoLockMinutes = patch.autoLockMinutes;
  const r = await send('VAULT_SECURITY_SET', payload);
  return {
    enabled: !!r.enabled,
    autoLockEnabled: !!r.autoLockEnabled,
    minutes: Number(r.minutes ?? 10),
    unlocked: true,
    deadline: r.deadline ?? null,
    lastActivityAt: null,
  };
}

let lastActivitySent = 0;

/** Report meaningful user activity to the worker (throttled to 15s per page). */
export function reportActivity(): void {
  const now = Date.now();
  if (now - lastActivitySent < 15000) return;
  lastActivitySent = now;
  chrome.runtime.sendMessage({ action: 'VAULT_ACTIVITY' }).catch(() => undefined);
}

/** Start reporting pointer/keyboard/input activity; returns a cleanup fn. */
export function startActivityTracking(): () => void {
  const handler = () => reportActivity();
  window.addEventListener('pointerdown', handler);
  window.addEventListener('keydown', handler);
  window.addEventListener('input', handler);
  return () => {
    window.removeEventListener('pointerdown', handler);
    window.removeEventListener('keydown', handler);
    window.removeEventListener('input', handler);
  };
}

/** Subscribe to vault lock/unlock broadcasts (session storage). */
export function onVaultLockBroadcast(
  cb: (unlocked: boolean, reason: string | null) => void,
): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
    const change = changes.vaultLockBroadcast;
    if (change?.newValue) {
      cb(!!change.newValue.unlocked, (change.newValue.reason as string | null) ?? null);
    }
  };
  chrome.storage.session.onChanged.addListener(listener);
  return () => chrome.storage.session.onChanged.removeListener(listener);
}

export interface ProfileSummary {
  id: string;
  label: string;
  fullName: string;
  mobile: string;
}

export interface BackgroundResponse {
  status: string;
  message?: string;
  error?: string;
  [key: string]: unknown;
}

async function send(type: string, payload?: unknown): Promise<any> {
  const response = await chrome.runtime.sendMessage({ action: type, payload });
  if (!response) {
    // The worker returned nothing (it crashed, was reloaded, or did not know
    // this action). Say what to do instead of only "<ACTION> failed".
    throw new Error(`${type} failed: no response from the background service worker. Reload the extension and try again.`);
  }
  if (response.status === 'error') {
    throw new Error(response.message || response.error || `${type} failed`);
  }
  return response;
}

export async function getVaultState(): Promise<VaultState> {
  const r = await send('VAULT_STATE');
  return { initialized: !!r.initialized, unlocked: !!r.unlocked, lockState: r.lockState };
}

/** Create the vault on first use, or unlock it. Throws on wrong passphrase. */
export async function unlockVault(passphrase: string): Promise<void> {
  await send('VAULT_UNLOCK', { passphrase });
}

export async function lockVault(): Promise<void> {
  await send('VAULT_LOCK');
}

export async function listProfileSummaries(): Promise<ProfileSummary[]> {
  const r = await send('LIST_PROFILES');
  return (r.profiles ?? []) as ProfileSummary[];
}

export async function getProfile(id: string): Promise<any> {
  const r = await send('GET_PROFILE', { id });
  return r.profile;
}

export async function createProfile(label: string, data: any): Promise<string> {
  const r = await send('CREATE_PROFILE', { label, data });
  return r.id as string;
}

export async function updateProfile(id: string, data: any, label?: string): Promise<void> {
  await send('UPDATE_PROFILE', { id, data, label });
}

export async function deleteProfile(id: string): Promise<void> {
  await send('DELETE_PROFILE', { id });
}

/** Export one profile as decrypted plaintext JSON. Contains PII — warn the user. */
export async function exportProfileJson(id: string): Promise<string> {
  const r = await send('EXPORT_PROFILE_JSON', { id });
  return String(r.json ?? '');
}

/** Export one profile (id) or every profile as a versioned envelope. */
export async function exportProfilesJson(id?: string): Promise<string> {
  const r = await send('EXPORT_PROFILES_JSON', id ? { id } : {});
  return String(r.json ?? '');
}

/** Validate profile JSON without writing anything. */
export async function previewProfileImport(json: string): Promise<ImportPreview> {
  const r = await send('PREVIEW_PROFILE_IMPORT', { json });
  return r.preview as ImportPreview;
}

/** Import one profile (legacy single-record API). Returns the new profile id. */
export async function importProfileJson(json: string): Promise<string> {
  const r = await send('IMPORT_PROFILE_JSON', { json });
  return String(r.id ?? '');
}

/** Import profiles from JSON. Never overwrites; 'copy' imports duplicates
 *  under fresh ids instead of skipping them. */
export async function importProfilesJson(
  json: string,
  strategy: ImportConflictStrategy = 'skip',
): Promise<ImportReport> {
  const r = await send('IMPORT_PROFILES_JSON', { json, strategy });
  return r.report as ImportReport;
}

/* ---------- job application tracker ---------- */

export async function listApplications(): Promise<JobApplicationRecord[]> {
  const r = await send('LIST_APPLICATIONS');
  return (r.applications ?? []) as JobApplicationRecord[];
}

export async function createApplication(
  application: Partial<JobApplicationRecord>,
): Promise<JobApplicationRecord> {
  const r = await send('CREATE_APPLICATION', { application });
  return r.application as JobApplicationRecord;
}

export async function updateApplication(
  id: string,
  patch: Partial<JobApplicationRecord>,
): Promise<JobApplicationRecord> {
  const r = await send('UPDATE_APPLICATION', { id, patch });
  return r.application as JobApplicationRecord;
}

export async function deleteApplication(id: string): Promise<void> {
  await send('DELETE_APPLICATION', { id });
}

/** Export one application (id) or the whole tracker as plaintext JSON.
 *  Contains PII — the caller must warn the user. */
export async function exportApplicationsJson(id?: string): Promise<string> {
  const r = await send('EXPORT_APPLICATIONS_JSON', id ? { id } : {});
  return String(r.json ?? '');
}

/** Export a single application by id. */
export async function exportApplicationJson(id: string): Promise<string> {
  const r = await send('EXPORT_APPLICATION_JSON', { id });
  return String(r.json ?? '');
}

/** Validate tracker JSON without writing anything. */
export async function previewApplicationImport(json: string): Promise<ImportPreview> {
  const r = await send('PREVIEW_APPLICATION_IMPORT', { json });
  return r.preview as ImportPreview;
}

/** Import tracker entries from JSON. Never overwrites; 'copy' imports
 *  duplicates under fresh ids instead of skipping them. */
export async function importApplicationsJson(
  json: string,
  strategy: ImportConflictStrategy = 'skip',
): Promise<ImportReport> {
  const r = await send('IMPORT_APPLICATIONS_JSON', { json, strategy });
  return r.report as ImportReport;
}

export async function addDocument(
  profileId: string,
  name: string,
  type: string,
  contentBase64: string,
): Promise<void> {
  await send('ADD_DOCUMENT', { profileId, name, type, contentBase64 });
}

export async function deleteDocument(profileId: string, index: number): Promise<void> {
  await send('DELETE_DOCUMENT', { profileId, index });
}

export interface SupportedSite {
  domains: string[];
  status: string;
  version: string;
  capabilities: Record<string, boolean>;
}

export async function getSupportedSites(): Promise<SupportedSite[]> {
  const r = await send('SUPPORTED_SITES');
  return (r.sites ?? []) as SupportedSite[];
}

export async function rotatePassphrase(newPassphrase: string): Promise<void> {
  await send('ROTATE_KEY', { newPassphrase });
}

export async function exportBackupJson(passphrase?: string): Promise<string> {
  const r = await send('EXPORT_BACKUP', { passphrase: passphrase || '' });
  return r.manifestJson as string;
}

/** Enable Protected Mode (Master Password required to unlock). */
export async function enableProtection(passphrase: string): Promise<void> {
  await send('VAULT_ENABLE_PROTECTION', { passphrase });
}

/** Switch to Convenience Mode (no Master Password required). */
export async function disableProtection(): Promise<void> {
  await send('VAULT_DISABLE_PROTECTION');
}

export async function restoreBackup(
  manifest: unknown,
  passphrase: string,
): Promise<{ profiles: number; applications: number }> {
  const r = await send('RESTORE_BACKUP', { manifest, passphrase });
  return {
    profiles: Number(r.restored ?? 0),
    applications: Number(r.restoredApplications ?? 0),
  };
}

export async function regenerateRecoveryShares(): Promise<{
  share1: string;
  share2: string;
  share3: string;
  generatedAt: string;
}> {
  const r = await send('RECOVERY_REGENERATE');
  return r.material;
}

/**
 * Open the Options app at a specific page (and optional action route, e.g.
 * `profiles` + `new`). Navigation state is carried only in the URL hash.
 */
export async function openOptionsAt(page?: string, action?: string): Promise<void> {
  const hash = page ? `#${page}${action ? `/${action}` : ''}` : '';
  await chrome.tabs.create({ url: chrome.runtime.getURL(`src/options/index.html${hash}`) });
}

/**
 * Ensure the extension has host access for a URL's origin, requesting the
 * optional host permission when needed. Must be called from a user-gesture
 * handler (button click) so Chrome can show the consent prompt.
 * This preserves the least-privilege default: no host access until the
 * user asks to autofill a page.
 */
export async function ensureHostPermissionForUrl(url: string | undefined): Promise<void> {
  let parsed: URL;
  try {
    parsed = new URL(url || '');
  } catch {
    throw new Error('Cannot run on this page (no URL)');
  }

  // Local HTML files: Chrome additionally requires the "Allow access to file
  // URLs" toggle on chrome://extensions, and activeTab does not cover them.
  if (parsed.protocol === 'file:') {
    const origin = 'file:///*';
    if (await chrome.permissions.contains({ origins: [origin] })) return;
    const granted = await chrome.permissions.request({ origins: [origin] });
    if (!granted) {
      throw new Error(
        'File access was not granted. Open chrome://extensions, enable “Allow access to file URLs” for AbedonFill, then try again.',
      );
    }
    return;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('AbedonFill cannot run on browser or extension pages — open a website or a local HTML file first');
  }
  const origin = `${parsed.protocol}//${parsed.hostname}/*`;
  const has = await chrome.permissions.contains({ origins: [origin] });
  if (has) return;
  const granted = await chrome.permissions.request({ origins: [origin] });
  if (!granted) throw new Error('Host permission denied — autofill needs access to this site');
}

export async function getActiveTab(): Promise<chrome.tabs.Tab> {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tabs[0]) throw new Error('No active tab found');
  return tabs[0];
}

export interface InspectResult {
  tabId: number;
  domain: string;
  fields: any[];
}

/** Inject (if needed) and inspect a tab via the service worker. */
export async function inspectTab(tabId: number): Promise<any[]> {
  const response = await chrome.runtime.sendMessage({
    action: 'INJECT_AND_INSPECT',
    tabId,
  });
  if (!response || response.status === 'error') {
    throw new Error(response?.message || 'Page inspection failed');
  }
  return (response.fields ?? []) as any[];
}

/** Ask the page to materialize repeated education/experience blocks. */
export async function expandRepeatedSections(
  tabId: number,
  targets: { education?: number; experience?: number },
): Promise<{ education: number; experience: number }> {
  const response = await chrome.tabs.sendMessage(tabId, {
    action: 'EXPAND_REPEATED_SECTIONS',
    payload: targets,
  });
  if (!response || response.status === 'error') {
    throw new Error(response?.message || 'Could not expand repeated sections');
  }
  return response.counts;
}

export interface FillOutcome {
  filled: number;
  needsReview: number;
  skipped: number;
  failed: number;
  total: number;
  action: string;
  failures: Array<{ id: string; reason: string; frameId?: number }>;
  frameErrors: Array<{ frameId: number; message: string }>;
}

/**
 * Full autofill round-trip for a tab:
 * GET_FILL_PLAN (service worker builds it from the selected profile)
 * -> EXECUTE_FILL_APPROVED (service worker enriches + forwards to the
 * content script, which writes Confirmed entries only).
 */
/** Build (but do not execute) a fill plan — used by the popup Review step. */
export async function requestFillPlan(
  domain: string,
  fields: any[],
  profileId?: string,
  overrides?: Record<string, string>,
): Promise<{
  fillPlan: any[];
  action: string;
  detectedCount: number;
  matchedCount: number;
  unmatchedCount: number;
  excludedCount: number;
  unmatchedFields: any[];
  excludedFields: Array<{ label: string; type: string; reason: string }>;
  availableCanonicals: string[];
  savedMappingCount: number;
  recordCounts: { education: number; experience: number };
}> {
  const planResp = await chrome.runtime.sendMessage({
    action: 'GET_FILL_PLAN',
    payload: { fieldDescriptors: fields, domain, profileId, overrides },
  });
  if (!planResp || planResp.status === 'error') {
    throw new Error(planResp?.message || 'Could not build fill plan');
  }
  return {
    fillPlan: planResp.fillPlan ?? [],
    action: String(planResp.action ?? ''),
    detectedCount: Number(planResp.detectedCount ?? fields.length),
    matchedCount: Number(planResp.matchedCount ?? 0),
    unmatchedCount: Number(planResp.unmatchedCount ?? 0),
    excludedCount: Number(planResp.excludedCount ?? 0),
    unmatchedFields: planResp.unmatchedFields ?? [],
    excludedFields: planResp.excludedFields ?? [],
    availableCanonicals: planResp.availableCanonicals ?? [],
    savedMappingCount: Number(planResp.savedMappingCount ?? 0),
    recordCounts: {
      education: Number(planResp.recordCounts?.education ?? 0),
      experience: Number(planResp.recordCounts?.experience ?? 0),
    },
  };
}

/** Execute a previously built fill plan on a tab. */
export async function executeFillPlan(
  tabId: number,
  fillPlan: any[],
  profileId?: string,
  action = '',
): Promise<FillOutcome> {
  const confirmedIds = fillPlan
    .map((e: any, i: number) => (e.status === 'Confirmed' ? String(i) : null))
    .filter(Boolean)
    .join(',');

  const execResp = await chrome.runtime.sendMessage({
    action: 'EXECUTE_FILL_APPROVED',
    tabId,
    payload: { fillPlan, confirmedIds, profileId },
  });
  if (!execResp || execResp.status === 'error') {
    throw new Error(execResp?.message || 'Fill execution failed');
  }
  return {
    filled: Number(execResp.filled ?? 0),
    needsReview: Number(execResp.needsReview ?? 0),
    skipped: Number(execResp.skipped ?? 0),
    failed: Number(execResp.failed ?? 0),
    total: Number(execResp.total ?? fillPlan.length),
    action,
    failures: Array.isArray(execResp.failures) ? execResp.failures : [],
    frameErrors: Array.isArray(execResp.frameErrors) ? execResp.frameErrors : [],
  };
}

export async function executeAutofill(
  tabId: number,
  domain: string,
  fields: any[],
  profileId?: string,
): Promise<FillOutcome> {
  const { fillPlan, action } = await requestFillPlan(domain, fields, profileId);
  return executeFillPlan(tabId, fillPlan, profileId, action);
}
