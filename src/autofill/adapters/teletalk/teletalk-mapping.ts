/**
 * Teletalk field map for government job application forms.
 *
 * Teletalk application pages use short, stable name/id attributes
 * (`present_careof`, `ssc_board`, `job[0][organization]`, …). The map is only
 * consulted by the Teletalk adapter, so these specific rules never leak into
 * the universal matcher.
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
  nid_no: 'nid',
  breg_no: 'birthRegNo',
  passport_no: 'passport',
  marital_status: 'maritalStatus',
  spouse_name: 'spouseName',
  mobile: 'mobile',
  confirm_mobile: 'mobileConfirm',
  email: 'email',
  quota: 'quota',
  quota_details: 'quotaDetails',
  dep_status: 'depStatus',

  // Present address
  present_careof: 'presentCareOf',
  present_village: 'presentLine',
  present_district: 'presentDistrict',
  present_upazila: 'presentUpazila',
  present_post: 'presentPost',
  present_postcode: 'presentPostcode',

  // Permanent address
  permanent_careof: 'permanentCareOf',
  permanent_village: 'permanentLine',
  permanent_district: 'permanentDistrict',
  permanent_upazila: 'permanentUpazila',
  permanent_post: 'permanentPost',
  permanent_postcode: 'permanentPostcode',

  // Education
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

  // Section gates and other qualifications
  if_applicable_mas: 'hasMasters',
  if_applicable_exp: 'hasExperience',
  'other_exp[0][value]': 'hasProgrammingSkills',
  'other_exp[1][value]': 'experienceSatlipi',
};

/** Select controls whose name is a Yes/No gate for a detail field. */
export const TELETALK_SELECT_GATES: Record<string, string> = {
  nid: 'hasNid',
  breg: 'hasBirthRegNo',
  passport: 'hasPassport',
};

/** Indexed/repeated fields (job rows) that a static name map cannot list. */
const TELETALK_PATTERN_FIELD_MAP: Array<[RegExp, string]> = [
  [/^job\[\d+\]\[job_start_date\]$/, 'from'],
  [/^job\[\d+\]\[job_end_date\]$/, 'to'],
  [/^job\[\d+\]\[designation\]$/, 'title'],
  [/^job\[\d+\]\[organization\]$/, 'organization'],
  [/^job\[\d+\]\[office_address\]$/, 'officeAddress'],
  [/^job\[\d+\]\[job_description\]$/, 'responsibilities'],
  [/^job\[\d+\]\[currently_working\]$/, 'currentlyWorking'],
];

/**
 * Resolve a Teletalk form field name/ID to an AbedonFill canonical field.
 */
export function resolveTeletalkFieldKey(nameAttr: string | null, idAttr: string | null): string | null {
  if (nameAttr && TELETALK_EXACT_FIELD_MAP[nameAttr]) return TELETALK_EXACT_FIELD_MAP[nameAttr];
  if (idAttr && TELETALK_EXACT_FIELD_MAP[idAttr]) return TELETALK_EXACT_FIELD_MAP[idAttr];
  for (const attribute of [nameAttr, idAttr]) {
    if (!attribute) continue;
    for (const [pattern, canonical] of TELETALK_PATTERN_FIELD_MAP) {
      if (pattern.test(attribute)) return canonical;
    }
  }
  return null;
}
