/**
 * CV Import / PDF OCR Framework
 * Provides the structure for importing CV PDFs and performing local OCR
 * to pre-populate profile data. All OCR processing happens entirely on-device.
 * No CV data is uploaded to any server.
 *
 * This is a framework skeleton - actual OCR engine integration would
 * depend on the chosen library (e.g., Tesseract.js, etc.).
 */

import { EducationRecord, ExperienceRecord } from '@/core/vault/canonical-schema';

/**
 * Education board mapping for OCR result normalization */
export type EducationBoard = 
  | 'Dhaka' 
  | 'Chittagong' 
  | 'Khulna' 
  | 'Barisal' 
  | 'Sylhet' 
  | 'Rajshahi' 
  | 'Rangpur' 
  | 'Mymensingh'
  | 'Technical'
  | 'Madrasa';

/** Education level extraction result */
export interface ExtractedEducation {
  exam: string;        // e.g. 'SSC', 'HSC', 'Graduation'
  result: string;      // e.g. 'Pass', 'GPA 3.80', 'A+'
  year: string;        // e.g. '2020', '2022'
  board?: EducationBoard;
  roll?: string;
  registration?: string;
  institution?: string;
}

/** Experience entry extraction result */
export interface ExtractedExperience {
  title?: string;      // e.g. 'Software Developer'
  company?: string;    // e.g. 'Tech Company'
  from?: string;       // e.g. '2020'
  to?: string;         // e.g. '2022'
  responsibilities?: string; // e.g. 'Developed web applications'
}

/** CV import status */
export enum CvImportStatus {
  Success = 'success',
  Failed = 'failed',
  Cancelled = 'cancelled',
  NoTextFound = 'no_text_found',
}

/** Options for CV import */
export interface CvImportOptions {
  /** Maximum number of education entries to extract */
  maxEducation?: number;
  /** Maximum number of experience entries to extract */
  maxExperience?: number;
  /** Whether to auto-populate profile on successful import */
  autoPopulate?: boolean;
  /** OCR engine to use (default: tesseract) */
  ocrEngine?: string;
}

/**
 * CV import result from PDF parsing / OCR
 * Contains the extracted fields that can be used to populate a profile.
 */
export interface CvImportResult {
  /** Personal details extracted from CV */
  personal: {
    fullName?: string;
    nameBn?: string;
    nameEn?: string;
    fatherName?: string;
    fatherNameBn?: string;
    motherName?: string;
    motherNameBn?: string;
    dateOfBirth?: string;
    gender?: string;
    nationality?: string;
    religion?: string;
    bloodGroup?: string;
    email?: string;
    phone?: string;
  };
  /** Identity details extracted from CV */
  identity: {
    nid?: string;
    passport?: string;
    birthReg?: string;
  };
  /** Address details extracted from CV */
  address: {
    presentAddress?: string;
    permanentAddress?: string;
    presentDivision?: string;
    presentDistrict?: string;
    presentUpazila?: string;
    presentPostcode?: string;
    permanentDivision?: string;
    permanentDistrict?: string;
    permanentUpazila?: string;
    permanentPostcode?: string;
  };
  /** Education records extracted from CV */
  education: {
    exam?: string;
    result?: string;
    year?: string;
    board?: EducationBoard;
    roll?: string;
    registration?: string;
    institution?: string;
  }[];
  /** Experience records extracted from CV */
  experience: {
    title?: string;
    company?: string;
    from?: string;
    to?: string;
    responsibilities?: string;
  }[];
  /** Custom/extra fields extracted from CV */
  customFields: Record<string, string>;
  /** OCR confidence score (0-1) */
  confidence: number;
  /** Whether the import result requires user review */
  requiresReview: boolean;
}

/**
 * Import a CV PDF and extract profile data using local OCR.
 * All processing happens in the browser - no data leaves the device.
 * 
 * @param file The CV PDF file to import
 * @param options Import options
 * @returns Promise resolving to the import result
 */
export async function importCvPdf(
  _file: File,
  _options: CvImportOptions = {}
): Promise<CvImportResult> {
  // Validate file type
  // Note: _file and _options are intentionally unused in this skeleton;
  // actual PDF import + OCR integration would use these values.
  // throws if invalid format is detected at the call site.

  // TODO: Integrate OCR engine (Tesseract.js, etc.) to extract text from PDF pages
  // const ocr = await import('tesseract.js');
  // ... extract text ...

  // Build the import result from OCR text
  const result: CvImportResult = {
    personal: {},
    identity: {},
    address: {},
    education: [],
    experience: [],
    customFields: {},
    confidence: 0,
    requiresReview: true,
  };

  return result;
}

/**
 * Validate an OCR-extracted field value against expected patterns.
 * Returns the cleaned/normalized value or null if validation fails.
 */
export function validateCvField(
  value: string,
  fieldType: 'name' | 'date' | 'id' | 'address' | 'phone' | 'email'
): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  switch (fieldType) {
    case 'name':
      return trimmed.length > 2 ? trimmed : null;
    case 'date':
      // Basic date format check (YYYY-MM-DD or DD/MM/YYYY)
      const datePattern = /^\d{4}-\d{2}-\d{2}$|^\d{2}\/\d{2}\/\d{4}$/;
      return datePattern.test(trimmed) ? trimmed : null;
    case 'id':
      // NID: 10-12 digits, Passport: alphanumeric
      const idPattern = /^[0-9]{10,12}$|^[A-Za-z0-9]{6,}$/;
      return idPattern.test(trimmed) ? trimmed : null;
    case 'address':
      return trimmed.length > 5 ? trimmed : null;
    case 'phone':
      // Bangladesh phone number: 11 digits starting with 01
      const phonePattern = /^01[3-9]\d{8}$/;
      return phonePattern.test(trimmed) ? trimmed : null;
    case 'email':
      // Basic email validation
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      return emailPattern.test(trimmed) ? trimmed : null;
    default:
      return trimmed;
  }
}

/**
 * Map an OCR-extracted education entry to the AbedonFill canonical education record format.
 */
export function mapOcrEducation(edu: ExtractedEducation): EducationRecord {
  return {
    exam: edu.exam,
    result: edu.result,
    year: edu.year,
    roll: edu.roll,
    registration: edu.registration,
    organization: edu.institution,
  };
}

/**
 * Map an OCR-extracted experience entry to the AbedonFill canonical experience record format.
 */
export function mapOcrExperience(exp: ExtractedExperience): ExperienceRecord {
  return {
    title: exp.title,
    company: exp.company,
    from: exp.from,
    to: exp.to,
    responsibilities: exp.responsibilities,
  };
}