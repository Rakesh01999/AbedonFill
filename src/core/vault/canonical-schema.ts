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