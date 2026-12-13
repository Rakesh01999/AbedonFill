import { DocumentRecord, ProfileRecord } from '@/core/vault/canonical-schema';
import { ProfilesRepository } from '@/core/repositories/profiles';

const profilesRepository = new ProfilesRepository();

/** Repository for document record CRUD operations.
 *  Document records contain encrypted PII (NID scans, passport copies, certificates).
 *  All data fields except `name` and `type` are encrypted at rest.
 *  Never expose encryptedBlobs or keys to content scripts or page context.
 *  Operations go through the parent profile's repository for data consistency.
 */
export class DocumentsRepository {
  /** Add a new document record to the profile.
   *  The caller must provide an encryptedBlob (already encrypted via AES-256-GCM)
   *  along with iv and salt for the encryption metadata.
   *  Returns the updated profile, or null if profile not found.
   */
  async addToProfile(
    profileId: string,
    document: Omit<DocumentRecord, 'iv' | 'salt'> & { iv: string; salt: string },
  ): Promise<ProfileRecord | null> {
    const profile = await profilesRepository.read(profileId);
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
    profile.updatedAt = new Date().toISOString();

    await profilesRepository.update(profileId, profile.data);
    return profilesRepository.read(profileId);
  }

  /** Update a document record at the given index.
   *  Returns the updated profile, or null if profile/index found.
   */
  async updateInProfile(profileId: string, index: number, partial: Partial<DocumentRecord>): Promise<ProfileRecord | null> {
    const profile = await profilesRepository.read(profileId);
    if (!profile || index < 0 || index >= profile.data.documents.length) return null;

    profile.data.documents[index] = { ...profile.data.documents[index], ...partial };
    profile.updatedAt = new Date().toISOString();

    await profilesRepository.update(profileId, profile.data);
    return profilesRepository.read(profileId);
  }

  /** Remove a document record at the given index.
   *  Returns the updated profile, or null if profile/index found.
   */
  async removeFromProfile(profileId: string, index: number): Promise<ProfileRecord | null> {
    const profile = await profilesRepository.read(profileId);
    if (!profile || index < 0 || index >= profile.data.documents.length) return null;

    profile.data.documents.splice(index, 1);
    profile.updatedAt = new Date().toISOString();

    await profilesRepository.update(profileId, profile.data);
    return profilesRepository.read(profileId);
  }

  /** Get a document record by index from the profile.
   *  Returns the document record (decrypted metadata structure, not decrypted content),
   *  or null if not found. The caller must have vault unlock permission.
   */
  async getInProfile(profileId: string, index: number): Promise<DocumentRecord | null> {
    const profile = await profilesRepository.read(profileId);
    if (!profile || index < 0 || index >= profile.data.documents.length) return null;

    return profile.data.documents[index];
  }
}