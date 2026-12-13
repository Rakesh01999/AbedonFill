import { ExperienceRecord, ProfileRecord } from '@/core/vault/canonical-schema';
import { ProfilesRepository } from '@/core/repositories/profiles';

const profilesRepository = new ProfilesRepository();

/** Repository for experience record CRUD operations.
 *  Experience records are stored as an ordered list within a ProfileRecord.
 *  All operations go through the parent profile's repository for data consistency.
 */
export class ExperienceRepository {
  /** Add a new experience record to the profile.
   *  Returns the updated profile, or null if profile not found.
   */
  async addToProfile(profileId: string, record: Partial<ExperienceRecord>): Promise<ProfileRecord | null> {
    const profile = await profilesRepository.read(profileId);
    if (!profile) return null;

    const newRecord: ExperienceRecord = {
      title: record.title,
      from: record.from || '',
      to: record.to || '',
      responsibilities: record.responsibilities || '',
      reference: record.reference || '',
    };

    profile.data.experience = [...profile.data.experience, newRecord];
    profile.updatedAt = new Date().toISOString();

    await profilesRepository.update(profileId, profile.data);
    return profilesRepository.read(profileId);
  }

  /** Update an experience record at the given index.
   *  Returns the updated profile, or null if profile/index not found.
   */
  async updateInProfile(profileId: string, index: number, partial: Partial<ExperienceRecord>): Promise<ProfileRecord | null> {
    const profile = await profilesRepository.read(profileId);
    if (!profile || index < 0 || index >= profile.data.experience.length) return null;

    profile.data.experience[index] = { ...profile.data.experience[index], ...partial };
    profile.updatedAt = new Date().toISOString();

    await profilesRepository.update(profileId, profile.data);
    return profilesRepository.read(profileId);
  }

  /** Remove an experience record at the given index.
   *  Returns the updated profile, or null if profile/index not found.
   */
  async removeFromProfile(profileId: string, index: number): Promise<ProfileRecord | null> {
    const profile = await profilesRepository.read(profileId);
    if (!profile || index < 0 || index >= profile.data.experience.length) return null;

    profile.data.experience.splice(index, 1);
    profile.updatedAt = new Date().toISOString();

    await profilesRepository.update(profileId, profile.data);
    return profilesRepository.read(profileId);
  }

  /** Get an experience record by index from the profile.
   *  Returns the experience record (decrypted), or null if not found.
   */
  async getInProfile(profileId: string, index: number): Promise<ExperienceRecord | null> {
    const profile = await profilesRepository.read(profileId);
    if (!profile || index < 0 || index >= profile.data.experience.length) return null;

    return profile.data.experience[index];
  }
}