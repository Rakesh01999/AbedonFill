/**
 * Per-site, user-approved field mappings.
 *
 * Stored in chrome.storage.local keyed by domain. Only canonical field names
 * and descriptor signatures are kept - never profile values.
 */

export const FIELD_MAPPING_STORAGE_KEY = 'fieldMappingOverrides';

export type DomainMappings = Record<string, Record<string, string>>;

async function readAll(): Promise<DomainMappings> {
  const stored = await chrome.storage.local.get([FIELD_MAPPING_STORAGE_KEY]);
  const value = stored[FIELD_MAPPING_STORAGE_KEY];
  return value && typeof value === 'object' ? (value as DomainMappings) : {};
}

export async function loadDomainMappings(domain: string): Promise<Record<string, string>> {
  if (!domain) return {};
  const all = await readAll();
  const mappings = all[domain];
  return mappings && typeof mappings === 'object' ? { ...mappings } : {};
}

export async function saveDomainMapping(domain: string, signature: string, canonical: string): Promise<void> {
  if (!domain || !signature || !canonical) return;
  const all = await readAll();
  all[domain] = { ...(all[domain] || {}), [signature]: canonical };
  await chrome.storage.local.set({ [FIELD_MAPPING_STORAGE_KEY]: all });
}

export async function clearDomainMappings(domain: string): Promise<void> {
  const all = await readAll();
  if (!all[domain]) return;
  delete all[domain];
  await chrome.storage.local.set({ [FIELD_MAPPING_STORAGE_KEY]: all });
}
