import { DocumentRecord, ProfileRecord } from '@/core/vault/canonical-schema';
import { getVaultDatabase } from '@/core/database/dexie';

/** Repository for document record CRUD operations.
 *  Document records contain encrypted PII (NID scans, passport copies, certificates).
 *  All data fields except `name` and `type` are encrypted at rest.
 *  Never expose encryptedBlobs or keys to content scripts or page context.
 */
export class DocumentsRepository {
  private _db: ReturnType<typeof getVaultDatabase>;

  constructor() {
    this._db = getVaultDatabase();
  }

  /** Add a new document record to the profile.
   *  The caller must provide an encryptedBlob (already encrypted via AES-256-GCM)
   *  along with iv and salt for the encryption metadata.
   *  Returns the updated profile, or null if profile not found.
   */
  async addToProfile(
    profileId: string,
    document: Omit<DocumentRecord, 'iv' | 'salt'> & { iv: string; salt: string },
  ): Promise<ProfileRecord | null> {
    const db = this._db as any;
    const profile = await db.profiles.get(profileId);
    if (!profile) return null;

    const record: DocumentRecord = {
      name: document.name,
      type: document.type,
      issueYear: document.issueYear,
      issuePlace: document.issuePlace,
      encryptedBlob: document.encryptedBlob,
      iv: document.iv,
      salt: document.salt,
    };

    profile.data.documents = [...profile.data.documents, record];
    const now = new Date().toISOString();
    profile.updatedAt = now;

    await db.profiles.put(profile);
    return profile;
  }

  /** Update a document record at the given index.
   *  Returns the updated profile, or null if profile/index not found.
   */
  async updateInProfile(profileId: string, index: number, partial: Partial<DocumentRecord>): Promise<ProfileRecord | null> {
    const db = this._db as any;
    const profile = await db.profiles.get(profileId);
    if (!profile || index < 0 || index >= profile.data.documents.length) return null;

    profile.data.documents[index] = { ...profile.data.documents[index], ...partial };
    profile.updatedAt = new Date().toISOString();

    await db.profiles.put(profile);
    return profile;
  }

  /** Remove a document record at the given index.
   *  Returns the updated profile, or null if profile/index not found.
   */
  async removeFromProfile(profileId: string, index: number): Promise<ProfileRecord | null> {
    const db = this._db as any;
    const profile = await db.profiles.get(profileId);
    if (!profile || index < 0 || index >= profile.data.documents.length) return null;

    profile.data.documents.splice(index, 1);
    profile.updatedAt = new Date().toISOString();

    await db.profiles.put(profile);
    return profile;
  }

  /** Get a document record by index, with decryption metadata.
   *  NOTE: The caller must have vault unlock permission; this only returns
   *  the record structure, not the decrypted content.
   */
  async getInProfile(profileId: string, index: number): Promise<DocumentRecord | null> {
    const db = getVaultDatabase() as any;
    const profile = await db.profiles.get(profileId);
    if (!profile || index < 0 || index >= profile.data.documents.length) return null;

    return profile.data.documents[index];
  }
}