import Dexie, { type Table } from 'dexie';

/** Vault database schema version - increment on migration
 *  v1: profiles, vault, education, experience, documents
 *  v2: + applications (job application tracker, encrypted payloads)
 */
const DATABASE_VERSION = 2;

/** Profile data model matching the canonical schema */
interface ProfileData {
  personal: {
    fullName?: string;
    nameBn?: string;
    nameEn?: string;
    email?: string;
    phone?: string;
  };
  identity: {
    nid?: string;
    dateOfBirth?: string;
    gender?: string;
    nationality?: string;
  };
  address: {
    presentAddress?: {
      line1?: string;
      division?: string;
      district?: string;
      upazila?: string;
      postcode?: string;
    };
    permanentAddress?: {
      line1?: string;
      division?: string;
      district?: string;
      upazila?: string;
      postcode?: string;
    };
  };
  education: {
    exam?: string;
    result?: string;
    year?: string;
    roll?: string;
    registration?: string;
    organization?: string;
    title?: string;
    from?: string;
    to?: string;
    responsibilities?: string;
    reference?: string;
  }[];
  experience: {
    title?: string;
    from?: string;
    to?: string;
    responsibilities?: string;
    reference?: string;
  }[];
  skills: string[];
  documents: {
    name: string;
    type: 'NID' | 'PASSPORT' | 'CERTIFICATE' | 'OTHER';
    encryptedBlob: string; // base64 ciphertext
    iv: string; // base64 IV for AES-GCM
    salt: string; // base64 salt
  }[];
  customFields: Record<string, string>;
}

/** Dexie database instance */
class VaultDatabase extends Dexie {
  profiles!: Table<any, string>;
  vault!: Table<any, string>;
  education!: Table<any, string>;
  experience!: Table<any, string>;
  documents!: Table<any, string>;
  applications!: Table<any, string>;

  constructor() {
    super('AbedonFillVault');
    // Define stores on constructor for Dexie 4+ compatibility.
    // Each version only declares its changes; Dexie keeps earlier stores.
    this.version(1).stores({
      profiles: 'id',
      vault: 'id',
      education: 'id',
      experience: 'id',
      documents: 'id',
    });
    this.version(DATABASE_VERSION).stores({
      applications: 'id',
    });
  }
}

/** Database singleton - lazily initialized */
let dbInstance: VaultDatabase | null = null;

/** Returns the Dexie database instance, initializing on first call */
export function getVaultDatabase(): VaultDatabase {
  if (!dbInstance) {
    dbInstance = new VaultDatabase();
  }
  return dbInstance;
}

/** Get the profiles store */
export function getProfilesStore() {
  return getVaultDatabase().profiles;
}

/** Get the profiles repository instance (handles encryption/decryption transparently) */
export function getProfilesRepository() {
  return new (window as any).AbedonFillProfilesRepository || (() => {
    // Lazy init - the ProfilesRepository will be registered by the bootstrap
    // This is a placeholder; in practice, import directly from '@/core/repositories/profiles'
    throw new Error('ProfilesRepository not initialized');
  })();
}

/** Get the education store */
export function getEducationStore() {
  return getVaultDatabase().education;
}

/** Get the experience store */
export function getExperienceStore() {
  return getVaultDatabase().experience;
}

/** Get the documents store */
export function getDocumentsStore() {
  return getVaultDatabase().documents;
}

/** Get the job-application tracker store (encrypted payload rows) */
export function getApplicationsStore() {
  return getVaultDatabase().applications;
}

/** Schema validation using simple runtime checks (no ZOD dependency) */
export function isValidProfile(data: unknown): data is ProfileData {
  if (!data || typeof data !== 'object') return false;

  const p = data as Record<string, unknown>;

  // personal object
  if (p.personal && typeof p.personal !== 'object') return false;
  // identity object
  if (p.identity && typeof p.identity !== 'object') return false;
  // address object
  if (p.address && typeof p.address !== 'object') return false;
  // education array
  if (p.education && !Array.isArray(p.education)) return false;
  // experience array
  if (p.experience && !Array.isArray(p.experience)) return false;
  // skills array
  if (p.skills && !Array.isArray(p.skills)) return false;
  // documents array
  if (p.documents && !Array.isArray(p.documents)) return false;
  // customFields object
  if (p.customFields && typeof p.customFields !== 'object') return false;

  // Validate each education entry
  if (p.education) {
    const educationList = p.education as Array<{ exam?: string; result?: string; year?: string; roll?: string; registration?: string; organization?: string; title?: string; from?: string; to?: string; responsibilities?: string; reference?: string }>;
    for (const edu of educationList) {
      if (!edu || typeof edu !== 'object') return false;
      const e = edu as Record<string, unknown>;
      if (e.exam !== undefined && typeof e.exam !== 'string') return false;
      if (e.result !== undefined && typeof e.result !== 'string') return false;
      if (e.year !== undefined && typeof e.year !== 'string') return false;
      if (e.roll !== undefined && typeof e.roll !== 'string') return false;
      if (e.registration !== undefined && typeof e.registration !== 'string') return false;
      if (e.organization !== undefined && typeof e.organization !== 'string') return false;
      if (e.title !== undefined && typeof e.title !== 'string') return false;
      if (e.from !== undefined && typeof e.from !== 'string') return false;
      if (e.to !== undefined && typeof e.to !== 'string') return false;
      if (e.responsibilities !== undefined && typeof e.responsibilities !== 'string') return false;
      if (e.reference !== undefined && typeof e.reference !== 'string') return false;
    }
  }

  // Validate each experience entry
  if (p.experience) {
    const experienceList = p.experience as Array<{ title?: string; from?: string; to?: string; responsibilities?: string; reference?: string }>;
    for (const exp of experienceList) {
      if (!exp || typeof exp !== 'object') return false;
      const x = exp as Record<string, unknown>;
      if (x.title !== undefined && typeof x.title !== 'string') return false;
      if (x.from !== undefined && typeof x.from !== 'string') return false;
      if (x.to !== undefined && typeof x.to !== 'string') return false;
      if (x.responsibilities !== undefined && typeof x.responsibilities !== 'string') return false;
      if (x.reference !== undefined && typeof x.reference !== 'string') return false;
    }
  }

  // Validate each document entry
  if (p.documents) {
    const documentsList = p.documents as Array<{ name: string; type: string; encryptedBlob: string; iv: string; salt: string }>;
    for (const doc of documentsList) {
      if (!doc || typeof doc !== 'object') return false;
      const d = doc as Record<string, unknown>;
      if (d.name !== undefined && typeof d.name !== 'string') return false;
      if (d.type !== undefined && typeof d.type !== 'string') return false;
      if (d.encryptedBlob !== undefined && typeof d.encryptedBlob !== 'string') return false;
      if (d.iv !== undefined && typeof d.iv !== 'string') return false;
      if (d.salt !== undefined && typeof d.salt !== 'string') return false;
    }
  }

  return true;
}

export default VaultDatabase;