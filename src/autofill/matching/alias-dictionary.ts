export interface AliasDictionaryEntry {
  alias: string;
  canonical: string;
}

export interface AliasDictionary {
  version: string;
  entries: ReadonlyArray<AliasDictionaryEntry>;
}

export function normalizeLabel(text: string): string {
  if (typeof text !== 'string') {
    return '';
  }
  let result = text.normalize('NFC');
  result = result.replace(/\s+/g, ' ').trim();
  result = result.toLowerCase();
  result = result.replace(/['\"`]/g, '');
  // Colons, asterisks and brackets are decoration on real-world labels
  // ("Email address:", "* Phone", "Name (required)"). Keep underscores and
  // hyphens because the dictionary uses them as distinct aliases.
  result = result.replace(/[*:;,.!?()[\]{}।]+/g, ' ');
  return result.replace(/\s+/g, ' ').trim();
}

export const aliasDictionary: AliasDictionary = {
  version: '1.0.0',
  entries: [
    // Personal information - English aliases
    { alias: 'full name', canonical: 'fullName' },
    { alias: 'full_name', canonical: 'fullName' },
    { alias: 'fullname', canonical: 'fullName' },
    { alias: 'name', canonical: 'fullName' },
    { alias: 'candidate name', canonical: 'fullName' },
    { alias: 'candidates name', canonical: 'fullName' },
    { alias: 'applicant name', canonical: 'fullName' },
    { alias: 'name of applicant', canonical: 'fullName' },
    { alias: 'first name', canonical: 'firstName' },
    { alias: 'first_name', canonical: 'firstName' },
    { alias: 'given name', canonical: 'firstName' },
    { alias: 'last name', canonical: 'lastName' },
    { alias: 'last_name', canonical: 'lastName' },
    { alias: 'surname', canonical: 'lastName' },
    { alias: 'family name', canonical: 'lastName' },

    // Bangla personal aliases
    { alias: 'নাম', canonical: 'nameBn' },
    { alias: 'নাম Full', canonical: 'nameBn' },
    { alias: 'পূর্তি নাম', canonical: 'nameBn' },

    // Name English
    { alias: 'english name', canonical: 'nameEn' },
    { alias: 'english_name', canonical: 'nameEn' },
    { alias: 'en name', canonical: 'nameEn' },

    // Nation / Country (singular/plural disambiguation)
    { alias: 'nation', canonical: 'country' },

    // Date of birth
    { alias: 'date of birth', canonical: 'dateOfBirth' },
    { alias: 'dob', canonical: 'dateOfBirth' },
    { alias: 'birth date', canonical: 'dateOfBirth' },
    { alias: 'birthday', canonical: 'dateOfBirth' },
    { alias: 'birth_date', canonical: 'dateOfBirth' },
    { alias: 'জন্ম তারিখ', canonical: 'dateOfBirth' },
    { alias: 'জন্ম_date', canonical: 'dateOfBirth' },

    // Gender
    { alias: 'gender', canonical: 'gender' },
    { alias: 'sex', canonical: 'gender' },
    { alias: 'l gender', canonical: 'gender' },
    { alias: 'Male', canonical: 'gender' },
    { alias: 'Female', canonical: 'gender' },

    // Nationality
    { alias: 'nationality', canonical: 'nationality' },
    { alias: 'country of citizenship', canonical: 'nationality' },
    { alias: 'নacionality', canonical: 'nationality' },
    { alias: 'দেশ', canonical: 'nationality' },
        // Email
    { alias: 'email', canonical: 'email' },
    { alias: 'e-mail', canonical: 'email' },
    { alias: 'e_mail', canonical: 'email' },
    { alias: 'email address', canonical: 'email' },
    { alias: 'ইমেইল', canonical: 'email' },
    { alias: 'email address bn', canonical: 'email' },

    // Mobile/Phone
    { alias: 'mobile', canonical: 'mobile' },
    { alias: 'phone', canonical: 'mobile' },
    { alias: 'phone number', canonical: 'mobile' },
    { alias: 'mobile number', canonical: 'mobile' },
    { alias: 'cell', canonical: 'mobile' },
    { alias: 'portable', canonical: 'mobile' },
    { alias: 'mobile phone', canonical: 'mobile' },
    { alias: 'সেলुलায়ার', canonical: 'mobile' },
    { alias: 'মোবাইল', canonical: 'mobile' },
    { alias: 'ফোন', canonical: 'mobile' },

    // Alternate phone
    { alias: 'alternate phone', canonical: 'alternatePhone' },
    { alias: 'alternate_phone', canonical: 'alternatePhone' },
    { alias: 'second phone', canonical: 'alternatePhone' },
    { alias: 'second_phone', canonical: 'alternatePhone' },
    { alias: 'alternative phone', canonical: 'alternatePhone' },
    { alias: 'অনুষ্ঠান ফোন', canonical: 'alternatePhone' },

    // Address - English
    { alias: 'present address', canonical: 'presentAddress' },
    { alias: 'permanent address', canonical: 'permanentAddress' },
    { alias: 'address', canonical: 'presentAddress' },
    { alias: 'street', canonical: 'presentAddress' },
    { alias: 'street address', canonical: 'presentAddress' },

    // Address - Bangla
    { alias: 'বর্তমান ঠিকানা', canonical: 'presentAddress' },
    { alias: 'স্থায়ী ঠিকানা', canonical: 'permanentAddress' },
    { alias: 'ঠিকানা', canonical: 'presentAddress' },

    // Division
    { alias: 'division', canonical: 'division' },
    { alias: 'division name', canonical: 'division' },
    { alias: 'বিভাগ', canonical: 'division' },

    // District
    { alias: 'district', canonical: 'district' },
    { alias: 'district name', canonical: 'district' },
    { alias: 'জেলা', canonical: 'district' },

    // Upazila
    { alias: 'upazila', canonical: 'upazila' },
    { alias: 'upazila name', canonical: 'upazila' },
    { alias: 'thana', canonical: 'upazila' },
    { alias: 'Upazilla', canonical: 'upazila' },

    // Postcode/ZIP
    { alias: 'postcode', canonical: 'postcode' },
    { alias: 'zip', canonical: 'postcode' },
    { alias: 'zip code', canonical: 'postcode' },
    { alias: 'postal code', canonical: 'postcode' },
    { alias: 'pincode', canonical: 'postcode' },
    { alias: 'post code', canonical: 'postcode' },
    { alias: 'পোস্টাল কোড', canonical: 'postcode' },

    // Country
    { alias: 'country', canonical: 'country' },

    // Education
    { alias: 'exam', canonical: 'exam' },
    { alias: 'qualification', canonical: 'exam' },
    { alias: 'degree', canonical: 'exam' },
    { alias: 'শিক্ষাবirge', canonical: 'exam' },
    { alias: 'result', canonical: 'result' },
    { alias: 'grade', canonical: 'result' },
    { alias: 'gpa', canonical: 'result' },
    { alias: 'year of passing', canonical: 'year' },
    { alias: 'passing year', canonical: 'year' },
    { alias: 'passing_year', canonical: 'year' },
    { alias: 'year', canonical: 'year' },
    { alias: 'roll number', canonical: 'roll' },
    { alias: 'roll', canonical: 'roll' },
    { alias: 'registration number', canonical: 'registration' },
    { alias: 'registration', canonical: 'registration' },

    // Experience
    { alias: 'organization', canonical: 'organization' },
    { alias: 'company', canonical: 'organization' },
    { alias: 'employer', canonical: 'organization' },
    { alias: 'title', canonical: 'title' },
    { alias: 'position', canonical: 'title' },
    { alias: 'job title', canonical: 'title' },
    { alias: 'from date', canonical: 'from' },
    { alias: 'start date', canonical: 'from' },
    { alias: 'from_date', canonical: 'from' },
    { alias: 'to date', canonical: 'to' },
    { alias: 'end date', canonical: 'to' },
    { alias: 'to_date', canonical: 'to' },
    { alias: 'responsibilities', canonical: 'responsibilities' },
    { alias: 'job description', canonical: 'responsibilities' },
    { alias: 'designation', canonical: 'title' },
    { alias: 'reference', canonical: 'reference' },

    // Skills
    { alias: 'skill', canonical: 'name' },
    { alias: 'skills', canonical: 'skills' },
    { alias: 'languages', canonical: 'languages' },
    { alias: 'skill name', canonical: 'name' },
    { alias: 'skillset', canonical: 'name' },
    { alias: 'category', canonical: 'category' },
    { alias: 'technical', canonical: 'category' },
    { alias: 'language', canonical: 'category' },
    { alias: 'certification', canonical: 'category' },

    // Bangla forms. (The old English pseudo-aliases like "district_bn" were
    // removed: they collided with any field literally named "*_bn".)
    { alias: 'উপজেলা', canonical: 'upazila' },
    { alias: 'থানা', canonical: 'upazila' },
    { alias: 'পোস্ট কোড', canonical: 'postcode' },
    { alias: 'পিতার নাম', canonical: 'fatherBn' },
    { alias: 'মাতার নাম', canonical: 'motherBn' },
    { alias: 'স্ত্রীর নাম', canonical: 'spouseName' },
    { alias: 'কোটা', canonical: 'quota' },

    // Quota
    { alias: 'quotatype', canonical: 'quota' },

    // Family names (English forms; apostrophes are stripped by normalizeLabel,
    // so "Father's Name" arrives as "fathers name")
    { alias: 'fathers name', canonical: 'fatherName' },
    { alias: 'father name', canonical: 'fatherName' },
    { alias: 'mothers name', canonical: 'motherName' },
    { alias: 'mother name', canonical: 'motherName' },
    { alias: 'spouse name', canonical: 'spouseName' },

    // Identity extras
    { alias: 'blood group', canonical: 'bloodGroup' },
    { alias: 'marital status', canonical: 'maritalStatus' },
    { alias: 'পূর্ণ নাম', canonical: 'fullName' },

    // Education — SSC
    { alias: 'ssc exam', canonical: 'sscExam' },
    { alias: 'ssc roll', canonical: 'sscRoll' },
    { alias: 'ssc group', canonical: 'sscGroup' },
    { alias: 'ssc board', canonical: 'sscBoard' },
    { alias: 'ssc result', canonical: 'sscResult' },
    { alias: 'ssc year', canonical: 'sscYear' },
    { alias: 'ssc passing year', canonical: 'sscYear' },

    // Education — HSC
    { alias: 'hsc exam', canonical: 'hscExam' },
    { alias: 'hsc roll', canonical: 'hscRoll' },
    { alias: 'hsc group', canonical: 'hscGroup' },
    { alias: 'hsc board', canonical: 'hscBoard' },
    { alias: 'hsc result', canonical: 'hscResult' },
    { alias: 'hsc year', canonical: 'hscYear' },
    { alias: 'hsc passing year', canonical: 'hscYear' },

    // Education — Graduation / Masters
    { alias: 'graduation exam', canonical: 'graExam' },
    { alias: 'graduation result', canonical: 'graResult' },
    { alias: 'graduation year', canonical: 'graYear' },
    { alias: 'masters result', canonical: 'masResult' },
    { alias: 'masters exam', canonical: 'masExam' },
    { alias: 'masters year', canonical: 'masYear' },

    // Identity / contact extras
    { alias: 'nid', canonical: 'nid' },
    { alias: 'national id', canonical: 'nid' },
    { alias: 'national id number', canonical: 'nid' },
    { alias: 'passport', canonical: 'passport' },
    { alias: 'passport number', canonical: 'passport' },
    { alias: 'birth registration', canonical: 'birthRegNo' },
    { alias: 'birth registration number', canonical: 'birthRegNo' },
    { alias: 'post office', canonical: 'post' },
    { alias: 'present post office', canonical: 'post' },
    { alias: 'professional summary', canonical: 'professionalSummary' },
    { alias: 'career summary', canonical: 'professionalSummary' },
    { alias: 'summary', canonical: 'professionalSummary' },
    { alias: 'objective', canonical: 'professionalSummary' },
    { alias: 'career objective', canonical: 'professionalSummary' },
    { alias: 'firstname', canonical: 'firstName' },
    { alias: 'lastname', canonical: 'lastName' },
    { alias: 'telephone', canonical: 'mobile' },
    { alias: 'cell phone', canonical: 'mobile' },
    { alias: 'home phone', canonical: 'mobile' },
    { alias: 'confirm mobile', canonical: 'mobileConfirm' },
    { alias: 'confirm mobile number', canonical: 'mobileConfirm' },
    { alias: 'state', canonical: 'division' },
    { alias: 'city', canonical: 'district' },
    { alias: 'religion', canonical: 'religion' },
    { alias: 'care of', canonical: 'careOf' },
    { alias: 'computer efficiency', canonical: 'experienceComputer' },
    { alias: 'efficiency in word email fax', canonical: 'experienceComputer' },
    { alias: 'computer literacy', canonical: 'experienceComputer' },
    { alias: 'typing speed', canonical: 'experienceSatlipi' },
    { alias: 'gra institute', canonical: 'graInstitute' },
    { alias: 'gra exam', canonical: 'graExam' },
    { alias: 'gra result', canonical: 'graResult' },
    { alias: 'gra year', canonical: 'graYear' },
    { alias: 'mas institute', canonical: 'masInstitute' },
    { alias: 'mas exam', canonical: 'masExam' },
    { alias: 'mas result', canonical: 'masResult' },
    { alias: 'mas year', canonical: 'masYear' },
    { alias: 'ssc', canonical: 'sscExam' },
    { alias: 'hsc', canonical: 'hscExam' },
  ],
};

export function lookupCanonical(alias: string, dictionary: Readonly<AliasDictionary> = aliasDictionary): string | undefined {
  const normalized = normalizeLabel(alias);
  for (const entry of dictionary.entries) {
    if (normalizeLabel(entry.alias) === normalized) {
      return entry.canonical;
    }
  }
  return undefined;
}

export function lookupAllMatches(alias: string, dictionary: Readonly<AliasDictionary> = aliasDictionary): ReadonlyArray<string> {
  const normalized = normalizeLabel(alias);
  const matches: Array<string> = [];
  for (const entry of dictionary.entries) {
    if (normalizeLabel(entry.alias) === normalized) {
      matches.push(entry.canonical);
    }
  }
  return matches;
}