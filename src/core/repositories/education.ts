import { EducationRecord, ProfileRecord } from '@/core/vault/canonical-schema';
import { getVaultDatabase } from '@/core/database/dexie';

/** Repository for education record CRUD operations.
 *  Education records are stored as an ordered list within a ProfileRecord.
 *  All operations go through the parent profile's repository for data consistency.
 */
export class EducationRepository {
  private _db: ReturnType<typeof getVaultDatabase>;

  constructor() {
    this._db = getVaultDatabase();
  }

  /** Add a new education record to the profile.
   *  Returns the updated profile, or null if profile not found.
   */
  async addToProfile(profileId: string, record: Partial<EducationRecord>): Promise<ProfileRecord | null> {
    const db = this._db as any;
    const profile = await db.profiles.get(profileId);
    if (!profile) return null;

    const newRecord: EducationRecord = {
      exam: record.exam,
      result: record.result,
      year: record.year,
      roll: record.roll,
      registration: record.registration,
      organization: record.organization,
      title: record.title,
      from: record.from || '',
      to: record.to || '',
      responsibilities: record.responsibilities || '',
      reference: record.reference || '',
    };

    profile.data.education = [...profile.data.education, newRecord];
    profile.updatedAt = new Date().toISOString();

    await db.profiles.put(profile);
    return profile;
  }

  /** Update an education record at the given index.
   *  Returns the updated profile, or null if profile/index not found.
   */
  async updateInProfile(profileId: string, index: number, partial: Partial<EducationRecord>): Promise<ProfileRecord | null> {
    const db = getVaultDatabase() as any;
    const profile = await db.profiles.get(profileId);
    if (!profile || index < 0 || index >= profile.data.education.length) return null;

    profile.data.education[index] = { ...profile.data.education[index], ...partial };
    profile.updatedAt = new Date().toISOString();

    await db.profiles.put(profile);
    return profile;
  }

  /** Remove an education record at the given index.
   *  Returns the updated profile, or null if profile/index not found.
   */
  async removeFromProfile(profileId: string, index: number): Promise<ProfileRecord | null> {
    const db = getVaultDatabase() as any;
    const profile = await db.profiles.get(profileId);
    if (!profile || index < 0 || index >= profile.data.education.length) return null;

    profile.data.education.splice(index, 1);
    profile.updatedAt = new Date().toISOString();

    await db.profiles.put(profile);
    return profile;
  }
}