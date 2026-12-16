import { ProfilesRepository } from '@/core/repositories/profiles';
import type { ProfileData } from '@/core/vault/canonical-schema';
// Static imports (not dynamic import()): Vite's preload helper for dynamic
// imports references `window`, which does not exist in a service worker.
import { matchAllFields } from '@/autofill/matching/matcher';
import { getAdapterForDomain } from '@/autofill/adapters/registry';
import { generateFillPlan, determineFillAction } from '@/autofill/engine/fill-plan';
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

console.log('AbedonFill Background Service Worker initialized');

chrome.runtime.onInstalled.addListener(() => {
  console.log('AbedonFill Extension installed');
});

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
      handleInjectAndInspect(tabId).then(sendResponse);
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
      handleGetFillPlan(payload).then(sendResponse);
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
      handleExecuteFillApproved(tabId, payload).then(sendResponse);
      return true;
    }

    // ---- Vault / profile API ----
    const vaultActions = [
      'VAULT_STATE', 'VAULT_UNLOCK', 'VAULT_LOCK', 'LIST_PROFILES',
      'GET_PROFILE', 'CREATE_PROFILE', 'UPDATE_PROFILE', 'DELETE_PROFILE',
      'ROTATE_KEY', 'EXPORT_BACKUP', 'RESTORE_BACKUP', 'RECOVERY_REGENERATE',
    ];
    if (vaultActions.includes(action)) {
      handleVaultAction(action, message.payload).then(sendResponse);
      return true;
    }

    return false;
  },
);

async function handleVaultAction(action: string, payload: any): Promise<any> {
  try {
    switch (action) {
      case 'VAULT_STATE': {
        const initState = await repo.getInitState();
        return {
          status: 'ok',
          initialized: initState === 'initialized',
          unlocked: repo.isUnlocked(),
          lockState: repo.getLockState(),
        };
      }
      case 'VAULT_UNLOCK': {
        const passphrase = String(payload?.passphrase ?? '');
        if (!passphrase) throw new Error('Passphrase is required');
        await repo.initialize(passphrase);
        return { status: 'ok', lockState: repo.getLockState() };
      }
      case 'VAULT_LOCK':
        repo.lock();
        return { status: 'ok', lockState: repo.getLockState() };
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
        await repo.update(String(payload?.id ?? ''), payload?.data ?? {});
        return { status: 'ok' };
      }
      case 'DELETE_PROFILE': {
        if (!repo.isUnlocked()) throw new Error('Vault is locked');
        await repo.delete(String(payload?.id ?? ''));
        return { status: 'ok' };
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
        const manifest = await exportBackup(repo, '');
        return { status: 'ok', manifestJson: JSON.stringify(manifest, null, 2) };
      }
      case 'RESTORE_BACKUP': {
        const manifest = payload?.manifest;
        const passphrase = String(payload?.passphrase ?? '');
        if (!manifest || !passphrase) throw new Error('Backup manifest and passphrase are required');
        if (!repo.isUnlocked()) await repo.initialize(passphrase);
        const restored = await restoreBackup(manifest, passphrase, repo);
        return { status: 'ok', restored };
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
      default:
        return { status: 'error', message: `Unknown action ${action}` };
    }
  } catch (e) {
    const err = e as Error;
    return { status: 'error', error: err.name, message: err.message };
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
  return {
    ...(data.personal ?? {}),
    // Canonical fill-plan key for the phone number is 'mobile'.
    mobile: (data.personal as any)?.phone ?? (data.personal as any)?.mobile ?? '',
    ...(data.identity ?? {}),
    presentAddress: data.address?.presentAddress ?? {},
    permanentAddress: data.address?.permanentAddress ?? {},
    division: data.address?.presentAddress?.division ?? '',
    district: data.address?.presentAddress?.district ?? '',
    upazila: data.address?.presentAddress?.upazila ?? '',
    postcode: data.address?.presentAddress?.postcode ?? '',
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
  };
}

async function handleInjectAndInspect(tabId: number): Promise<any> {
  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: false },
      files: ['assets/content.js'],
      world: 'ISOLATED',
    });
    return await chrome.tabs.sendMessage(tabId, { action: 'INSPECT_PAGE' });
  } catch (error) {
    console.error('Injection or inspection failed:', error);
    return { status: 'error', message: String(error) };
  }
}

async function handleGetFillPlan(
  payload: { fieldDescriptors: any[]; profile?: any; profileId?: string; domain?: string },
): Promise<any> {
  try {

    // Resolve profile values inside the worker so decrypted profile data
    // does not round-trip through extension pages.
    let profile: any = payload.profile || {};
    if (payload.profileId) {
      if (!repo.isUnlocked()) throw new Error('Vault is locked');
      const record = await repo.read(payload.profileId);
      profile = flattenProfile(record.data);
    }

    const adapter = getAdapterForDomain(payload.domain || '') || null;
    const matchResults = matchAllFields(payload.fieldDescriptors);

    // Build one plan entry per candidate, keeping each entry bound to its
    // own field descriptor (the writer locates elements via the descriptor).
    const entries: any[] = [];
    for (const result of matchResults) {
      const candidates = adapter
        ? result.candidates.map((c: any) => adapter.enhanceMatchCandidate(c, profile))
        : result.candidates;
      const plan = generateFillPlan({ ...result, candidates }, profile);
      for (const entry of plan) {
        entries.push({ ...entry, descriptor: result.fieldDescriptor });
      }
    }

    const action = determineFillAction(entries as any);
    return { status: 'fill-plan-generated', fillPlan: entries, action };
  } catch (e) {
    console.error('Failed to generate fill plan:', e);
    return { status: 'error', message: (e as Error).message };
  }
}

async function handleExecuteFillApproved(
  tabId: number,
  payload: { fillPlan: any; confirmedIds: string; profileId?: string },
): Promise<any> {
  try {
    let profileData: Record<string, any> = {};
    if (repo.isUnlocked()) {
      const record = payload.profileId
        ? await repo.read(payload.profileId)
        : await repo.getCurrent();
      if (record) profileData = flattenProfile(record.data);
    }

    const enhancedFillPlan = enhanceFillPlanWithProfile(payload.fillPlan, profileData);

    const response = await chrome.tabs.sendMessage(tabId, {
      action: 'EXECUTE_FILL_APPROVED',
      payload: {
        fillPlan: enhancedFillPlan,
        confirmedIds: payload.confirmedIds,
      },
    });
    return response ?? { status: 'fill-initiated' };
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
      const stringValue =
        typeof profileValue === 'string' ? profileValue : String(profileValue || '');
      const finalValue = stringValue || entry.value || '';
      return { ...entry, value: finalValue };
    });
    return result;
  }
