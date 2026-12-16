/**
 * English/Bangla message catalog for AbedonFill — the single localization
 * system for every extension surface (popup, options, side panel).
 *
 * Language preference persists in chrome.storage.local (`language` key) and
 * stays in sync across surfaces via chrome.storage.onChanged. React
 * components subscribe with useLanguage() and re-render immediately when
 * the preference changes anywhere. initializeLanguage() should be awaited
 * before first meaningful render (the hook exposes a `ready` flag) so a
 * saved Bangla preference does not flash English first.
 */
import { useEffect, useState } from 'react';

export type Language = 'en' | 'bn';

let currentLanguage: Language = 'en';
let initialized = false;
let initPromise: Promise<Language> | null = null;
const listeners = new Set<() => void>();
let storageListenerRegistered = false;

function notify(): void {
  listeners.forEach((cb) => cb());
}

function ensureStorageListener(): void {
  if (storageListenerRegistered) return;
  storageListenerRegistered = true;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    const langChange = changes.language;
    if (langChange && (langChange.newValue === 'en' || langChange.newValue === 'bn')) {
      if (langChange.newValue !== currentLanguage) {
        currentLanguage = langChange.newValue;
        notify();
      }
    }
  });
}

export function getLanguage(): Language {
  return currentLanguage;
}

export async function setLanguage(lang: Language): Promise<void> {
  currentLanguage = lang;
  await chrome.storage.local.set({ language: lang });
  notify();
}

export async function initializeLanguage(): Promise<Language> {
  if (initPromise) return initPromise;
  ensureStorageListener();
  initPromise = (async () => {
    const result = await chrome.storage.local.get(['language']);
    const stored = result.language as Language | undefined;
    currentLanguage = stored === 'bn' ? 'bn' : 'en';
    if (stored !== 'en' && stored !== 'bn') {
      await chrome.storage.local.set({ language: 'en' });
    }
    initialized = true;
    notify();
    return currentLanguage;
  })();
  return initPromise;
}

export function subscribeLanguage(cb: (lang: Language) => void): () => void {
  ensureStorageListener();
  const wrap = () => cb(currentLanguage);
  listeners.add(wrap);
  return () => {
    listeners.delete(wrap);
  };
}

/** React hook: current language + whether the saved preference has loaded. */
export function useLanguage(): [Language, boolean] {
  const [lang, setLang] = useState<Language>(currentLanguage);
  const [ready, setReady] = useState(initialized);
  useEffect(() => {
    let alive = true;
    const unsubscribe = subscribeLanguage((l) => {
      if (alive) setLang(l);
    });
    initializeLanguage().then(() => {
      if (alive) {
        setLang(currentLanguage);
        setReady(true);
      }
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);
  return [lang, ready];
}

const catalog: Record<string, { en: string; bn: string }> = {
  /* ---------------- common ---------------- */
  'common.loading': { en: 'Loading…', bn: 'লোড হচ্ছে…' },
  'common.lock': { en: 'Lock', bn: 'লক করুন' },
  'common.cancel': { en: 'Cancel', bn: 'বাতিল' },
  'common.delete': { en: 'Delete', bn: 'মুছে ফেলুন' },
  'common.edit': { en: 'Edit', bn: 'সম্পাদনা' },
  'common.copy': { en: 'Copy', bn: 'কপি করুন' },
  'common.remove': { en: 'Remove', bn: 'সরিয়ে ফেলুন' },
  'common.minutes': { en: '{0} minutes', bn: '{0} মিনিট' },

  /* ---------------- popup ---------------- */
  'popup.tagline': { en: 'Fill job applications from your saved profiles.', bn: 'আপনার সংরক্ষিত প্রোফাইল দিয়ে চাকরির আবেদন পূরণ করুন।' },
  'popup.vaultLocked': { en: 'Vault locked', bn: 'ভল্ট লক করা আছে' },
  'popup.vaultLockedHint': { en: 'Enter your master passphrase to continue.', bn: 'চালিয়ে যেতে আপনার মাস্টার পাসফ্রেজ দিন।' },
  'popup.vaultCreateHint': { en: 'Set a master passphrase to create your encrypted vault.', bn: 'আপনার এনক্রিপ্টেড ভল্ট তৈরি করতে একটি মাস্টার পাসফ্রেজ সেট করুন।' },
  'popup.passphraseLabel': { en: 'Master passphrase', bn: 'মাস্টার পাসফ্রেজ' },
  'popup.passphrasePlaceholder': { en: 'Master passphrase', bn: 'মাস্টার পাসফ্রেজ' },
  'popup.unlock': { en: 'Unlock', bn: 'আনলক করুন' },
  'popup.createVault': { en: 'Create vault & unlock', bn: 'ভল্ট তৈরি করে আনলক করুন' },
  'popup.lockNote': { en: 'Your information is encrypted and stays on this device. There is no password recovery if you lose the passphrase, so keep it safe.', bn: 'আপনার তথ্য এনক্রিপ্টেড থাকে এবং এই ডিভাইসেই থাকে। পাসফ্রেজ হারালে তা উদ্ধারের কোনো উপায় নেই, তাই সাবধানে রাখুন।' },
  'popup.autoLocked': { en: 'Your vault locked automatically after a period of inactivity. Enter your passphrase to continue.', bn: 'কিছুক্ষণ নিষ্ক্রিয় থাকার পর আপনার ভল্ট স্বয়ংক্রিয়ভাবে লক হয়ে গেছে। চালিয়ে যেতে আপনার পাসফ্রেজ দিন।' },
  'popup.wrongPassphrase': { en: 'Wrong passphrase. Please try again.', bn: 'ভুল পাসফ্রেজ। আবার চেষ্টা করুন।' },
  'popup.showPassphrase': { en: 'Show passphrase', bn: 'পাসফ্রেজ দেখুন' },
  'popup.hidePassphrase': { en: 'Hide passphrase', bn: 'পাসফ্রেজ লুকান' },
  'popup.stepProfile': { en: 'Profile', bn: 'প্রোফাইল' },
  'popup.stepInspect': { en: 'Inspect page', bn: 'পেজ പരീക്ഷা করুন' },
  'popup.stepReview': { en: 'Review & fill', bn: 'পর্যালোচনা ও পূরণ' },
  'popup.searchPlaceholder': { en: 'Search by name or mobile…', bn: 'নাম বা মোবাইল দিয়ে খুঁজুন…' },
  'popup.searchAria': { en: 'Search profiles', bn: 'প্রোফাইল খুঁজুন' },
  'popup.activeProfile': { en: 'Active profile', bn: 'সক্রিয় প্রোফাইল' },
  'popup.noMatch': { en: 'No profiles match your search.', bn: 'আপনার খোঁজের সাথে কোনো প্রোফাইল মিলছে না।' },
  'popup.noProfilesTitle': { en: 'No profiles yet', bn: 'এখনও কোনো প্রোফাইল নেই' },
  'popup.noProfilesText': { en: 'Create a profile once, then fill applications in seconds.', bn: 'একবার প্রোফাইল তৈরি করুন, তারপর কয়েক সেকেন্ডেই আবেদন পূরণ করুন।' },
  'popup.createProfile': { en: 'Create a profile', bn: 'প্রোফাইল তৈরি করুন' },
  'popup.inspectButton': { en: 'Inspect this page', bn: 'এই পেজটি দেখুন' },
  'popup.inspectAgain': { en: 'Inspect again', bn: 'আবার দেখুন' },
  'popup.inspectHint': { en: 'AbedonFill needs access to this site to read the form. Nothing is uploaded.', bn: 'ফর্মটি পড়তে AbedonFill-এর এই সাইটে অ্যাক্সেস প্রয়োজন। কিছুই আপলোড হয় না।' },
  'popup.inspecting': { en: 'Looking at this page…', bn: 'এই পেজটি দেখা হচ্ছে…' },
  'popup.buildingPlan': { en: 'Checking which fields match your profile…', bn: 'কোন কোন ফিল্ড আপনার প্রোফাইলের সাথে মিলছে তা দেখা হচ্ছে…' },
  'popup.noFields': { en: 'No form fields found on this page. Open an application form and try again.', bn: 'এই পেজে কোনো ফর্ম ফিল্ড পাওয়া যায়নি। একটি আবেদন ফর্ম খুলে আবার চেষ্টা করুন।' },
  'popup.noMatches': { en: 'No fields on this page match your profile yet.', bn: 'এই পেজের কোনো ফিল্ড এখনও আপনার প্রোফাইলের সাথে মিলছে না।' },
  'popup.fillButton': { en: 'Fill the form', bn: 'ফর্মটি পূরণ করুন' },
  'popup.filling': { en: 'Filling…', bn: 'পূরণ করা হচ্ছে…' },
  'popup.reviewHint': { en: 'Fields marked “Needs review” belong to you — tick “Fill” only for ones you want to complete. Sensitive values are never shown here.', bn: '“পর্যালোচনা প্রয়োজন” চিহ্নিত ফিল্ডগুলো আপনার সিদ্ধান্তের জন্য — শুধু যেগুলো পূরণ করতে চান সেগুলোতেই “পূরণ করুন” টিক দিন। সংবেদনশীল মান এখানে কখনো দেখানো হয় না।' },
  'popup.chipReady': { en: 'Ready', bn: 'প্রস্তুত' },
  'popup.chipReview': { en: 'Needs review', bn: 'পর্যালোচনা প্রয়োজন' },
  'popup.chipSkipped': { en: 'Skipped', bn: 'এড়িয়ে যাওয়া হয়েছে' },
  'popup.approveLabel': { en: 'Fill', bn: 'পূরণ করুন' },
  'popup.manageProfiles': { en: 'Manage profiles', bn: 'প্রোফাইল পরিচালনা' },
  'popup.openSidePanel': { en: 'Open side panel', bn: 'সাইড প্যানেল খুলুন' },
  'popup.summaryLine': { en: '{0} ready · {1} need review · {2} skipped', bn: '{0}টি প্রস্তুত · {1}টি পর্যালোচনা প্রয়োজন · {2}টি এড়িয়ে যাওয়া হয়েছে' },
  'popup.doneSummary': { en: 'Filled {0} of {1} fields.', bn: '{1}টির মধ্যে {0}টি ফিল্ড পূরণ করা হয়েছে।' },
  'popup.doneReviewLeft': { en: ' {0} left unfilled for your review (inspect again to approve them).', bn: ' {0}টি আপনার পর্যালোচনার জন্য অসম্পূর্ণ রাখা হয়েছে (অনুমোদন করতে আবার দেখুন)।' },
  'popup.errPermission': { en: 'Site access was not allowed. AbedonFill needs permission to read this form — tap “Inspect this page” and choose Allow.', bn: 'সাইটে অ্যাক্সেসের অনুমতি দেওয়া হয়নি। এই ফর্মটি পড়তে AbedonFill-এর অনুমতি প্রয়োজন — “এই পেজটি দেখুন” বোতামে চাপ দিয়ে Allow বেছে নিন।' },
  'popup.errOpenForm': { en: 'Open a job application form in this tab first, then tap “Inspect this page”.', bn: 'আগে এই ট্যাবে একটি চাকরির আবেদন ফর্ম খুলুন, তারপর “এই পেজটি দেখুন” বোতামে চাপ দিন।' },
  'popup.errNoTab': { en: 'No active tab found. Open the application form tab first.', bn: 'কোনো সক্রিয় ট্যাব পাওয়া যায়নি। আগে আবেদন ফর্মের ট্যাবটি খুলুন।' },

  /* ---------------- side panel ---------------- */
  'side.subtitle': { en: 'Job application autofill', bn: 'চাকরির আবেদন অটোফিল' },
  'side.lockedText': { en: 'Vault is locked. Unlock it from the AbedonFill popup first, then reopen this panel.', bn: 'ভল্ট লক করা আছে। আগে AbedonFill পপআপ থেকে আনলক করুন, তারপর এই প্যানেলটি আবার খুলুন।' },
  'side.profile': { en: 'Profile', bn: 'প্রোফাইল' },
  'side.noProfiles': { en: 'No profiles saved yet — create one from Manage Profiles in the popup.', bn: 'এখনও কোনো প্রোফাইল সংরক্ষিত নেই — পপআপের “প্রোফাইল পরিচালনা” থেকে একটি তৈরি করুন।' },
  'side.inspect': { en: 'Inspect page', bn: 'পেজটি দেখুন' },
  'side.fill': { en: 'Fill confirmed fields', bn: 'নিশ্চিত ফিল্ডগুলো পূরণ করুন' },
  'side.detected': { en: 'Detected {0} fields.', bn: '{0}টি ফিল্ড পাওয়া গেছে।' },
  'side.noFields': { en: 'No form fields detected on this page.', bn: 'এই পেজে কোনো ফর্ম ফিল্ড পাওয়া যায়নি।' },
  'side.filledSummary': { en: 'Filled {0} of {1} fields.', bn: '{1}টির মধ্যে {0}টি ফিল্ড পূরণ করা হয়েছে।' },
  'side.reviewLeft': { en: ' ({0} need review in the fill plan)', bn: ' ({0}টি ফিল প্ল্যানে পর্যালোচনা প্রয়োজন)' },

  /* ---------------- options: shared/nav/gate ---------------- */
  'opt.brandSub': { en: 'Job application autofill', bn: 'চাকরির আবেদন অটোফিল' },
  'opt.navAria': { en: 'Main', bn: 'প্রধান' },
  'opt.navMenu': { en: 'Menu', bn: 'মেনু' },
  'pr.selectProfileAria': { en: 'Select this profile for editing', bn: 'সম্পাদনার জন্য এই প্রোফাইলটি নির্বাচন করুন' },
  'pr.selectedTag': { en: 'Selected', bn: 'নির্বাচিত' },
  'opt.vaultUnlocked': { en: 'Vault unlocked', bn: 'ভল্ট আনলক করা আছে' },
  'opt.lockVault': { en: 'Lock vault', bn: 'ভল্ট লক করুন' },
  'opt.navOverview': { en: 'Overview', bn: 'সারসংক্ষেপ' },
  'opt.navProfiles': { en: 'Profiles', bn: 'প্রোফাইল' },
  'opt.navDocuments': { en: 'Documents', bn: 'নথিপত্র' },
  'opt.navSecurity': { en: 'Vault & security', bn: 'ভল্ট ও নিরাপত্তা' },
  'opt.navBackup': { en: 'Backup & restore', bn: 'ব্যাকআপ ও পুনরুদ্ধার' },
  'opt.navAutofill': { en: 'Autofill & sites', bn: 'অটোফিল ও সাইট' },
  'opt.navLanguage': { en: 'Language', bn: 'ভাষা' },
  'opt.navPrivacy': { en: 'Privacy & about', bn: 'গোপনীয়তা ও সম্পর্কে' },
  'opt.gateUnlockTitle': { en: 'Unlock your vault', bn: 'আপনার ভল্ট আনলক করুন' },
  'opt.gateCreateTitle': { en: 'Create your vault', bn: 'আপনার ভল্ট তৈরি করুন' },
  'opt.gateUnlockHint': { en: 'Enter your master passphrase to open your encrypted profiles.', bn: 'আপনার এনক্রিপ্টেড প্রোফাইল খুলতে আপনার মাস্টার পাসফ্রেজ দিন।' },
  'opt.gateCreateHint': { en: 'Choose a master passphrase. It encrypts everything and never leaves this device — there is no password recovery, so please keep it safe.', bn: 'একটি মাস্টার পাসফ্রেজ বেছে নিন। এটিই সবকিছু এনক্রিপ্ট করে এবং কখনো এই ডিভাইস ছেড়ে যায় না — পাসওয়ার্ড পুনরুদ্ধারের কোনো উপায় নেই, তাই সাবধানে রাখুন।' },
  'opt.gateAutoLocked': { en: 'Your vault locked automatically after a period of inactivity. Enter your passphrase to continue.', bn: 'কিছুক্ষণ নিষ্ক্রিয় থাকার পর আপনার ভল্ট স্বয়ংক্রিয়ভাবে লক হয়ে গেছে। চালিয়ে যেতে আপনার পাসফ্রেজ দিন।' },
  'opt.gateUnlockBtn': { en: 'Unlock vault', bn: 'ভল্ট আনলক করুন' },

  /* ---------------- overview ---------------- */
  'ov.title': { en: 'Overview', bn: 'সারসংক্ষেপ' },
  'ov.sub': { en: 'Welcome back. Your profiles are encrypted on this device. Pick a profile, open a job form, and let AbedonFill do the typing.', bn: 'স্বাগতম। আপনার প্রোফাইল এই ডিভাইসেই এনক্রিপ্টেড থাকে। একটি প্রোফাইল বেছে নিন, একটি চাকরির ফর্ম খুলুন, আর AbedonFill-কে লিখতে দিন।' },
  'ov.vaultLabel': { en: 'Vault', bn: 'ভল্ট' },
  'ov.vaultValue': { en: 'Unlocked', bn: 'আনলক করা আছে' },
  'ov.vaultHint': { en: 'Profiles can be read and filled. Lock the vault when you step away.', bn: 'প্রোফাইল পড়া ও পূরণ করা যাবে। দূরে গেলে ভল্ট লক করুন।' },
  'ov.profilesHintEmpty': { en: 'Create your first profile — it takes a minute.', bn: 'আপনার প্রথম প্রোফাইল তৈরি করুন — মাত্র এক মিনিট লাগবে।' },
  'ov.profilesHint': { en: 'Select one in the popup before autofilling.', bn: 'অটোফিলের আগে পপআপে একটি বেছে নিন।' },
  'ov.newProfile': { en: 'New profile', bn: 'নতুন প্রোফাইল' },
  'ov.createProfile': { en: 'Create a profile', bn: 'প্রোফাইল তৈরি করুন' },
  'ov.sitesLabel': { en: 'Supported sites', bn: 'সমর্থিত সাইট' },
  'ov.sitesDedicated': { en: '{0} dedicated', bn: '{0}টি নিবেদিত' },
  'ov.sitesFallback': { en: 'Teletalk + generic', bn: 'টেলিটক + সাধারণ' },
  'ov.sitesHint': { en: 'Deep support for Teletalk (Bangladesh government jobs); basic matching works on other forms.', bn: 'টেলিটকের (বাংলাদেশ সরকারি চাকরি) জন্য গভীর সাপোর্ট; অন্য ফর্মগুলোতেও সাধারণ ম্যাচিং কাজ করে।' },
  'ov.viewSites': { en: 'View supported sites', bn: 'সমর্থিত সাইট দেখুন' },
  'ov.backupLabel': { en: 'Backup', bn: 'ব্যাকআপ' },
  'ov.backupValue': { en: 'Encrypted file', bn: 'এনক্রিপ্টেড ফাইল' },
  'ov.backupHint': { en: 'Export a portable backup you can restore on another device with your passphrase.', bn: 'একটি পোর্টেবল ব্যাকআপ এক্সপোর্ট করুন যা আপনার পাসফ্রেজ দিয়ে অন্য ডিভাইসে পুনরুদ্ধার করা যাবে।' },
  'ov.exportBackup': { en: 'Export backup', bn: 'ব্যাকআপ এক্সপোর্ট করুন' },
  'ov.howTitle': { en: 'How autofill works', bn: 'অটোফিল যেভাবে কাজ করে' },
  'ov.howSub': { en: 'Three small steps — AbedonFill never submits an application for you.', bn: 'তিনটি সহজ ধাপ — AbedonFill কখনো আপনার পক্ষ থেকে আবেদন জমা দেয় না।' },
  'ov.step1Title': { en: 'Choose a profile', bn: 'একটি প্রোফাইল বেছে নিন' },
  'ov.step1Text': { en: 'Open the AbedonFill popup and pick the profile you want to use.', bn: 'AbedonFill পপআপ খুলে আপনি যে প্রোফাইল ব্যবহার করতে চান তা বেছে নিন।' },
  'ov.step2Title': { en: 'Inspect & review', bn: 'দেখুন ও পর্যালোচনা করুন' },
  'ov.step2Text': { en: 'AbedonFill reads the form, matches fields, and shows you a review list first.', bn: 'AbedonFill ফর্মটি পড়ে, ফিল্ড মিলিয়ে, প্রথমে আপনাকে একটি পর্যালোচনা তালিকা দেখায়।' },
  'ov.step3Title': { en: 'Fill & check', bn: 'পূরণ করে যাচাই করুন' },
  'ov.step3Text': { en: 'Sensitive fields wait for your tick. You check everything before submitting yourself.', bn: 'সংবেদনশীল ফিল্ডগুলো আপনার টিকের অপেক্ষায় থাকে। জমা দেওয়ার আগে আপনি নিজেই সব যাচাই করেন।' },
  'ov.yourProfiles': { en: 'Your profiles', bn: 'আপনার প্রোফাইলসমূহ' },
  'ov.yourProfilesSub': { en: 'Select a profile to edit it, or create a new one.', bn: 'সম্পাদনা করতে একটি প্রোফাইল বেছে নিন, অথবা নতুন একটি তৈরি করুন।' },
  'ov.noProfilesYet': { en: 'No profiles yet.', bn: 'এখনও কোনো প্রোফাইল নেই।' },
  'ov.createFirst': { en: 'Create your first profile', bn: 'আপনার প্রথম প্রোফাইল তৈরি করুন' },

  /* ---------------- profiles page ---------------- */
  'pr.title': { en: 'Profiles', bn: 'প্রোফাইলসমূহ' },
  'pr.sub': { en: 'Save your details once and reuse them on every application. Everything is encrypted with your master passphrase and stored only on this device.', bn: 'আপনার তথ্য একবার সংরক্ষণ করুন এবং প্রতিটি আবেদনে আবার ব্যবহার করুন। সবকিছু আপনার মাস্টার পাসফ্রেজ দিয়ে এনক্রিপ্টেড এবং শুধু এই ডিভাইসেই থাকে।' },
  'pr.savedTitle': { en: 'Saved profiles', bn: 'সংরক্ষিত প্রোফাইল' },
  'pr.savedCount': { en: '{0} saved', bn: '{0}টি সংরক্ষিত' },
  'pr.searchPlaceholder': { en: 'Search by name or mobile…', bn: 'নাম বা মোবাইল দিয়ে খুঁজুন…' },
  'pr.searchAria': { en: 'Search profiles', bn: 'প্রোফাইল খুঁজুন' },
  'pr.newProfile': { en: 'New profile', bn: 'নতুন প্রোফাইল' },
  'pr.empty': { en: 'No profiles yet. Create one to get started.', bn: 'এখনও কোনো প্রোফাইল নেই। শুরু করতে একটি তৈরি করুন।' },
  'pr.emptyTitle': { en: 'No profiles yet', bn: 'এখনও কোনো প্রোফাইল নেই' },
  'pr.emptyText': { en: 'Create your first profile and AbedonFill can fill job applications for you.', bn: 'আপনার প্রথম প্রোফাইল তৈরি করুন, তারপর AbedonFill আপনার হয়ে চাকরির আবেদন পূরণ করতে পারবে।' },
  'pr.selectTitle': { en: 'Select a profile', bn: 'একটি প্রোফাইল নির্বাচন করুন' },
  'pr.selectText': { en: 'Choose a saved profile from the left, or create a new one.', bn: 'বাম দিক থেকে একটি সংরক্ষিত প্রোফাইল বেছে নিন, অথবা নতুন একটি তৈরি করুন।' },
  'pr.noMatch': { en: 'No profiles match your search.', bn: 'আপনার খোঁজের সাথে কোনো প্রোফাইল মিলছে না।' },
  'pr.editHeading': { en: 'Edit profile', bn: 'প্রোফাইল সম্পাদনা' },
  'pr.newHeading': { en: 'New profile', bn: 'নতুন প্রোফাইল' },
  'pr.editSub': { en: 'Changes are saved when you tap “Save profile”.', bn: '“প্রোফাইল সংরক্ষণ” চাপলেই পরিবর্তন সেভ হবে।' },
  'pr.newSub': { en: 'Fill in what you can — everything is optional except a name to recognise the profile.', bn: 'যতটুকু পারেন পূরণ করুন — প্রোফাইল চেনার নাম ছাড়া সবকিছুই ঐচ্ছিক।' },
  'pr.saveProfile': { en: 'Save profile', bn: 'প্রোফাইল সংরক্ষণ করুন' },
  'pr.createProfile': { en: 'Create profile', bn: 'প্রোফাইল তৈরি করুন' },
  'pr.clearForm': { en: 'Clear form', bn: 'ফর্ম মোছুন' },
  'pr.requiredNote': { en: '* Only a recognisable name is required. Everything else is optional.', bn: '* শুধু চেনার মতো একটি নাম প্রয়োজন। বাকি সবকিছু ঐচ্ছিক।' },
  'pr.errMobileMismatch': { en: 'Mobile number and confirm mobile do not match. Please check them.', bn: 'মোবাইল নম্বর ও নিশ্চিতকরণ মোবাইল মিলছে না। অনুগ্রহ করে যাচাই করুন।' },
  'pr.errNameRequired': { en: 'Please enter the full name (or a profile label) so you can recognise this profile.', bn: 'এই প্রোফাইলটি চেনার জন্য অনুগ্রহ করে পুরো নাম (বা একটি প্রোফাইল লেবেল) দিন।' },
  'pr.statusCreated': { en: 'Profile “{0}” created. You can now select it in the popup to autofill forms.', bn: '“{0}” প্রোফাইল তৈরি হয়েছে। এখন ফর্ম পূরণ করতে পপআপে এটি বেছে নিতে পারেন।' },
  'pr.statusUpdated': { en: 'Profile “{0}” saved.', bn: '“{0}” প্রোফাইল সংরক্ষিত হয়েছে।' },
  'pr.statusDeleted': { en: 'Profile deleted.', bn: 'প্রোফাইল মুছে ফেলা হয়েছে।' },
  'pr.statusCopied': { en: 'Profile copied as a new profile.', bn: 'প্রোফাইলটি নতুন প্রোফাইল হিসেবে কপি করা হয়েছে।' },
  'pr.copySuffix': { en: '{0} (copy)', bn: '{0} (কপি)' },
  'pr.secPersonal': { en: 'Personal information', bn: 'ব্যক্তিগত তথ্য' },
  'pr.secIdentity': { en: 'Identity documents', bn: 'পরিচয়পত্র' },
  'pr.secContact': { en: 'Contact & quota', bn: 'যোগাযোগ ও কোটা' },
  'pr.secPresent': { en: 'Present address', bn: 'বর্তমান ঠিকানা' },
  'pr.secPermanent': { en: 'Permanent address', bn: 'স্থায়ী ঠিকানা' },
  'pr.secSsc': { en: 'Education — SSC', bn: 'শিক্ষা — এসএসসি' },
  'pr.secHsc': { en: 'Education — HSC / Intermediate', bn: 'শিক্ষা — এইচএসসি / মধ্যবর্তী' },
  'pr.secGra': { en: 'Education — Graduation', bn: 'শিক্ষা — স্নাতক' },
  'pr.secMas': { en: 'Education — Masters', bn: 'শিক্ষা — স্নাতকোত্তর' },
  'pr.secOtherEdu': { en: 'Other education', bn: 'অন্যান্য শিক্ষা' },
  'pr.secExperience': { en: 'Work experience', bn: 'কর্ম অভিজ্ঞতা' },
  'pr.secSkills': { en: 'Skills & custom fields', bn: 'দক্ষতা ও কাস্টম ফিল্ড' },
  'pr.fLabel': { en: 'Profile label *', bn: 'প্রোফাইল লেবেল *' },
  'pr.fLabelHint': { en: 'A name to recognise this profile in the popup.', bn: 'পপআপে এই প্রোফাইলটি চেনার জন্য একটি নাম।' },
  'pr.fLabelPh': { en: 'e.g. Main profile', bn: 'যেমন: প্রধান প্রোফাইল' },
  'pr.fFullName': { en: 'Full name', bn: 'পুরো নাম' },
  'pr.fFullNamePh': { en: 'As in your certificates', bn: 'সার্টিফিকেট অনুযায়ী' },
  'pr.fNameBn': { en: 'Name in Bangla', bn: 'বাংলায় নাম' },
  'pr.fNameEn': { en: 'Name in English', bn: 'ইংরেজিতে নাম' },
  'pr.fFather': { en: "Father's name", bn: 'পিতার নাম' },
  'pr.fFatherBn': { en: "Father's name (Bangla)", bn: 'পিতার নাম (বাংলা)' },
  'pr.fMother': { en: "Mother's name", bn: 'মাতার নাম' },
  'pr.fMotherBn': { en: "Mother's name (Bangla)", bn: 'মাতার নাম (বাংলা)' },
  'pr.fFatherOcc': { en: "Father's occupation", bn: 'পিতার পেশা' },
  'pr.fDob': { en: 'Date of birth', bn: 'জন্ম তারিখ' },
  'pr.fGender': { en: 'Gender', bn: 'লিঙ্গ' },
  'pr.genderMale': { en: 'Male', bn: 'পুরুষ' },
  'pr.genderFemale': { en: 'Female', bn: 'মহিলা' },
  'pr.genderOther': { en: 'Other', bn: 'অন্যান্য' },
  'pr.fNationality': { en: 'Nationality', bn: 'জাতীয়তা' },
  'pr.fReligion': { en: 'Religion', bn: 'ধর্ম' },
  'pr.fMarital': { en: 'Marital status', bn: 'বৈবাহিক অবস্থা' },
  'pr.maritalSingle': { en: 'Single', bn: 'অবিবাহিত' },
  'pr.maritalMarried': { en: 'Married', bn: 'বিবাহিত' },
  'pr.fSpouse': { en: 'Spouse name (if married)', bn: 'স্বামী/স্ত্রীর নাম (বিবাহিত হলে)' },
  'pr.fBlood': { en: 'Blood group', bn: 'রক্তের গ্রুপ' },
  'pr.fNidType': { en: 'NID document type', bn: 'এনআইডি নথির ধরন' },
  'pr.nidTypeNid': { en: 'NID', bn: 'এনআইডি' },
  'pr.nidTypeSlip': { en: 'Online NID Application Slip', bn: 'অনলাইন এনআইডি আবেদনের স্লিপ' },
  'pr.nidTypeNone': { en: 'Not Available', bn: 'উপলব্ধ নয়' },
  'pr.fNidNo': { en: 'NID number', bn: 'এনআইডি নম্বর' },
  'pr.fNidHint': { en: 'National Identity Card number, as printed.', bn: 'জাতীয় পরিচয়পত্রের নম্বর, যেমন ছাপা আছে।' },
  'pr.fBirthReg': { en: 'Birth registration number', bn: 'জন্ম নিবন্ধন নম্বর' },
  'pr.fPassport': { en: 'Passport number', bn: 'পাসপোর্ট নম্বর' },
  'pr.fMobile': { en: 'Mobile number', bn: 'মোবাইল নম্বর' },
  'pr.fMobilePh': { en: 'e.g. 01712-345678', bn: 'যেমন: 01712-345678' },
  'pr.fMobileConfirm': { en: 'Confirm mobile number', bn: 'মোবাইল নম্বর নিশ্চিত করুন' },
  'pr.fEmail': { en: 'Email address', bn: 'ইমেইল ঠিকানা' },
  'pr.fQuota': { en: 'Quota', bn: 'কোটা' },
  'pr.fQuotaPh': { en: 'e.g. Freedom fighter, Women, Disabled', bn: 'যেমন: মুক্তিযোদ্ধা, নারী, প্রতিবন্ধী' },
  'pr.fQuotaDetails': { en: 'Quota details', bn: 'কোটার বিবরণ' },
  'pr.fDepStatus': { en: 'Department status', bn: 'বিভাগীয় অবস্থা' },
  'pr.fDepStatusPh': { en: 'e.g. Government employee, Other', bn: 'যেমন: সরকারি কর্মচারী, অন্যান্য' },
  'pr.addrCareOf': { en: '{0} — C/O (care of)', bn: '{0} — কেয়ার অফ (যত্নে)' },
  'pr.addrCareOfPh': { en: 'e.g. Md. Rahim Uddin', bn: 'যেমন: মোঃ রহিম উদ্দিন' },
  'pr.addrLine': { en: '{0} — Address', bn: '{0} — ঠিকানা' },
  'pr.addrLinePh': { en: 'House / village / road', bn: 'বাসা / গ্রাম / রাস্তা' },
  'pr.addrDivision': { en: 'Division', bn: 'বিভাগ' },
  'pr.addrDivisionPh': { en: 'e.g. Dhaka', bn: 'যেমন: ঢাকা' },
  'pr.addrDistrict': { en: 'District', bn: 'জেলা' },
  'pr.addrUpazila': { en: 'Upazila / Thana', bn: 'উপজেলা / থানা' },
  'pr.addrPost': { en: 'Post office', bn: 'পোস্ট অফিস' },
  'pr.addrPostcode': { en: 'Postcode', bn: 'পোস্টকোড' },
  'pr.addrPostcodePh': { en: 'e.g. 1205', bn: 'যেমন: 1205' },
  'pr.addrPresent': { en: 'Present', bn: 'বর্তমান' },
  'pr.addrPermanent': { en: 'Permanent', bn: 'স্থায়ী' },
  'pr.sameAsPresent': { en: 'Permanent address is the same as present address', bn: 'স্থায়ী ঠিকানা বর্তমান ঠিকানার সাথে একই' },
  'pr.eduExam': { en: 'Exam / degree name', bn: 'পরীক্ষা / ডিগ্রির নাম' },
  'pr.eduExamSchoolPh': { en: 'e.g. SSC', bn: 'যেমন: এসএসসি' },
  'pr.eduExamVarsityPh': { en: 'e.g. BSc (Hons)', bn: 'যেমন: বিএসসি (অনার্স)' },
  'pr.eduRoll': { en: 'Roll number', bn: 'রোল নম্বর' },
  'pr.eduGroup': { en: 'Group / subject group', bn: 'গ্রুপ / বিষয় গ্রুপ' },
  'pr.eduGroupPh': { en: 'e.g. Science', bn: 'যেমন: বিজ্ঞান' },
  'pr.eduGroupOther': { en: 'Group (other, if not in list)', bn: 'গ্রুপ (তালিকায় না থাকলে অন্যান্য)' },
  'pr.eduBoard': { en: 'Board', bn: 'বোর্ড' },
  'pr.eduBoardOther': { en: 'Board (other)', bn: 'বোর্ড (অন্যান্য)' },
  'pr.eduInstitute': { en: 'Institution / university', bn: 'প্রতিষ্ঠান / বিশ্ববিদ্যালয়' },
  'pr.eduSubject': { en: 'Subject', bn: 'বিষয়' },
  'pr.eduSubjectPh': { en: 'e.g. Computer Science', bn: 'যেমন: কম্পিউটার বিজ্ঞান' },
  'pr.eduDuration': { en: 'Duration (years)', bn: 'মেয়াদ (বছর)' },
  'pr.eduDurationPh': { en: 'e.g. 04', bn: 'যেমন: ০৪' },
  'pr.eduResultType': { en: 'Result type', bn: 'ফলাফলের ধরন' },
  'pr.eduResult': { en: 'Result', bn: 'ফলাফল' },
  'pr.eduResultSchoolPh': { en: 'e.g. 4.75 or First Division', bn: 'যেমন: ৪.৭৫ বা প্রথম বিভাগ' },
  'pr.eduResultVarsityPh': { en: 'e.g. CGPA 3.60', bn: 'যেমন: সিজিপিএ ৩.৬০' },
  'pr.eduYear': { en: 'Passing year', bn: 'পাসের বছর' },
  'pr.eduYearPh': { en: 'e.g. 2019', bn: 'যেমন: ২০১৯' },
  'pr.eduRegistration': { en: 'Registration number', bn: 'রেজিস্ট্রেশন নম্বর' },
  'pr.otherEduHint': { en: 'Add any extra qualification that does not fit above (for example a diploma or training course).', bn: 'উপরের কোনোটিতে মিলে না এমন অতিরিক্ত যোগ্যতা যোগ করুন (যেমন ডিপ্লোমা বা প্রশিক্ষণ কোর্স)।' },
  'pr.otherEduTitle': { en: 'Education {0}', bn: 'শিক্ষা {0}' },
  'pr.eduLevel': { en: 'Level', bn: 'স্তর' },
  'pr.eduCourseName': { en: 'Exam / course name', bn: 'পরীক্ষা / কোর্সের নাম' },
  'pr.addOtherEdu': { en: 'Add another education', bn: 'আরেকটি শিক্ষা যোগ করুন' },
  'pr.expComputer': { en: 'Computer experience', bn: 'কম্পিউটার অভিজ্ঞতা' },
  'pr.expSatlipi': { en: 'Satlipi typing experience', bn: 'সাটলিপি টাইপিং অভিজ্ঞতা' },
  'pr.yes': { en: 'Yes', bn: 'হ্যাঁ' },
  'pr.no': { en: 'No', bn: 'না' },
  'pr.expTitle': { en: 'Experience {0}', bn: 'অভিজ্ঞতা {0}' },
  'pr.expJobTitle': { en: 'Job title', bn: 'পদের নাম' },
  'pr.expJobTitlePh': { en: 'e.g. Office Assistant', bn: 'যেমন: অফিস সহকারী' },
  'pr.expCompany': { en: 'Organisation / company', bn: 'প্রতিষ্ঠান / কোম্পানি' },
  'pr.expFrom': { en: 'From (year)', bn: 'থেকে (বছর)' },
  'pr.expFromPh': { en: 'e.g. 2021', bn: 'যেমন: ২০২১' },
  'pr.expTo': { en: 'To (year)', bn: 'পর্যন্ত (বছর)' },
  'pr.expToPh': { en: 'e.g. 2024, or Present', bn: 'যেমন: ২০২৪, অথবা বর্তমান' },
  'pr.expResp': { en: 'Responsibilities', bn: 'দায়িত্বসমূহ' },
  'pr.expRespPh': { en: 'What did you do in this role?', bn: 'এই পদে আপনি কী করেছেন?' },
  'pr.expReference': { en: 'Reference', bn: 'রেফারেন্স' },
  'pr.addExperience': { en: 'Add work experience', bn: 'কর্ম অভিজ্ঞতা যোগ করুন' },
  'pr.skillsHint': { en: 'Skills — press Enter or Add to save each one.', bn: 'দক্ষতা — প্রতিটি সেভ করতে Enter চাপুন বা যোগ করুন বোতামে চাপ দিন।' },
  'pr.skillsPh': { en: 'e.g. MS Office, Typing 40 WPM', bn: 'যেমন: এমএস অফিস, টাইপিং ৪০ ডব্লিউপিএম' },
  'pr.addSkill': { en: 'Add skill', bn: 'দক্ষতা যোগ করুন' },
  'pr.skillsEmpty': { en: 'No skills added yet.', bn: 'এখনও কোনো দক্ষতা যোগ হয়নি।' },
  'pr.removeNamed': { en: 'Remove {0}', bn: '{0} সরিয়ে ফেলুন' },
  'pr.customHint': { en: 'Custom fields — anything else a form might ask for.', bn: 'কাস্টম ফিল্ড — ফর্মে আর যা কিছু চাওয়া হতে পারে।' },
  'pr.customKeyPh': { en: 'Field name', bn: 'ফিল্ডের নাম' },
  'pr.customValPh': { en: 'Value', bn: 'মান' },
  'pr.addCustom': { en: 'Add custom field', bn: 'কাস্টম ফিল্ড যোগ করুন' },
  'pr.removeField': { en: 'Remove field', bn: 'ফিল্ড সরিয়ে ফেলুন' },
  'pr.selectPh': { en: 'Select…', bn: 'বেছে নিন…' },

  /* ---------------- documents ---------------- */
  'doc.title': { en: 'Documents', bn: 'নথিপত্র' },
  'doc.sub': { en: 'Attach scans (NID, passport, certificates) to a profile. Files are encrypted with your vault passphrase before they are stored — only on this device.', bn: 'একটি প্রোফাইলের সাথে স্ক্যান (এনআইডি, পাসপোর্ট, সার্টিফিকেট) যুক্ত করুন। ফাইলগুলো সংরক্ষণের আগে আপনার ভল্ট পাসফ্রেজ দিয়ে এনক্রিপ্ট হয় — শুধু এই ডিভাইসেই থাকে।' },
  'doc.addTitle': { en: 'Add a document', bn: 'একটি নথি যোগ করুন' },
  'doc.addSub': { en: 'Maximum file size 2 MB. PDF or image scans work best.', bn: 'সর্বোচ্চ ফাইলের আকার ২ এমবি। পিডিএফ বা ছবির স্ক্যান সবচেয়ে ভালো কাজ করে।' },
  'doc.profile': { en: 'Profile', bn: 'প্রোফাইল' },
  'doc.chooseProfile': { en: 'Choose a profile…', bn: 'একটি প্রোফাইল বেছে নিন…' },
  'doc.type': { en: 'Document type', bn: 'নথির ধরন' },
  'doc.name': { en: 'Document name', bn: 'নথির নাম' },
  'doc.namePh': { en: 'e.g. NID front side', bn: 'যেমন: এনআইডির সামনের দিক' },
  'doc.file': { en: 'File', bn: 'ফাইল' },
  'doc.addBtn': { en: 'Add document (encrypted)', bn: 'নথি যোগ করুন (এনক্রিপ্টেড)' },
  'doc.listTitle': { en: 'Documents on selected profile', bn: 'নির্বাচিত প্রোফাইলের নথিপত্র' },
  'doc.noneSelected': { en: 'Create a profile first — documents belong to a profile.', bn: 'আগে একটি প্রোফাইল তৈরি করুন — নথি একটি প্রোফাইলের সাথে থাকে।' },
  'doc.none': { en: 'No documents on this profile yet.', bn: 'এই প্রোফাইলে এখনও কোনো নথি নেই।' },
  'doc.note': { en: 'Document contents are never shown on web pages. Autofill only uses text fields from your profile.', bn: 'নথির বিষয়বস্তু কখনো ওয়েব পেজে দেখানো হয় না। অটোফিল শুধু আপনার প্রোফাইলের লেখা ফিল্ড ব্যবহার করে।' },
  'doc.typeNid': { en: 'National ID (NID)', bn: 'জাতীয় পরিচয়পত্র (এনআইডি)' },
  'doc.typePassport': { en: 'Passport', bn: 'পাসপোর্ট' },
  'doc.typeCert': { en: 'Certificate', bn: 'সার্টিফিকেট' },
  'doc.typeOther': { en: 'Other document', bn: 'অন্যান্য নথি' },
  'doc.errChooseProfile': { en: 'Choose a profile first.', bn: 'আগে একটি প্রোফাইল বেছে নিন।' },
  'doc.errChooseFile': { en: 'Choose a file to add.', bn: 'যোগ করার জন্য একটি ফাইল বেছে নিন।' },
  'doc.errTooLarge': { en: 'That file is larger than 2 MB. Please choose a smaller file.', bn: 'এই ফাইলটি ২ এমবির চেয়ে বড়। অনুগ্রহ করে ছোট ফাইল বেছে নিন।' },
  'doc.statusAdded': { en: 'Document added to the profile (encrypted).', bn: 'নথিটি প্রোফাইলে যোগ করা হয়েছে (এনক্রিপ্টেড)।' },
  'doc.statusDeleted': { en: 'Document removed.', bn: 'নথি সরিয়ে ফেলা হয়েছে।' },

  /* ---------------- vault & security ---------------- */
  'sec.title': { en: 'Vault & security', bn: 'ভল্ট ও নিরাপত্তা' },
  'sec.sub': { en: 'Your profiles are encrypted with AES-256-GCM using a key derived from your master passphrase (PBKDF2, 100,000 rounds). The passphrase itself is never stored.', bn: 'আপনার প্রোফাইলগুলো AES-256-GCM দিয়ে এনক্রিপ্টেড, যার চাবি আপনার মাস্টার পাসফ্রেজ থেকে তৈরি (PBKDF2, ১,০০,০০০ রাউন্ড)। পাসফ্রেজ নিজে কখনো সংরক্ষিত হয় না।' },
  'sec.statusTitle': { en: 'Vault status', bn: 'ভল্টের অবস্থা' },
  'sec.statusUnlocked': { en: 'Unlocked session · {0} profile(s) available', bn: 'আনলক করা অধিবেশন · {0}টি প্রোফাইল উপলব্ধ' },
  'sec.autoLockAt': { en: 'Auto-locks at {0} if inactive', bn: 'নিষ্ক্রিয় থাকলে {0} সময়ে অটো-লক হবে' },
  'sec.lockNow': { en: 'Lock now', bn: 'এখনই লক করুন' },
  'sec.modeTitle': { en: 'Security mode', bn: 'নিরাপত্তা মোড' },
  'sec.modeConvenienceTitle': { en: 'Convenience Mode', bn: 'সুবিধাজনক মোড' },
  'sec.modeConvenienceText': { en: 'No Master Password required. The vault opens automatically on this device.', bn: 'মাস্টার পাসওয়ার্ড লাগবে না। এই ডিভাইসে ভল্ট নিজেই খুলে যাবে।' },
  'sec.modeProtectedTitle': { en: 'Protected Mode', bn: 'সুরক্ষিত মোড' },
  'sec.modeProtectedText': { en: 'Master Password required to unlock. Manual lock and optional auto-lock.', bn: 'আনলক করতে মাস্টার পাসওয়ার্ড লাগবে। ম্যানুয়াল লক ও ঐচ্ছিক অটো-লক।' },
  'sec.modeConvenienceDesc': { en: 'Convenience Mode is active: the vault is available without a password. Anyone who can use this Chrome profile can read your saved profiles.', bn: 'সুবিধাজনক মোড চালু: পাসওয়ার্ড ছাড়াই ভল্ট ব্যবহার করা যায়। যে কেউ এই ক্রোম প্রোফাইল ব্যবহার করতে পারলে আপনার সংরক্ষিত প্রোফাইল পড়তে পারবে।' },
  'sec.modeProtectedDesc': { en: 'Protected Mode is active: your Master Password is required to unlock the vault.', bn: 'সুরক্ষিত মোড চালু: ভল্ট আনলক করতে মাস্টার পাসওয়ার্ড লাগবে।' },
  'sec.convenienceStatus': { en: 'Vault is automatically available (Convenience Mode).', bn: 'ভল্ট স্বয়ংক্রিয়ভাবে ব্যবহারযোগ্য (সুবিধাজনক মোড)।' },
  'sec.autoInactive': { en: 'Auto-Lock is inactive in Convenience Mode.', bn: 'সুবিধাজনক মোডে অটো-লক নিষ্ক্রিয় থাকে।' },
  'sec.enableProtectedBtn': { en: 'Enable Protected Mode', bn: 'সুরক্ষিত মোড চালু করুন' },
  'sec.protectedPassHint': { en: 'At least 8 characters. You will need it to unlock the vault.', bn: 'কমপক্ষে ৮ অক্ষর। ভল্ট আনলক করতে এটি লাগবে।' },
  'sec.statusProtectedOn': { en: 'Protected Mode enabled. Your Master Password is now required to unlock.', bn: 'সুরক্ষিত মোড চালু হয়েছে। এখন আনলক করতে আপনার মাস্টার পাসওয়ার্ড লাগবে।' },
  'sec.statusConvenienceOn': { en: 'Convenience Mode enabled. The vault stays available without a password on this device.', bn: 'সুবিধাজনক মোড চালু হয়েছে। এই ডিভাইসে পাসওয়ার্ড ছাড়াই ভল্ট ব্যবহারযোগ্য থাকবে।' },
  'opt.gateMigrateHint': { en: 'This vault still uses password protection. Enter your master passphrase once to move it to Convenience Mode.', bn: 'এই ভল্টটি এখনও পাসওয়ার্ড সুরক্ষা ব্যবহার করছে। সুবিধাজনক মোডে নিতে একবার আপনার মাস্টার পাসফ্রেজ দিন।' },
  'popup.migrateHint': { en: 'One-time unlock: this vault will move to Convenience Mode afterwards.', bn: 'একবারের আনলক: এরপর এই ভল্ট সুবিধাজনক মোডে চলে যাবে।' },
  'sec.autoTitle': { en: 'Automatic Lock', bn: 'স্বয়ংক্রিয় লক' },
  'sec.autoLabel': { en: 'Enable Auto-Lock', bn: 'অটো-লক চালু করুন' },
  'sec.autoOffDesc': { en: 'Your vault will stay unlocked until you lock it manually.', bn: 'আপনি নিজে লক না করা পর্যন্ত আপনার ভল্ট আনলক থাকবে।' },
  'sec.autoOnDesc': { en: 'The vault locks itself after the selected time without activity. Any use of AbedonFill restarts the countdown.', bn: 'নির্বাচিত সময় কোনো কাজ না করলে ভল্ট নিজে লক হয়ে যাবে। AbedonFill ব্যবহার করলেই কাউন্টডাউন আবার শুরু হয়।' },
  'sec.autoNote': { en: 'Auto-Lock is a separate setting from Vault Security and only takes effect while Vault Security is on.', bn: 'অটো-লক ভল্ট নিরাপত্তা থেকে আলাদা সেটিং এবং শুধু ভল্ট নিরাপত্তা চালু থাকলেই কাজ করে।' },
  'sec.statusAutoOff': { en: 'Auto-Lock turned off. Your vault will stay unlocked until you lock it manually.', bn: 'অটো-লক বন্ধ হয়েছে। আপনি নিজে লক না করা পর্যন্ত আপনার ভল্ট আনলক থাকবে।' },
  'sec.autoLockAfter': { en: 'Auto-Lock After', bn: 'অটো-লক হবে পরে' },
  'sec.autoLockHint': { en: 'Counts down from your last activity in AbedonFill (typing, clicking, autofilling).', bn: 'AbedonFill-এ আপনার শেষ কার্যকলাপ থেকে গণনা শুরু হয় (টাইপ করা, ক্লিক করা, অটোফিল করা)।' },
  'sec.statusMinutes': { en: 'Auto-lock set to {0} minutes of inactivity.', bn: 'অটো-লক {0} মিনিট নিষ্ক্রিয়তায় সেট করা হয়েছে।' },
  'sec.errShort': { en: 'New passphrase must be at least 8 characters.', bn: 'নতুন পাসফ্রেজ কমপক্ষে ৮ অক্ষরের হতে হবে।' },
  'sec.errMismatch': { en: 'New passphrases do not match.', bn: 'নতুন পাসফ্রেজ দুটি মিলছে না।' },
  'sec.statusRotated': { en: 'Passphrase changed. Use it the next time you unlock.', bn: 'পাসফ্রেজ পরিবর্তিত হয়েছে। পরের বার আনলক করার সময় এটি ব্যবহার করুন।' },
  'sec.rotateTitle': { en: 'Change master passphrase', bn: 'মাস্টার পাসফ্রেজ পরিবর্তন' },
  'sec.rotateSub': { en: 'All profiles are re-encrypted under the new passphrase. You will use it the next time you unlock.', bn: 'সব প্রোফাইল নতুন পাসফ্রেজ দিয়ে আবার এনক্রিপ্ট হবে। পরের বার আনলক করার সময় আপনি এটি ব্যবহার করবেন।' },
  'sec.newPass': { en: 'New passphrase', bn: 'নতুন পাসফ্রেজ' },
  'sec.confirmPass': { en: 'Confirm new passphrase', bn: 'নতুন পাসফ্রেজ নিশ্চিত করুন' },
  'sec.changeBtn': { en: 'Change passphrase', bn: 'পাসফ্রেজ পরিবর্তন করুন' },
  'sec.recoveryTitle': { en: 'Recovery shares', bn: 'পুনরুদ্ধার শেয়ার' },
  'sec.recoverySub': { en: 'Generate three recovery shares and store them offline (for example, written down and kept somewhere safe). Note: recovery currently also requires your original passphrase, so treat the shares as a second safeguard — not a password reset.', bn: 'তিনটি পুনরুদ্ধার শেয়ার তৈরি করুন এবং অফলাইনে সংরক্ষণ করুন (যেমন লিখে নিরাপদ জায়গায় রাখুন)। মনে রাখুন: পুনরুদ্ধারে বর্তমানে আপনার মূল পাসফ্রেজও লাগে, তাই শেয়ারগুলোকে দ্বিতীয় সুরক্ষা হিসেবে নিন — পাসওয়ার্ড রিসেট হিসেবে নয়।' },
  'sec.recoveryBtn': { en: 'Generate new recovery shares', bn: 'নতুন পুনরুদ্ধার শেয়ার তৈরি করুন' },
  'sec.recoveryDone': { en: 'New recovery shares generated below. Store them offline — they will not be shown again.', bn: 'নতুন পুনরুদ্ধার শেয়ার নিচে তৈরি হয়েছে। অফলাইনে সংরক্ষণ করুন — এগুলো আর দেখানো হবে না।' },
  'sec.shareN': { en: 'Share {0}: ', bn: 'শেয়ার {0}: ' },
  'sec.copyShares': { en: 'Copy shares', bn: 'শেয়ার কপি করুন' },
  'sec.copySharesText': { en: 'AbedonFill recovery shares\n1: {0}\n2: {1}\n3: {2}', bn: 'AbedonFill পুনরুদ্ধার শেয়ার\n১: {0}\n২: {1}\n৩: {2}' },
  'sec.sharesOffline': { en: 'Store offline. Never share these with anyone.', bn: 'অফলাইনে রাখুন। কারো সাথে কখনো শেয়ার করবেন না।' },

  /* ---------------- backup ---------------- */
  'bak.title': { en: 'Backup & restore', bn: 'ব্যাকআপ ও পুনরুদ্ধার' },
  'bak.sub': { en: 'Backups are encrypted files. You need both the backup file and your master passphrase to restore — keep them safe.', bn: 'ব্যাকআপ হলো এনক্রিপ্টেড ফাইল। পুনরুদ্ধার করতে ব্যাকআপ ফাইল ও আপনার মাস্টার পাসফ্রেজ দুটোই লাগবে — নিরাপদে রাখুন।' },
  'bak.exportSub': { en: 'Downloads one encrypted JSON file containing all your profiles.', bn: 'আপনার সব প্রোফাইলসহ একটি এনক্রিপ্টেড জেসন ফাইল ডাউনলোড হয়।' },
  'bak.exportBtn': { en: 'Download encrypted backup', bn: 'এনক্রিপ্টেড ব্যাকআপ ডাউনলোড করুন' },
  'bak.exportDone': { en: 'Encrypted backup downloaded. Keep the file and your passphrase safe — both are needed to restore.', bn: 'এনক্রিপ্টেড ব্যাকআপ ডাউনলোড হয়েছে। ফাইল ও পাসফ্রেজ নিরাপদে রাখুন — পুনরুদ্ধারে দুটোই লাগবে।' },
  'bak.restoreTitle': { en: 'Restore from backup', bn: 'ব্যাকআপ থেকে পুনরুদ্ধার' },
  'bak.restoreSub': { en: 'Restored profiles are added to your vault (existing profiles are kept).', bn: 'পুনরুদ্ধার করা প্রোফাইল আপনার ভল্টে যোগ হবে (আগের প্রোফাইলগুলো থাকবে)।' },
  'bak.passLabel': { en: 'Backup passphrase', bn: 'ব্যাকআপ পাসফ্রেজ' },
  'bak.passHint': { en: 'The passphrase used when the backup was made.', bn: 'ব্যাকআপ তৈরির সময় ব্যবহৃত পাসফ্রেজ।' },
  'bak.fileLabel': { en: 'Backup file', bn: 'ব্যাকআপ ফাইল' },
  'bak.errNoPass': { en: 'Enter the backup passphrase first, then choose the backup file.', bn: 'আগে ব্যাকআপ পাসফ্রেজ দিন, তারপর ব্যাকআপ ফাইল বেছে নিন।' },
  'bak.statusRestored': { en: 'Restored {0} profile(s) from the backup.', bn: 'ব্যাকআপ থেকে {0}টি প্রোফাইল পুনরুদ্ধার হয়েছে।' },
  'bak.habitsTitle': { en: 'Good backup habits', bn: 'ভালো ব্যাকআপ অভ্যাস' },
  'bak.habitsText': { en: '• Export after adding important profiles.\n• Keep the backup file somewhere private (password manager or encrypted drive).\n• Test a restore once in a while so you know it works.\n• A backup without the passphrase cannot be opened — by design.', bn: '• গুরুত্বপূর্ণ প্রোফাইল যোগ করার পর এক্সপোর্ট করুন।\n• ব্যাকআপ ফাইলটি ব্যক্তিগত জায়গায় রাখুন (পাসওয়ার্ড ম্যানেজার বা এনক্রিপ্টেড ড্রাইভ)।\n• মাঝে মাঝে পুনরুদ্ধার পরীক্ষা করুন যাতে নিশ্চিত হন এটি কাজ করে।\n• পাসফ্রেজ ছাড়া ব্যাকআপ খোলা যায় না — এটাই নকশা।' },

  /* ---------------- autofill page ---------------- */
  'af.title': { en: 'Autofill & supported sites', bn: 'অটোফিল ও সমর্থিত সাইট' },
  'af.sub': { en: 'AbedonFill works on any form it can recognise. Some sites get dedicated handling for a smoother fill.', bn: 'AbedonFill চিনতে পারে এমন যেকোনো ফর্মে কাজ করে। কিছু সাইটে মসৃণ পূরণের জন্য নিবেদিত হ্যান্ডলিং থাকে।' },
  'af.dedTitle': { en: 'Dedicated support', bn: 'নিবেদিত সাপোর্ট' },
  'af.dedSub': { en: 'Site-specific adapters improve matching for complex forms.', bn: 'সাইট-নির্দিষ্ট অ্যাডাপ্টার জটিল ফর্মের ম্যাচিং উন্নত করে।' },
  'af.thSite': { en: 'Site', bn: 'সাইট' },
  'af.thStatus': { en: 'Status', bn: 'অবস্থা' },
  'af.thHandles': { en: 'What it handles', bn: 'যা সামলায়' },
  'af.fallbackRow': { en: 'Teletalk (teletalk.gov.bd) — dedicated adapter included in this build.', bn: 'টেলিটক (teletalk.gov.bd) — এই বিল্ডে নিবেদিত অ্যাডাপ্টার অন্তর্ভুক্ত।' },
  'af.capRepeated': { en: 'Repeated education / experience sections', bn: 'পুনরাবৃত্ত শিক্ষা / অভিজ্ঞতা বিভাগ' },
  'af.capDependent': { en: 'Dependent dropdowns (e.g. district → upazila)', bn: 'নির্ভরশীল ড্রপডাউন (যেমন জেলা → উপজেলা)' },
  'af.capDate': { en: 'Custom date pickers', bn: 'কাস্টম তারিখ পিকার' },
  'af.capFile': { en: 'File uploads', bn: 'ফাইল আপলোড' },
  'af.capCaptcha': { en: 'CAPTCHA / OTP — never auto-filled', bn: 'ক্যাপচা / ওটিপি — কখনো অটো-ফিল হয় না' },
  'af.basicMatching': { en: 'Basic matching', bn: 'সাধারণ ম্যাচিং' },
  'af.genericTitle': { en: 'Every other form', bn: 'অন্যান্য সব ফর্ম' },
  'af.genericText': { en: 'Basic matching reads field labels (English and Bangla) and fills only confident matches. Sensitive fields (name, date of birth, NID, passport…) always wait for your approval in the popup review step. Passwords, CAPTCHA, OTP and payment fields are never filled, and AbedonFill never submits a form for you.', bn: 'সাধারণ ম্যাচিং ফিল্ডের লেবেল পড়ে (ইংরেজি ও বাংলা) এবং শুধু নিশ্চিত ম্যাচগুলোই পূরণ করে। সংবেদনশীল ফিল্ডগুলো (নাম, জন্ম তারিখ, এনআইডি, পাসপোর্ট…) পপআপের পর্যালোচনা ধাপে সবসময় আপনার অনুমোদনের অপেক্ষায় থাকে। পাসওয়ার্ড, ক্যাপচা, ওটিপি ও পেমেন্ট ফিল্ড কখনো পূরণ হয় না, আর AbedonFill আপনার পক্ষ থেকে কখনো ফর্ম জমা দেয় না।' },
  'af.openSidePanel': { en: 'Open side panel', bn: 'সাইড প্যানেল খুলুন' },
  'af.manageProfiles': { en: 'Manage profiles', bn: 'প্রোফাইল পরিচালনা' },
  'af.errSidePanel': { en: 'Could not open the side panel: {0}', bn: 'সাইড প্যানেল খোলা যায়নি: {0}' },

  /* ---------------- language page ---------------- */
  'lang.title': { en: 'Language', bn: 'ভাষা' },
  'lang.sub': { en: 'Choose your preferred language. Your choice is saved on this device.', bn: 'আপনার পছন্দের ভাষা বেছে নিন। আপনার পছন্দ এই ডিভাইসে সংরক্ষিত হয়।' },
  'lang.enTitle': { en: 'English', bn: 'English' },
  'lang.enText': { en: 'Interface language: English.', bn: 'ইন্টারফেসের ভাষা: ইংরেজি।' },
  'lang.bnTitle': { en: 'বাংলা (Bangla)', bn: 'বাংলা (Bangla)' },
  'lang.bnText': { en: 'Preference saved now; full Bangla translation of every screen is in progress.', bn: 'পছন্দ এখনই সংরক্ষিত হয়; প্রতিটি স্ক্রিনের পূর্ণ বাংলা অনুবাদ চলমান।' },
  'lang.note': { en: 'Form labels in Bangla (for example on Teletalk) are already recognised by the matcher in both languages.', bn: 'বাংলা ফর্ম লেবেলগুলো (যেমন টেলিটকে) ম্যাচার দুই ভাষাতেই চিনতে পারে।' },
  'lang.savedBn': { en: 'Language saved: Bangla (interface translation in progress).', bn: 'ভাষা সংরক্ষিত হয়েছে: বাংলা (ইন্টারফেস অনুবাদ চলমান)।' },
  'lang.savedEn': { en: 'Language saved: English.', bn: 'ভাষা সংরক্ষিত হয়েছে: ইংরেজি।' },

  /* ---------------- privacy & about ---------------- */
  'priv.title': { en: 'Privacy & about', bn: 'গোপনীয়তা ও সম্পর্কে' },
  'priv.sub': { en: 'AbedonFill is a free, open-source, privacy-first extension. Your data stays on this device.', bn: 'AbedonFill একটি ফ্রি, ওপেন-সোর্স, গোপনীয়তা-কেন্দ্রিক এক্সটেনশন। আপনার তথ্য এই ডিভাইসেই থাকে।' },
  'priv.howTitle': { en: 'How your data is handled', bn: 'আপনার তথ্য কীভাবে ব্যবহার হয়' },
  'priv.howText': { en: '• All profile data is stored locally (IndexedDB) and encrypted with your master passphrase.\n• No account, no server, no uploads, no tracking or analytics, no network requests.\n• Site access is requested only when you tap Inspect/Autofill, and only for that site.\n• Backups are encrypted files that only your passphrase can open.\n• Removing the extension removes its local data. Export a backup first if you want to keep it.', bn: '• সব প্রোফাইল তথ্য স্থানীয়ভাবে (IndexedDB) সংরক্ষিত ও আপনার মাস্টার পাসফ্রেজ দিয়ে এনক্রিপ্টেড।\n• কোনো অ্যাকাউন্ট নেই, সার্ভার নেই, আপলোড নেই, ট্র্যাকিং বা অ্যানালিটিক্স নেই, নেটওয়ার্ক অনুরোধ নেই।\n• সাইট অ্যাক্সেস শুধু আপনি Inspect/Autofill চাপলেই চাওয়া হয়, এবং শুধু সেই সাইটের জন্য।\n• ব্যাকআপ হলো এনক্রিপ্টেড ফাইল যা শুধু আপনার পাসফ্রেজ দিয়েই খোলা যায়।\n• এক্সটেনশন সরালে এর স্থানীয় তথ্যও মুছে যায়। রাখতে চাইলে আগে ব্যাকআপ এক্সপোর্ট করুন।' },
  'priv.permTitle': { en: 'Permissions used', bn: 'ব্যবহৃত অনুমতি' },
  'priv.thPerm': { en: 'Permission', bn: 'অনুমতি' },
  'priv.thWhy': { en: 'Why', bn: 'কেন' },
  'priv.pStorage': { en: 'Save your settings and the active-profile choice.', bn: 'আপনার সেটিংস ও সক্রিয় প্রোফাইলের পছন্দ সংরক্ষণ করতে।' },
  'priv.pScripting': { en: 'Read and fill the form on the tab you asked AbedonFill to work on.', bn: 'আপনি যে ট্যাবে AbedonFill ব্যবহার করতে বলেছেন, সেই ফর্মটি পড়তে ও পূরণ করতে।' },
  'priv.pSidePanel': { en: 'Show the AbedonFill side panel.', bn: 'AbedonFill সাইড প্যানেল দেখাতে।' },
  'priv.pOptional': { en: 'Asked for, per site, only when you start an inspection.', bn: 'শুধু আপনি পরীক্ষা শুরু করলেই, প্রতি সাইটের জন্য আলাদা করে চাওয়া হয়।' },
  'priv.pOptionalName': { en: 'Optional site access', bn: 'ঐচ্ছিক সাইট অ্যাক্সেস' },
  'priv.aboutTitle': { en: 'About', bn: 'সম্পর্কে' },
  'priv.aboutText': { en: 'AbedonFill v{0} · Manifest V{1}\nUniversal job application autofill — deepest support for Bangladesh Teletalk portals, basic matching everywhere else.\nOpen source under the MIT License. See the repository LICENSE and Privacy Policy documents for details.', bn: 'AbedonFill সংস্করণ {0} · Manifest V{1}\nসার্বজনীন চাকরির আবেদন অটোফিল — বাংলাদেশ টেলিটক পোর্টালে গভীর সাপোর্ট, অন্য কোথাও সাধারণ ম্যাচিং।\nMIT লাইসেন্সের অধীনে ওপেন সোর্স। বিস্তারিত জানতে রিপোজিটরির LICENSE ও Privacy Policy নথি দেখুন।' },

  /* ---------------- dialogs & confirmations ---------------- */
  'dlg.close': { en: 'Close', bn: 'বন্ধ করুন' },
  'dlg.discardTitle': { en: 'Discard changes?', bn: 'পরিবর্তন বাতিল করবেন?' },
  'dlg.discardMsg': { en: 'You have unsaved changes. If you close now, they will be lost.', bn: 'আপনার কিছু অসংরক্ষিত পরিবর্তন আছে। এখন বন্ধ করলে সেগুলো হারিয়ে যাবে।' },
  'dlg.discardBtn': { en: 'Discard changes', bn: 'পরিবর্তন বাতিল করুন' },
  'dlg.keepEditing': { en: 'Keep editing', bn: 'সম্পাদনা চালিয়ে যান' },
  'dlg.deleteProfileTitle': { en: 'Delete profile?', bn: 'প্রোফাইল মুছে ফেলবেন?' },
  'dlg.deleteProfileMsg': { en: '“{0}” and all its saved details will be permanently deleted from this device. This cannot be undone.', bn: '“{0}” এবং এর সব সংরক্ষিত তথ্য এই ডিভাইস থেকে স্থায়ীভাবে মুছে ফেলা হবে। এটি ফিরিয়ে আনা যাবে না।' },
  'dlg.deleteDocTitle': { en: 'Delete document?', bn: 'নথি মুছে ফেলবেন?' },
  'dlg.deleteDocMsg': { en: '“{0}” will be permanently removed from this profile.', bn: '“{0}” এই প্রোফাইল থেকে স্থায়ীভাবে সরিয়ে ফেলা হবে।' },
  'dlg.removeEntryTitle': { en: 'Remove this entry?', bn: 'এই এন্ট্রিটি সরিয়ে ফেলবেন?' },
  'dlg.removeEntryMsg': { en: 'The details you entered here will be lost. You can add a new entry again later.', bn: 'এখানে দেওয়া তথ্য হারিয়ে যাবে। পরে আবার নতুন এন্ট্রি যোগ করতে পারবেন।' },
  'dlg.restoreTitle': { en: 'Restore backup?', bn: 'ব্যাকআপ পুনরুদ্ধার করবেন?' },
  'dlg.restoreMsg': { en: 'Profiles from “{0}” will be added to your vault (existing profiles are kept).', bn: '“{0}” ফাইলের প্রোফাইলগুলো আপনার ভল্টে যোগ হবে (আগের প্রোফাইলগুলো থাকবে)।' },
  'dlg.restoreBtn': { en: 'Restore backup', bn: 'ব্যাকআপ পুনরুদ্ধার করুন' },
  'dlg.secOffTitle': { en: 'Turn off Vault Security?', bn: 'ভল্ট নিরাপত্তা বন্ধ করবেন?' },
  'dlg.secOffMsg': { en: 'Your vault will no longer auto-lock after inactivity. Your profiles stay encrypted, and a browser restart may still ask you to unlock once.', bn: 'আপনার ভল্ট আর নিষ্ক্রিয়তার পর অটো-লক হবে না। আপনার প্রোফাইল এনক্রিপ্টেডই থাকবে, এবং ব্রাউজার রিস্টার্ট হলে হয়তো আরও একবার আনলক করতে হতে পারে।' },
  'dlg.secOffBtn': { en: 'Turn off', bn: 'বন্ধ করুন' },
  'dlg.recoveryTitle': { en: 'Generate new recovery shares?', bn: 'নতুন পুনরুদ্ধার শেয়ার তৈরি করবেন?' },
  'dlg.recoveryMsg': { en: 'Any shares you generated before will be replaced. Make sure you have stored the current ones somewhere safe first.', bn: 'আগে তৈরি করা শেয়ারগুলো বদলে যাবে। আগে বর্তমান শেয়ারগুলো নিরাপদ জায়গায় রাখা আছে কি না নিশ্চিত হয়ে নিন।' },
  'dlg.recoveryBtn': { en: 'Generate new shares', bn: 'নতুন শেয়ার তৈরি করুন' },
};

export type TranslationKey = keyof typeof catalog;

export function translate(key: string): string {
  const entry = catalog[key];
  if (!entry) return key;
  return currentLanguage === 'bn' ? entry.bn : entry.en;
}

export function translatef(key: string, ...args: string[]): string {
  return translate(key).replace(/\{(\d+)\}/g, (_, i) => args[Number(i)] ?? `{${i}}`);
}

export function getAvailableLanguages(): { code: Language; name: string; nativeName: string }[] {
  return [
    { code: 'en', name: 'English', nativeName: 'English' },
    { code: 'bn', name: 'Bangla', nativeName: 'বাংলা' },
  ];
}
