import { EducationRecord, ProfileRecord } from '@/core/vault/canonical-schema';
import { ProfilesRepository } from '@/core/repositories/profiles';

const profilesRepository = new ProfilesRepository();

/** Repository for education record CRUD operations.
 *  Education records are stored as an ordered list within a ProfileRecord.
 *  All operations go through the parent profile's repository for data consistency.
 *  Sensitive education data is encrypted at rest; reads return decrypted data.
 */
export class EducationRepository {
  /** Add a new education record to the profile.
   *  Returns the updated profile, or null if profile not found.
   *  Sensitive fields are encrypted at rest using the vault key.
   */
  async addToProfile(profileId: string, record: Partial<EducationRecord>): Promise<ProfileRecord | null> {
    const profile = await profilesRepository.read(profileId);
    if (!profile) return null;

    // Merge existing data with new record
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

    await profilesRepository.update(profileId, profile.data);
    return profilesRepository.read(profileId);
  }

  /** Update an education record at the given index.
   *  Returns the updated profile, or null if profile/index not found.
   */
  async updateInProfile(profileId: string, index: number, partial: Partial<EducationRecord>): Promise<ProfileRecord | null> {
    const profile = await profilesRepository.read(profileId);
    if (!profile || index < 0 || index >= profile.data.education.length) return null;

    profile.data.education[index] = { ...profile.data.education[index], ...partial };
    profile.updatedAt = new Date().toISOString();

    await profilesRepository.update(profileId, profile.data);
    return profilesRepository.read(profileId);
  }

  /** Remove an education record at the given index.
   *  Returns the updated profile, or null if profile/index not found.
   */
  async removeFromProfile(profileId: string, index: number): Promise<ProfileRecord | null> {
    const profile = await profilesRepository.read(profileId);
    if (!profile || index < 0 || index >= profile.data.education.length) return null;

    profile.data.education.splice(index, 1);
    profile.updatedAt = new Date().toISOString();

    await profilesRepository.update(profileId, profile.data);
    return profilesRepository.read(profileId);
  }

  /** Get a education record by index from the profile.
   *  Returns the education record (decrypted), or null if not found.
   */
  async getInProfile(profileId: string, index: number): Promise<EducationRecord | null> {
    const profile = await profilesRepository.read(profileId);
    if (!profile || index < 0 || index >= profile.data.education.length) return null;

    return profile.data.education[index];
  }
}