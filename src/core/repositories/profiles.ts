import { ProfileRecord, ProfileData } from '@/core/vault/canonical-schema';
import { getVaultDatabase, isValidProfile } from '@/core/database/dexie';
import { deriveKey, encryptProfileData, decryptProfileData, type EncryptedProfileData } from '@/core/crypto/crypto';

/** Repository for profile CRUD operations.
 *  All writes go through validation and encryption; reads return normalized decrypted data.
 *  No sensitive data is logged or exposed in any way.
 *  Sensitive fields (personal, identity, address, education, experience) are encrypted at rest.
 */
export class ProfilesRepository {
  private db: ReturnType<typeof getVaultDatabase>;
  private vaultKey: CryptoKey | null = null;

  constructor() {
    this.db = getVaultDatabase();
  }

  /** Set the vault master key (derived from user password). Must be called before CRUD ops. */
  async setVaultKey(masterPassword: string, salt: ArrayBuffer): Promise<void> {
    this.vaultKey = await deriveKey(masterPassword, salt);
  }

  /** Create a new profile with validation and encryption metadata.
   *  Returns the profile ID on success, or throws on validation failure.
   *  Sensitive data is encrypted at rest using the vault key.
   */
  async create(
    label: string,
    initialData: Partial<ProfileData>,
  ): Promise<string> {
    // Merge initial data with defaults
    const now = new Date().toISOString();
    const rawData: ProfileData = {
      personal: {},
      identity: {},
      address: { presentAddress: {}, permanentAddress: {} },
      education: [],
      experience: [],
      skills: [],
      documents: [],
      customFields: {},
      ...initialData,
    };

    // Validate the constructed profile
    if (!isValidProfile(rawData)) {
      throw new Error('Invalid profile data structure');
    }

    // Encrypt sensitive fields
    const encryptedData: EncryptedProfileData = await encryptProfileData(
      this.vaultKey!,
      rawData,
    );

    // Build the profile record with encrypted blobs stored in IndexedDB
    const profile: ProfileRecord = {
      id: crypto.randomUUID(),
      sessionVersion: 1,
      label,
      createdAt: now,
      updatedAt: now,
      data: this.mapEncryptedToDexieData(encryptedData),
    };

    // Write to IndexedDB
    await (this.db as any).profiles.add(profile);
    profile.updatedAt = now;

    return profile.id;
  }

  /** Map encrypted profile data to the Dexie ProfileData shape.
   *  Encrypted fields are stored as base64-encoded blobs with IV + salt metadata.
   */
  private mapEncryptedToDexieData(encrypted: EncryptedProfileData): ProfileData {
    return {
      personal: {
        fullName: encrypted.personal.fullName || '',
        nameBn: encrypted.personal.nameBn || '',
        nameEn: encrypted.personal.nameEn || '',
        email: encrypted.personal.email || '',
        phone: encrypted.personal.phone || '',
      },
      identity: {
        nid: encrypted.identity.nid || '',
        dateOfBirth: encrypted.identity.dateOfBirth || '',
        gender: encrypted.identity.gender || '',
        nationality: encrypted.identity.nationality || '',
      },
      address: {
        presentAddress: {
          line1: encrypted.address.presentAddress?.line1 || '',
          division: encrypted.address.presentAddress?.division || '',
          district: encrypted.address.presentAddress?.district || '',
          upazila: encrypted.address.presentAddress?.upazila || '',
          postcode: encrypted.address.presentAddress?.postcode || '',
        },
        permanentAddress: {
          line1: encrypted.address.permanentAddress?.line1 || '',
          division: encrypted.address.permanentAddress?.division || '',
          district: encrypted.address.permanentAddress?.district || '',
          upazila: encrypted.address.permanentAddress?.upazila || '',
          postcode: encrypted.address.permanentAddress?.postcode || '',
        },
      },
      education: encrypted.education.map((rec) => ({
        exam: rec.exam || '',
        result: rec.result || '',
        year: rec.year || '',
        roll: rec.roll || '',
        registration: rec.registration || '',
        organization: rec.organization || '',
        title: rec.title || '',
        from: rec.from || '',
        to: rec.to || '',
        responsibilities: rec.responsibilities || '',
        reference: rec.reference || '',
      })),
      experience: encrypted.experience.map((rec) => ({
        title: rec.title || '',
        from: rec.from || '',
        to: rec.to || '',
        responsibilities: rec.responsibilities || '',
        reference: rec.reference || '',
      })),
      skills: encrypted.skills,
      documents: encrypted.documents.map((doc) => ({
        name: doc.name,
        type: doc.type,
        issueYear: doc.issueYear,
        issuePlace: doc.issuePlace,
        encryptedBlob: doc.encryptedBlob,
        iv: doc.iv,
        salt: doc.salt,
      })),
      customFields: encrypted.customFields,
    };
  }

  /** Read a profile by ID. Returns null if not found. */
  async read(id: string): Promise<ProfileRecord | null> {
    const record = await (this.db as any).profiles.get(id);
    if (!record) return null;

    // Decrypt sensitive fields before returning
    if (this.vaultKey && record.data) {
      const encryptedData = this.mapDexieDataToEncrypted(record.data);
      const decrypted = await decryptProfileData(this.vaultKey, encryptedData);
      record.data = this.mapEncryptedToProfileData(decrypted);
    }

    // Update last-accessed metadata for LRU purposes
    record.updatedAt = new Date().toISOString(); // use updatedAt as last-accessed proxy
    // Note: we don't persist the access metadata to keep writes minimal;
    // the vault session logic handles access tracking externally.

    return record;
  }

  /** Map Dexie ProfileData shape to EncryptedProfileData for decryption.
 *  Dexie data may have undefined fields from IndexedDB; we coerce to string.
 */
  private mapDexieDataToEncrypted(dexieData: ProfileData): EncryptedProfileData {
    return {
      personal: {
        fullName: dexieData.personal.fullName || '',
        nameBn: dexieData.personal.nameBn || '',
        nameEn: dexieData.personal.nameEn || '',
        email: dexieData.personal.email || '',
        phone: dexieData.personal.phone || '',
      },
      identity: {
        nid: dexieData.identity.nid || '',
        dateOfBirth: dexieData.identity.dateOfBirth || '',
        gender: dexieData.identity.gender || '',
        nationality: dexieData.identity.nationality || '',
      },
      address: {
        presentAddress: {
          line1: dexieData.address.presentAddress?.line1 || '',
          division: dexieData.address.presentAddress?.division || '',
          district: dexieData.address.presentAddress?.district || '',
          upazila: dexieData.address.presentAddress?.upazila || '',
          postcode: dexieData.address.presentAddress?.postcode || '',
        },
        permanentAddress: {
          line1: dexieData.address.permanentAddress?.line1 || '',
          division: dexieData.address.permanentAddress?.division || '',
          district: dexieData.address.permanentAddress?.district || '',
          upazila: dexieData.address.permanentAddress?.upazila || '',
          postcode: dexieData.address.permanentAddress?.postcode || '',
        },
      },
      education: dexieData.education.map((rec) => ({
        exam: rec.exam || '',
        result: rec.result || '',
        year: rec.year || '',
        roll: rec.roll || '',
        registration: rec.registration || '',
        organization: rec.organization || '',
        title: rec.title || '',
        from: rec.from || '',
        to: rec.to || '',
        responsibilities: rec.responsibilities || '',
        reference: rec.reference || '',
      })),
      experience: dexieData.experience.map((rec) => ({
        title: rec.title || '',
        from: rec.from || '',
        to: rec.to || '',
        responsibilities: rec.responsibilities || '',
        reference: rec.reference || '',
      })),
      skills: dexieData.skills,
      documents: dexieData.documents.map((doc) => ({
        name: doc.name,
        type: doc.type,
        issueYear: doc.issueYear,
        issuePlace: doc.issuePlace,
        encryptedBlob: doc.encryptedBlob,
        iv: doc.iv,
        salt: doc.salt,
      })),
      customFields: dexieData.customFields,
    };
  }

  /** Map decrypted EncryptedProfileData back to the ProfileData shape for storage. */
  private mapEncryptedToProfileData(decrypted: any): ProfileData {
    // This is called when we've already decrypted; we need to re-encrypt for storage
    // But read() returns the record as-is with decrypted data in memory
    // The actual storage is handled by the caller (create/update)
    return decrypted as unknown as ProfileData;
  }

  /** Update an existing profile.
   *  Returns the updated profile, or null if not found.
   *  Throws if the new data fails validation.
   *  Sensitive data is encrypted at rest using the vault key.
   */
  async update(id: string, partialData: Partial<ProfileData>): Promise<ProfileRecord | null> {
    const existing = await this.read(id);
    if (!existing) return null;

    // Merge existing data with updates (raw/plain data from Dexie)
    const mergedData: ProfileData = {
      ...existing.data,
      ...partialData,
    };

    // Validate merged data
    if (!isValidProfile(mergedData)) {
      throw new Error('Invalid profile data after merge');
    }

    // Encrypt sensitive fields
    const encryptedData: EncryptedProfileData = await encryptProfileData(
      this.vaultKey!,
      mergedData,
    );

    // Build the updated profile record with encrypted data
    const now = new Date().toISOString();
    const updatedRecord: ProfileRecord = {
      ...existing,
      updatedAt: now,
      data: this.mapEncryptedToDexieData(encryptedData),
    };

    // Persist
    await (this.db as any).profiles.put(updatedRecord);
    return updatedRecord;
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