/** Bangla and English message catalog for AbedonFill.
 *  All UI strings are extracted here so the extension can be
 *  fully translatable without code changes.
 *  Currently supports: Bengali (bn) and English (en).
 */

export type Language = 'en' | 'bn';

let currentLanguage: Language = 'en';

export function getLanguage(): Language {
  return currentLanguage;
}

export async function setLanguage(lang: Language): Promise<void> {
  currentLanguage = lang;
  await chrome.storage.local.set({ language: lang });
}

export async function initializeLanguage(): Promise<Language> {
  const result = await chrome.storage.local.get(['language']);
  const stored = result.language as Language | undefined;
  if (stored && (stored === 'en' || stored === 'bn')) {
    currentLanguage = stored;
  } else {
    currentLanguage = 'en';
    await chrome.storage.local.set({ language: 'en' });
  }
  return currentLanguage;
}

const catalog: Record<string, { en: string; bn: string }> = {
  // Main UI
  appName: { en: 'AbedonFill', bn: 'অবেদন ফিল' },

  // Popup
  popupTitle: { en: 'AbedonFill', bn: 'অবেদন ফিল' },
  inspectPageBtn: { en: 'Inspect Current Page', bn: 'বর্তমানেOpened page inspection' },
  fillPreviewBtn: { en: 'Fill Preview', bn: 'ভর preview দেখুন' },

  // Options
  optionsTitle: { en: 'Options', bn: 'পছন্দ' },
  languageLabel: { en: 'Language', bn: 'ভাষা' },
  languageEnglish: { en: 'English', bn: 'ইংরেজি' },
  languageBangla: { en: 'Bangla', bn: 'বাংলা' },

  // Sidepanel
  sidepanelTitle: { en: 'AbedonFill', bn: 'অবেদন ফিল' },
  sidepanelSubtitle: { en: 'Job application autofill', bn: 'কর্ম আবেদন স্বয়ংক্রি-full fill' },

  // Form field labels (from canonical schema)
  fullName: { en: 'Full Name', bn: 'পুরনামা' },
  nameBn: { en: 'Name (Bangla)', bn: 'নাম (বাংলা)' },
  nameEn: { en: 'Name (English)', bn: 'নাম (ইংরেজি)' },
  dateOfBirth: { en: 'Date of Birth', bn: 'জন্ম তারিখ' },
  gender: { en: 'Gender', bn: 'লিং' },
  nationality: { en: 'Nationality', bn: 'নacionality' },
  email: { en: 'Email', bn: 'ইমেইল' },
  phone: { en: 'Phone', bn: 'ফোন' },
  presentAddress: { en: 'Present Address', bn: 'বর্তমান ঠিকানা' },
  permanentAddress: { en: 'Permanent Address', bn: 'নিজে থাকা ঠিকানা' },

  // Fill plan status
  confirmed: { en: 'Confirmed', bn: 'পুষ্টিব strengthen' },
  needsReview: { en: 'Needs Review', bn: 'পর্যালোচনা প্রয়োজন' },
  skipped: { en: 'Skipped', bn: 'স্কিপ' },

  // Buttons and actions
  approveFill: { en: 'Approve and Fill', bn: 'ম খমোদন করুন এবং Bharen' },
  cancel: { en: 'Cancel', bn: 'বাতিল' },
  addAnotherEntry: { en: 'Add Another Entry', bn: 'অন্য একটি প্রবেশ accession' },

  // Status messages
  formDetected: { en: 'Form detected', bn: 'ফর্ম আব detectors discovered' },
  fillingInProgress: { en: 'Filling in progress', bn: 'ভর প্রক্রিয়া চল đang' },
  fillCompleted: { en: 'Fill completed', bn: 'ভর সম্পন্ন' },
  noFillPlan: { en: 'No fill plan available', bn: 'ভর পরিকল্পনা নেই' },
};

/** Translate a message key to the current language */
export function translate(key: keyof typeof catalog): string {
  const entry = catalog[key];
  if (!entry) return String(key);
  return currentLanguage === 'bn' ? entry.bn : entry.en;
}

/** Translate a message with optional sprintf-style formatting */
export function translatef(key: keyof typeof catalog, ...args: string[]): string {
  const text = translate(key);
  // Simple placeholder replacement: {0}, {1}, etc.
  return text.replace(/{(\d+})/g, (_, i) => args[Number(i)] || `{${i}}`);
}

/** Get all available languages */
export function getAvailableLanguages(): { code: Language; name: string; nativeName: string }[] {
  return [
    { code: 'en', name: 'English', nativeName: 'English' },
    { code: 'bn', name: 'Bangla', nativeName: 'বাংলা' },
  ];
}