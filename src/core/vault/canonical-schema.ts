/** Canonical profile schema definitions.
 *  These types define the structured profile data that the vault stores.
 *  All sensitive fields are marked for encryption at rest.
 *
 *  The schema is versioned and validated at write time.
 *  The vault layer (AES-256-GCM) encrypts all fields marked as sensitive.
 */

/** Top-level profile record */
export interface ProfileRecord {
  /** Unique identifier (internal, not user-facing) */
  id: string;
  /** Vault session version - increments on each lock/unlock */
  sessionVersion: number;
  /** Schema version of the profile data - increments on schema changes */
  schemaVersion: number;
  /** Human-readable label for the profile (e.g. "Default", "Resume 2024") */
  label: string;
  /** Timestamp when profile was created (ISO string) */
  createdAt: string;
  /** Timestamp when profile was last modified (ISO string) */
  updatedAt: string;
  /** Profile data conforming to the canonical schema */
  data: ProfileData;
}

/** Canonical profile data model.
 *  All fields that contain personal/identity data are encrypted at rest
 *  by the vault encryption layer (AES-256-GCM with per-record keys).
 */
export interface ProfileData {
  /** Personal details - name, contact */
  personal: PersonalDetails;
  /** Identity details - NID, DOB, gender, nationality */
  identity: IdentityDetails;
  /** Address details - present and permanent */
  address: AddressDetails;
  /** Education records - ordered list (may have 0+ entries) */
  education: EducationRecord[];
  /** Experience records - ordered list (may have 0+ entries) */
  experience: ExperienceRecord[];
  /** Skills - simple list of skill/certificate names */
  skills: string[];
  /** Documents - NID scan, passport, certificates (encrypted) */
  documents: DocumentRecord[];
  /** Custom/extra fields site-specific */
  customFields: Record<string, string>;
}

/** Personal details - non-sensitive, stored encrypted at rest */
export interface PersonalDetails {
  fullName?: string;
  nameBn?: string;
  nameEn?: string;
  email?: string;
  phone?: string;
  mobileConfirm?: string;
  fatherName?: string;
  fatherBn?: string;
  motherName?: string;
  motherBn?: string;
  fatherOccupation?: string;
}

/** Identity details - sensitive; encrypted at rest */
export interface IdentityDetails {
  nid?: string;
  nidType?: string;
  birthRegNo?: string;
  passportNo?: string;
  dateOfBirth?: string;
  gender?: string;
  nationality?: string;
  religion?: string;
  maritalStatus?: string;
  spouseName?: string;
  bloodGroup?: string;
  quota?: string;
  quotaDetails?: string;
  depStatus?: string;
}

/** Address details - sensitive; encrypted at rest */
export interface AddressDetails {
  presentAddress?: AddressSegment;
  permanentAddress?: AddressSegment;
}

/** A single address segment */
export interface AddressSegment {
  line1?: string;
  division?: string;
  district?: string;
  upazila?: string;
  postcode?: string;
  careOf?: string;
  post?: string;
}

/** Education level for structured records (SSC/HSC/Graduation/Masters forms). */
export type EducationLevel = 'SSC' | 'HSC' | 'Graduation' | 'Masters' | 'Other';

/** A single education record */
export interface EducationRecord {
  level?: EducationLevel;
  exam?: string;
  result?: string;
  resultType?: string;
  year?: string;
  roll?: string;
  registration?: string;
  group?: string;
  groupOther?: string;
  board?: string;
  boardOther?: string;
  institute?: string;
  subject?: string;
  duration?: string;
  organization?: string;
  title?: string;
  from?: string;
  to?: string;
  responsibilities?: string;
  reference?: string;
}

/** A single experience record */
export interface ExperienceRecord {
  title?: string;
  company?: string;
  from?: string;
  to?: string;
  responsibilities?: string;
  reference?: string;
}

/** A single document record - all PII encrypted */
export interface DocumentRecord {
  /** Human-readable label (e.g. "NID Front", "Passport") */
  name: string;
  /** Document type for UI categorization */
  type: 'NID' | 'PASSPORT' | 'CERTIFICATE' | 'OTHER';
  /** Optional display label (not stored as PII) */
  issueYear?: string;
  /** Issue location (not stored as PII, optional) */
  issuePlace?: string;
  /** Encrypted blob - base64 AES-256-GCM ciphertext */
  encryptedBlob: string;
  /** IV (initialization vector) - base64, 12 bytes for AES-GCM */
  iv: string;
  /** Salt - base64, derived from record ID + master key */
  salt: string;
}

/* ==========================================================================
 * Job application tracker (PRD FR-017: optional, user-controlled history)
 *
 * Application records contain PII (company, contact, notes) and are therefore
 * encrypted at rest with the vault key, exactly like profile data. Only the
 * opaque record id and the AES-GCM ciphertext are persisted.
 * ========================================================================== */

/** Lifecycle of a tracked job application.
 *  `saved` is the legacy v1 status (kept readable forever); new records use
 *  `interested` instead. Unknown future statuses are rejected on import. */
export type ApplicationStatus =
  | 'interested'
  | 'preparing'
  | 'applied'
  | 'assessment'
  | 'interview'
  | 'offer'
  | 'rejected'
  | 'withdrawn'
  | 'saved';

/** Display order used by filters, forms and status summaries. */
export const APPLICATION_STATUSES: ApplicationStatus[] = [
  'interested', 'preparing', 'applied', 'assessment', 'interview',
  'offer', 'rejected', 'withdrawn', 'saved',
];

/** A single tracked job application (plaintext shape, encrypted at rest). */
export interface JobApplicationRecord {
  /** Opaque record id (crypto.randomUUID) */
  id: string;
  /** Optional link to the profile that was used to apply */
  profileId?: string;
  /** Company / employer name */
  company: string;
  /** Job title / position */
  role: string;
  /** Where the job is located */
  location?: string;
  /** Full-time, part-time, internship, … (free text, suggested options in UI) */
  employmentType?: string;
  /** Department / category advertised by the employer */
  department?: string;
  /** Portal or site the job was found on (e.g. BDJobs, LinkedIn) */
  source?: string;
  /** Portal used to submit the application (e.g. Teletalk) */
  appliedThrough?: string;
  /** Link to the posting or application form */
  url?: string;
  status: ApplicationStatus;
  /** Date the application was submitted (ISO date or datetime) */
  appliedAt?: string;
  /** Application deadline (ISO date or datetime) */
  deadline?: string;
  /** Interview date/time (ISO date or datetime) */
  interviewAt?: string;
  /** Next follow-up date (ISO date or datetime) */
  followUpAt?: string;
  /** Offered / advertised salary */
  salary?: string;
  /** Legacy free-form contact (v1 records); new records use the fields below */
  contact?: string;
  /** Contact person at the employer */
  contactPerson?: string;
  /** Contact email */
  contactEmail?: string;
  /** Contact phone */
  contactPhone?: string;
  /** Free-form notes */
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

/** Portable JSON envelope produced by the tracker export.
 *  v1 was `{schemaVersion:1, exportedAt, applications}`; v2 adds `app`/`kind`. */
export interface ApplicationExportEnvelope {
  app?: 'AbedonFill';
  kind?: 'applications';
  schemaVersion: number;
  exportedAt: string;
  applications: JobApplicationRecord[];
}

/** Encryption metadata stored alongside each record.
 *  Kept separately from the encrypted blob so the DB can query without decryption. */
export interface EncryptionMetadata {
  /** Record creation timestamp */
  createdAt: string;
  /** Last access timestamp (for LRU eviction, not security) */
  lastAccessedAt: string;
  /** Record version - increments on each write/rewrap */
  version: number;
}