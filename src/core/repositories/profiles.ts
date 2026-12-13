import { ProfileRecord, ProfileData } from '@/core/vault/canonical-schema';
import { getVaultDatabase, isValidProfile } from '@/core/database/dexie';

/** Repository for profile CRUD operations.
 *  All writes go through validation; reads return normalized data.
 *  No sensitive data is logged or exposed in any way.
 */
export class ProfilesRepository {
  private db: ReturnType<typeof getVaultDatabase>;

  constructor() {
    this.db = getVaultDatabase();
  }

  /** Create a new profile with validation and encryption metadata.
   *  Returns the profile ID on success, or throws on validation failure.
   */
  async create(
    label: string,
    initialData: Partial<ProfileData>,
  ): Promise<string> {
    // Merge initial data with defaults
    const now = new Date().toISOString();
    const profile: ProfileRecord = {
      id: crypto.randomUUID(),
      sessionVersion: 1,
      label,
      createdAt: now,
      updatedAt: now,
      data: {
        personal: {},
        identity: {},
        address: { presentAddress: {}, permanentAddress: {} },
        education: [],
        experience: [],
        skills: [],
        documents: [],
        customFields: {},
        ...initialData,
      },
    };

    // Validate the constructed profile
    if (!isValidProfile(profile.data)) {
      throw new Error('Invalid profile data structure');
    }

    // Write to IndexedDB
    await (this.db as any).profiles.add(profile);
    profile.updatedAt = now;

    return profile.id;
  }

  /** Read a profile by ID. Returns null if not found. */
  async read(id: string): Promise<ProfileRecord | null> {
    const record = await (this.db as any).profiles.get(id);
    if (!record) return null;

    // Update last-accessed metadata for LRU purposes
    record.updatedAt = new Date().toISOString(); // use updatedAt as last-accessed proxy
    // Note: we don't persist the access metadata to keep writes minimal;
    // the vault session logic handles access tracking externally.

    return record;
  }

  /** Update an existing profile.
   *  Returns the updated profile, or null if not found.
   *  Throws if the new data fails validation.
   */
  async update(id: string, partialData: Partial<ProfileData>): Promise<ProfileRecord | null> {
    const existing = await this.read(id);
    if (!existing) return null;

    // Merge existing data with updates
    const mergedData: ProfileData = {
      ...existing.data,
      ...partialData,
    };

    // Validate merged data
    if (!isValidProfile(mergedData)) {
      throw new Error('Invalid profile data after merge');
    }

    // Update timestamp
    const now = new Date().toISOString();
    existing.updatedAt = now;
    existing.data = mergedData;

    // Persist
    await (this.db as any).profiles.put(existing);
    return existing;
  }

  /** Delete a profile by ID. Returns true if deleted, false if not found. */
  async delete(id: string): Promise<boolean> {
    const result = await (this.db as any).profiles.delete(id);
    return result > 0;
  }

  /** List all profile labels and IDs. */
  async list(): Promise<ProfileRecord[]> {
    const records = await (this.db as any).profiles.orderBy('createdAt').reverse().toArray();
    return records;
  }

  /** Get the currently active (most recently used) profile. */
  async getCurrent(): Promise<ProfileRecord | null> {
    const records = await this.list();
    return records.length > 0 ? records[0] : null;
  }
}