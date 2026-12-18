import { BaseAdapter, AdapterSupportStatus, AdapterDomainDeclaration, AdapterCapabilities } from './adapter';
import { TeletalkAdapter } from './teletalk/teletalk.adapter';

/** Registry of all available adapters */
const adapterRegistry: Map<string, BaseAdapter> = new Map();

/** Register an adapter with its supported domains */
function registerAdapter(adapter: BaseAdapter, domains: ReadonlyArray<string>): void {
  for (const domain of domains) {
    adapterRegistry.set(domain, adapter);
  }
}

/** Get the adapter for a given domain, or null if none matches */
function getAdapterForDomain(domain: string): BaseAdapter | null {
  // Try exact match first
  const adapter = adapterRegistry.get(domain);
  if (adapter) {
    return adapter;
  }

  // Try suffix match (e.g., "teletalk.gov.bd" matches "*.teletalk.gov.bd")
  for (const [registeredDomain, registeredAdapter] of adapterRegistry.entries()) {
    if (registeredDomain.endsWith('.' + domain) || domain.endsWith('.' + registeredDomain)) {
      return registeredAdapter;
    }
  }

  return null;
}

/** Initialize all adapters */
function initializeAdapters(): void {
  const teletalkAdapter = new TeletalkAdapter();
  registerAdapter(teletalkAdapter, [
    'teletalk.gov.bd',
    'www.teletalk.gov.bd',
    'teletalk.com.bd',
  ]);
}

/** Get all registered adapters */
function getAllAdapters(): ReadonlyArray<BaseAdapter> {
  return Array.from(adapterRegistry.values());
}

initializeAdapters();

export {
  getAdapterForDomain,
  getAllAdapters,
  registerAdapter,
  initializeAdapters,
  type AdapterSupportStatus,
  type AdapterCapabilities,
  type AdapterDomainDeclaration,
  type BaseAdapter,
};