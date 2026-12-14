/**
 * Project: AbedonFill
 * Module: Teletalk Field Mapping
 * Purpose: Field map for Teletalk government job application forms.
 * Adapted from reference implementation for AbedonFill canonical schema.
 * Version: 1.0.0
 */

export const TELETALK_EXACT_FIELD_MAP: Record<string, string> = {
  // Personal information
  name: 'fullName',
  name_bn: 'nameBn',
  father: 'fatherName',
  father_bn: 'fatherBn',
  mother: 'motherName',
  mother_bn: 'motherBn',
  dob: 'dateOfBirth',
  nationality: 'nationality',
  religion: 'religion',
  gender: 'gender',
  nid_no: 'nidNo',
  breg_no: 'birthRegNo',
  passport_no: 'passportNo',
  marital_status: 'maritalStatus',
  spouse_name: 'spouseName',
  mobile: 'mobile',
  confirm_mobile: 'mobileConfirm',
  email: 'email',
  quota: 'quota',
  quota_details: 'quotaDetails',
  dep_status: 'depStatus',
  present_careof: 'presentCareOf',
  present_village: 'presentAddress',
  present_district: 'presentDistrict',
  present_upazila: 'presentUpazila',
  present_post: 'presentPost',
  present_postcode: 'presentPostcode',
  same_as_present: 'sameAsPresent',
  permanent_careof: 'permanentCareOf',
  permanent_village: 'permanentAddress',
  permanent_district: 'permanentDistrict',
  permanent_upazila: 'permanentUpazila',
  permanent_post: 'permanentPost',
  permanent_postcode: 'permanentPostcode',

  // Education section
  ssc_exam: 'sscExam',
  ssc_roll: 'sscRoll',
  ssc_group: 'sscGroup',
  ssc_group_other: 'sscGroupOther',
  ssc_board: 'sscBoard',
  ssc_board_other: 'sscBoardOther',
  ssc_result_type: 'sscResultType',
  ssc_result: 'sscResult',
  ssc_year: 'sscYear',

  hsc_exam: 'hscExam',
  hsc_roll: 'hscRoll',
  hsc_group: 'hscGroup',
  hsc_group_other: 'hscGroupOther',
  hsc_board: 'hscBoard',
  hsc_board_other: 'hscBoardOther',
  hsc_result_type: 'hscResultType',
  hsc_result: 'hscResult',
  hsc_year: 'hscYear',

  gra_exam: 'graExam',
  gra_institute: 'graInstitute',
  gra_subject: 'graSubject',
  gra_result_type: 'graResultType',
  gra_result: 'graResult',
  gra_year: 'graYear',
  gra_duration: 'graDuration',

  mas_exam: 'masExam',
  mas_institute: 'masInstitute',
  mas_subject: 'masSubject',
  mas_result_type: 'masResultType',
  mas_result: 'masResult',
  mas_year: 'masYear',
  mas_duration: 'masDuration',

  // Other qualifications / experience arrays
  'other_exp[0][value]': 'experienceComputer',
  'other_exp[1][value]': 'experienceSatlipi',
};

/**
 * Check if the current hostname is a Teletalk domain.
 */
export function isTeletalkHostname(hostname: string): boolean {
  const isDemo =
    hostname === 'localhost' ||
    hostname.includes('run.app') ||
    hostname.includes('localhost');
  return isDemo;
}

/**
 * Resolve a Teletalk form field name/ID to the AbedonFill canonical field name.
 */
export function resolveTeletalkFieldKey(nameAttr: string | null, idAttr: string | null): string | null {
  if (nameAttr && TELETALK_EXACT_FIELD_MAP[nameAttr]) {
    return TELETALK_EXACT_FIELD_MAP[nameAttr];
  }
  if (idAttr && TELETALK_EXACT_FIELD_MAP[idAttr]) {
    return TELETALK_EXACT_FIELD_MAP[idAttr];
  }
  return null;
}