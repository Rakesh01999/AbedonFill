import React from 'react';
import { createRoot } from 'react-dom/client';
import {
  getVaultState,
  unlockVault,
  lockVault,
  listProfileSummaries,
  getProfile,
  createProfile,
  updateProfile,
  deleteProfile,
  rotatePassphrase,
  exportBackupJson,
  restoreBackup,
  regenerateRecoveryShares,
  addDocument,
  deleteDocument,
  getSupportedSites,
  getSecuritySettings,
  setSecuritySettings,
  startActivityTracking,
  onVaultLockBroadcast,
  type ProfileSummary,
  type SupportedSite,
  type SecuritySettings,
} from '@/shared/autofill-client';
import { initializeLanguage, setLanguage, type Language } from '@/localization/i18n';

type Page = 'overview' | 'profiles' | 'documents' | 'security' | 'backup' | 'autofill' | 'language' | 'privacy';

/* ---------- small icon set (inline SVG, currentColor) ---------- */
const Icon = ({ path, className = 'icon' }: { path: React.ReactNode; className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{path}</svg>
);
const I = {
  grid: (<><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /></>),
  user: (<><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></>),
  shield: (<><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1 1 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /></>),
  file: (<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /><path d="M16 13H8" /><path d="M16 17H8" /></>),
  archive: (<><rect x="2" y="3" width="20" height="5" rx="1" /><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8" /><path d="M10 12h4" /></>),
  sparkles: (<><path d="M9.9 3.1 11 5.5l2.4 1.1-2.4 1.1L9.9 10 8.8 7.7 6.4 6.6 8.8 5.5z" /><path d="M18.4 11.9l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7z" /><path d="M5 15.5l.5 1.1 1.1.5-1.1.5L5 18.7l-.5-1.1-1.1-.5 1.1-.5z" /></>),
  globe: (<><circle cx="12" cy="12" r="10" /><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" /><path d="M2 12h20" /></>),
  info: (<><circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" /></>),
  lock: (<><rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>),
  search: (<><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></>),
  plus: (<><path d="M12 5v14" /><path d="M5 12h14" /></>),
  trash: (<><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></>),
  download: (<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /><path d="M12 15V3" /></>),
  upload: (<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m17 8-5-5-5 5" /><path d="M12 3v12" /></>),
  copy: (<><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>),
  check: (<><circle cx="12" cy="12" r="10" /><path d="m8.5 12.5 2.5 2.5 4.5-5" /></>),
  alert: (<><circle cx="12" cy="12" r="10" /><path d="M12 8v4" /><path d="M12 16h.01" /></>),
  chevron: (<><path d="m6 9 6 6 6-6" /></>),
  x: (<><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>),
  panel: (<><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M15 3v18" /></>),
  eye: (<><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></>),
  eyeOff: (<><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a2.13 2.13 0 0 1 1.72-1.1" /><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" /><path d="M1 1l22 22" /></>),
};

const NAV: { id: Page; label: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'Overview', icon: I.grid },
  { id: 'profiles', label: 'Profiles', icon: I.user },
  { id: 'documents', label: 'Documents', icon: I.file },
  { id: 'security', label: 'Vault & security', icon: I.shield },
  { id: 'backup', label: 'Backup & restore', icon: I.archive },
  { id: 'autofill', label: 'Autofill & sites', icon: I.sparkles },
  { id: 'language', label: 'Language', icon: I.globe },
  { id: 'privacy', label: 'Privacy & about', icon: I.info },
];

/* ---------- profile form model (complete reference field coverage) ---------- */
interface EduForm {
  level: string; exam: string; result: string; resultType: string; year: string; roll: string;
  registration: string; group: string; groupOther: string; board: string; boardOther: string;
  institute: string; subject: string; duration: string;
}
const emptyEdu = (level = 'Other'): EduForm => ({
  level, exam: '', result: '', resultType: '', year: '', roll: '', registration: '',
  group: '', groupOther: '', board: '', boardOther: '', institute: '', subject: '', duration: '',
});
interface ExpForm { title: string; company: string; from: string; to: string; responsibilities: string; reference: string }
const emptyExp = (): ExpForm => ({ title: '', company: '', from: '', to: '', responsibilities: '', reference: '' });
interface AddrForm { careOf: string; line1: string; division: string; district: string; upazila: string; post: string; postcode: string }
const emptyAddr = (): AddrForm => ({ careOf: '', line1: '', division: '', district: '', upazila: '', post: '', postcode: '' });

interface ProfileForm {
  label: string; fullName: string; nameBn: string; nameEn: string;
  fatherName: string; fatherBn: string; motherName: string; motherBn: string; fatherOccupation: string;
  dateOfBirth: string; gender: string; nationality: string; religion: string; maritalStatus: string;
  spouseName: string; bloodGroup: string;
  nidType: string; nidNo: string; birthRegNo: string; passportNo: string;
  mobile: string; mobileConfirm: string; email: string;
  quota: string; quotaDetails: string; depStatus: string;
  present: AddrForm; permanent: AddrForm; sameAsPresent: boolean;
  ssc: EduForm; hsc: EduForm; gra: EduForm; mas: EduForm;
  extraEducation: EduForm[]; experience: ExpForm[];
  experienceComputer: string; experienceSatlipi: string;
  skills: string[]; newSkill: string;
  custom: { key: string; value: string }[];
}
const emptyForm = (): ProfileForm => ({
  label: '', fullName: '', nameBn: '', nameEn: '',
  fatherName: '', fatherBn: '', motherName: '', motherBn: '', fatherOccupation: '',
  dateOfBirth: '', gender: '', nationality: 'Bangladeshi', religion: '', maritalStatus: '',
  spouseName: '', bloodGroup: '',
  nidType: '', nidNo: '', birthRegNo: '', passportNo: '',
  mobile: '', mobileConfirm: '', email: '',
  quota: '', quotaDetails: '', depStatus: '',
  present: emptyAddr(), permanent: emptyAddr(), sameAsPresent: false,
  ssc: emptyEdu('SSC'), hsc: emptyEdu('HSC'), gra: emptyEdu('Graduation'), mas: emptyEdu('Masters'),
  extraEducation: [], experience: [], experienceComputer: '', experienceSatlipi: '',
  skills: [], newSkill: '', custom: [],
});

const eduToForm = (r: any, level: string): EduForm => ({
  level,
  exam: r?.exam || '', result: r?.result || '', resultType: r?.resultType || '', year: r?.year || '',
  roll: r?.roll || '', registration: r?.registration || '', group: r?.group || '', groupOther: r?.groupOther || '',
  board: r?.board || '', boardOther: r?.boardOther || '', institute: r?.institute || r?.organization || '',
  subject: r?.subject || '', duration: r?.duration || '',
});
const eduHasValues = (e: EduForm) =>
  [e.exam, e.result, e.resultType, e.year, e.roll, e.registration, e.group, e.groupOther, e.board, e.boardOther, e.institute, e.subject, e.duration].some(Boolean);
const eduToRecord = (e: EduForm) => ({
  level: e.level, exam: e.exam || undefined, result: e.result || undefined, resultType: e.resultType || undefined,
  year: e.year || undefined, roll: e.roll || undefined, registration: e.registration || undefined,
  group: e.group || undefined, groupOther: e.groupOther || undefined, board: e.board || undefined,
  boardOther: e.boardOther || undefined, institute: e.institute || undefined, organization: e.institute || undefined,
  subject: e.subject || undefined, duration: e.duration || undefined,
});
const addrToRecord = (a: AddrForm) => ({
  line1: a.line1 || undefined, division: a.division || undefined, district: a.district || undefined,
  upazila: a.upazila || undefined, postcode: a.postcode || undefined, careOf: a.careOf || undefined, post: a.post || undefined,
});

function profileToForm(profile: any): ProfileForm {
  const d = profile.data || {};
  const f = emptyForm();
  f.label = profile.label || '';
  f.fullName = d.personal?.fullName || '';
  f.nameBn = d.personal?.nameBn || '';
  f.nameEn = d.personal?.nameEn || '';
  f.email = d.personal?.email || '';
  f.mobile = d.personal?.phone || '';
  f.mobileConfirm = d.personal?.mobileConfirm || '';
  f.fatherName = d.personal?.fatherName || '';
  f.fatherBn = d.personal?.fatherBn || '';
  f.motherName = d.personal?.motherName || '';
  f.motherBn = d.personal?.motherBn || '';
  f.fatherOccupation = d.personal?.fatherOccupation || '';
  f.nidNo = d.identity?.nid || '';
  f.nidType = d.identity?.nidType || '';
  f.birthRegNo = d.identity?.birthRegNo || '';
  f.passportNo = d.identity?.passportNo || '';
  f.dateOfBirth = d.identity?.dateOfBirth || '';
  f.gender = d.identity?.gender || '';
  f.nationality = d.identity?.nationality || 'Bangladeshi';
  f.religion = d.identity?.religion || '';
  f.maritalStatus = d.identity?.maritalStatus || '';
  f.spouseName = d.identity?.spouseName || '';
  f.bloodGroup = d.identity?.bloodGroup || '';
  f.quota = d.identity?.quota || '';
  f.quotaDetails = d.identity?.quotaDetails || '';
  f.depStatus = d.identity?.depStatus || '';
  const toAddr = (s: any): AddrForm => ({
    careOf: s?.careOf || '', line1: s?.line1 || '', division: s?.division || '', district: s?.district || '',
    upazila: s?.upazila || '', post: s?.post || '', postcode: s?.postcode || '',
  });
  f.present = toAddr(d.address?.presentAddress);
  f.permanent = toAddr(d.address?.permanentAddress);
  const used = new Set<number>();
  const slot = (level: string) => {
    const i = (d.education || []).findIndex((r: any, idx: number) => r.level === level && !used.has(idx));
    if (i >= 0) used.add(i);
    return eduToForm(i >= 0 ? d.education[i] : {}, level);
  };
  f.ssc = slot('SSC'); f.hsc = slot('HSC'); f.gra = slot('Graduation'); f.mas = slot('Masters');
  f.extraEducation = (d.education || []).filter((_: any, idx: number) => !used.has(idx)).map((r: any) => eduToForm(r, r.level || 'Other'));
  f.experience = (d.experience || []).map((r: any) => ({
    title: r.title || '', company: r.company || '', from: r.from || '', to: r.to || '',
    responsibilities: r.responsibilities || '', reference: r.reference || '',
  }));
  f.skills = [...(d.skills || [])];
  const cf: Record<string, string> = d.customFields || {};
  f.experienceComputer = cf.experienceComputer || '';
  f.experienceSatlipi = cf.experienceSatlipi || '';
  f.custom = Object.entries(cf)
    .filter(([k]) => k !== 'experienceComputer' && k !== 'experienceSatlipi')
    .map(([key, value]) => ({ key, value: String(value) }));
  return f;
}

function formToProfileData(f: ProfileForm) {
  const education = [f.ssc, f.hsc, f.gra, f.mas, ...f.extraEducation]
    .filter(eduHasValues)
    .map(eduToRecord);
  const customFields: Record<string, string> = {};
  if (f.experienceComputer) customFields.experienceComputer = f.experienceComputer;
  if (f.experienceSatlipi) customFields.experienceSatlipi = f.experienceSatlipi;
  for (const row of f.custom) if (row.key.trim()) customFields[row.key.trim()] = row.value;
  const permanent = f.sameAsPresent ? f.present : f.permanent;
  return {
    personal: {
      fullName: f.fullName || undefined, nameBn: f.nameBn || undefined, nameEn: f.nameEn || undefined,
      email: f.email || undefined, phone: f.mobile || undefined, mobileConfirm: f.mobileConfirm || undefined,
      fatherName: f.fatherName || undefined, fatherBn: f.fatherBn || undefined,
      motherName: f.motherName || undefined, motherBn: f.motherBn || undefined,
      fatherOccupation: f.fatherOccupation || undefined,
    },
    identity: {
      nid: f.nidNo || undefined, nidType: f.nidType || undefined, birthRegNo: f.birthRegNo || undefined,
      passportNo: f.passportNo || undefined, dateOfBirth: f.dateOfBirth || undefined,
      gender: f.gender || undefined, nationality: f.nationality || undefined, religion: f.religion || undefined,
      maritalStatus: f.maritalStatus || undefined, spouseName: f.spouseName || undefined,
      bloodGroup: f.bloodGroup || undefined, quota: f.quota || undefined,
      quotaDetails: f.quotaDetails || undefined, depStatus: f.depStatus || undefined,
    },
    address: {
      presentAddress: addrToRecord(f.present),
      permanentAddress: addrToRecord(permanent),
    },
    education,
    experience: f.experience.filter((e) => Object.values(e).some(Boolean)),
    skills: f.skills,
    customFields,
  };
}

/* ---------- small form helpers ---------- */
const Field: React.FC<{ label: string; hint?: string; full?: boolean; children: React.ReactNode }> = ({ label, hint, full, children }) => (
  <div className={`field${full ? ' field--full' : ''}`}>
    <label>{label}</label>
    {children}
    {hint && <span className="field-hint">{hint}</span>}
  </div>
);

const TextField = (props: {
  label: string; value: string; onChange: (v: string) => void;
  type?: string; hint?: string; full?: boolean; placeholder?: string;
}) => (
  <Field label={props.label} hint={props.hint} full={props.full}>
    <input
      className="input"
      type={props.type || 'text'}
      value={props.value}
      placeholder={props.placeholder}
      onChange={(e) => props.onChange(e.target.value)}
    />
  </Field>
);

const SelectField = (props: {
  label: string; value: string; onChange: (v: string) => void; options: string[]; full?: boolean;
}) => (
  <Field label={props.label} full={props.full}>
    <select className="select" value={props.value} onChange={(e) => props.onChange(e.target.value)}>
      <option value="">Select…</option>
      {props.options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  </Field>
);

const Accordion: React.FC<{ title: string; icon: React.ReactNode; defaultOpen?: boolean; children: React.ReactNode }> = ({
  title, icon, defaultOpen, children,
}) => (
  <details className="acc" open={defaultOpen}>
    <summary>
      <Icon path={icon} className="icon" /> {title}
      <span className="chev"><Icon path={I.chevron} className="icon--sm" /></span>
    </summary>
    <div className="acc-body">{children}</div>
  </details>
);

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const RESULT_TYPES = ['GPA', 'CGPA', 'Division', 'Percentage'];
const NID_TYPES = ['NID', 'Online NID Application Slip', 'Not Available'];

const readFileBase64 = (f: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(new Error('Could not read the selected file'));
    r.readAsDataURL(f);
  });

/* ============================== App ============================== */
const Options: React.FC = () => {
  const [initialized, setInitialized] = React.useState<boolean | null>(null);
  const [unlocked, setUnlocked] = React.useState(false);
  const [passphrase, setPassphrase] = React.useState('');
  const [showPass, setShowPass] = React.useState(false);
  const [page, setPage] = React.useState<Page>('overview');
  const [error, setError] = React.useState('');
  const [status, setStatus] = React.useState('');

  const [profiles, setProfiles] = React.useState<ProfileSummary[]>([]);
  const [profileQuery, setProfileQuery] = React.useState('');
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [form, setForm] = React.useState<ProfileForm>(emptyForm());
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [sites, setSites] = React.useState<SupportedSite[]>([]);
  const [language, setLang] = React.useState<Language>('en');
  const [newPassphrase, setNewPassphrase] = React.useState('');
  const [confirmPassphrase, setConfirmPassphrase] = React.useState('');
  const [shares, setShares] = React.useState<{ share1: string; share2: string; share3: string; generatedAt: string } | null>(null);
  const [backupPassphrase, setBackupPassphrase] = React.useState('');
  const [secSettings, setSecSettings] = React.useState<SecuritySettings | null>(null);
  const [lockReason, setLockReason] = React.useState<string | null>(null);

  const [docProfileId, setDocProfileId] = React.useState('');
  const [docName, setDocName] = React.useState('');
  const [docType, setDocType] = React.useState('CERTIFICATE');
  const [docFile, setDocFile] = React.useState<File | null>(null);
  const [docList, setDocList] = React.useState<any[]>([]);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = React.useState<number | null>(null);

  const refreshProfiles = React.useCallback(async () => {
    setProfiles(await listProfileSummaries());
  }, []);

  const refreshSites = React.useCallback(async () => {
    try { setSites(await getSupportedSites()); } catch { /* worker unavailable */ }
  }, []);

  const refreshDocs = React.useCallback(async (profileId: string) => {
    if (!profileId) { setDocList([]); return; }
    const profile = await getProfile(profileId).catch(() => null);
    setDocList(profile?.data?.documents || []);
  }, []);

  // Auto-lock activity tracking + live lock-state sync from the service worker.
  React.useEffect(() => {
    const stopTracking = startActivityTracking();
    const unsubscribe = onVaultLockBroadcast((isUnlocked, reason) => {
      if (isUnlocked) {
        setUnlocked(true);
        setLockReason(null);
        void refreshProfiles();
      } else {
        setUnlocked(false);
        setLockReason(reason);
        setProfiles([]);
        setShares(null);
      }
    });
    return () => {
      stopTracking();
      unsubscribe();
    };
  }, [refreshProfiles]);

  const refreshSecurity = React.useCallback(async () => {
    try { setSecSettings(await getSecuritySettings()); } catch { /* worker unavailable */ }
  }, []);

  React.useEffect(() => {
    if (page === 'security' && unlocked) void refreshSecurity();
  }, [page, unlocked, refreshSecurity]);

  React.useEffect(() => {
    initializeLanguage().then(setLang).catch(() => undefined);
    getVaultState()
      .then(async (s) => {
        setInitialized(s.initialized);
        setUnlocked(s.unlocked);
        if (s.unlocked) {
          await refreshProfiles();
          void refreshSites();
        }
      })
      .catch(() => setInitialized(true));
  }, [refreshProfiles, refreshSites]);

  React.useEffect(() => {
    if (docProfileId) void refreshDocs(docProfileId);
  }, [docProfileId, refreshDocs]);

  const go = (p: Page) => {
    setPage(p);
    setError('');
    setStatus('');
    if (p === 'autofill' || p === 'overview') void refreshSites();
  };

  const setF = (key: keyof ProfileForm, value: any) =>
    setForm((f) => ({ ...f, [key]: value }));
  const setAddr = (which: 'present' | 'permanent', key: keyof AddrForm, value: string) =>
    setForm((f) => ({ ...f, [which]: { ...f[which], [key]: value } }));
  const setEdu = (slot: 'ssc' | 'hsc' | 'gra' | 'mas', key: keyof EduForm, value: string) =>
    setForm((f) => ({ ...f, [slot]: { ...f[slot], [key]: value } }));

  const handleUnlock = async () => {
    setError('');
    try {
      await unlockVault(passphrase);
      setUnlocked(true);
      setInitialized(true);
      setPassphrase('');
      await refreshProfiles();
      void refreshSites();
    } catch (e) {
      setError((e as Error).message || 'Wrong passphrase. Please try again.');
    }
  };

  const handleLock = async () => {
    await lockVault();
    setUnlocked(false);
    setProfiles([]);
    setShares(null);
    setDocList([]);
  };

  const startNew = () => {
    setEditingId(null);
    setForm(emptyForm());
    setConfirmDeleteId(null);
    setError('');
    setStatus('');
  };

  const loadForEdit = async (id: string) => {
    setError('');
    setStatus('');
    try {
      const profile = await getProfile(id);
      setEditingId(id);
      setForm(profileToForm(profile));
      setPage('profiles');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleCopy = async (id: string) => {
    setError('');
    try {
      const profile = await getProfile(id);
      const data = { ...profile.data };
      delete data.documents; // copied profile starts without documents
      await createProfile(`${profile.label} (copy)`, data);
      await refreshProfiles();
      setStatus('Profile copied as a new profile.');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleSave = async () => {
    setError('');
    setStatus('');
    if (form.mobile && form.mobileConfirm && form.mobile !== form.mobileConfirm) {
      setError('Mobile number and confirm mobile do not match. Please check them.');
      return;
    }
    const label = form.label.trim() || form.fullName.trim();
    if (!label) {
      setError('Please enter the full name (or a profile label) so you can recognise this profile.');
      return;
    }
    setSaving(true);
    try {
      const data = formToProfileData(form);
      if (editingId) {
        await updateProfile(editingId, data as any);
        setStatus(`Profile “${label}” saved.`);
      } else {
        await createProfile(label, data as any);
        setStatus(`Profile “${label}” created. You can now select it in the popup to autofill forms.`);
        setForm(emptyForm());
      }
      await refreshProfiles();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError('');
    try {
      await deleteProfile(id);
      if (editingId === id) startNew();
      setConfirmDeleteId(null);
      await refreshProfiles();
      setStatus('Profile deleted.');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleToggleSecurity = async (enabled: boolean) => {
    setError('');
    setStatus('');
    try {
      const updated = await setSecuritySettings({ enabled });
      setSecSettings(await getSecuritySettings().catch(() => updated));
      setStatus(
        enabled
          ? 'Vault security on. Your vault will lock automatically after the selected inactivity time.'
          : 'Vault security off. You will not be asked to unlock again during this browser session (a browser restart may still ask).',
      );
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleAutoLockMinutes = async (minutes: number) => {
    setError('');
    try {
      await setSecuritySettings({ autoLockMinutes: minutes });
      setSecSettings(await getSecuritySettings().catch(() => null));
      setStatus(`Auto-lock set to ${minutes} minutes of inactivity.`);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleRotate = async () => {
    setError('');
    setStatus('');
    if (newPassphrase.length < 8) { setError('New passphrase must be at least 8 characters.'); return; }
    if (newPassphrase !== confirmPassphrase) { setError('New passphrases do not match.'); return; }
    try {
      await rotatePassphrase(newPassphrase);
      setNewPassphrase('');
      setConfirmPassphrase('');
      setStatus('Passphrase changed. Use it the next time you unlock.');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleRecovery = async () => {
    setError('');
    try {
      setShares(await regenerateRecoveryShares());
      setStatus('New recovery shares generated below. Store them offline — they will not be shown again.');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleExport = async () => {
    setError('');
    setStatus('');
    try {
      const json = await exportBackupJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `abedonfill-backup-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatus('Encrypted backup downloaded. Keep the file and your passphrase safe — both are needed to restore.');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleImport = async (file: File | undefined) => {
    setError('');
    setStatus('');
    if (!file) return;
    if (!backupPassphrase) { setError('Enter the backup passphrase first, then choose the backup file.'); return; }
    try {
      const manifest = JSON.parse(await file.text());
      const restored = await restoreBackup(manifest, backupPassphrase);
      setStatus(`Restored ${restored} profile(s) from the backup.`);
      await refreshProfiles();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleAddDocument = async () => {
    setError('');
    setStatus('');
    if (!docProfileId) { setError('Choose a profile first.'); return; }
    if (!docFile) { setError('Choose a file to add.'); return; }
    if (docFile.size > 2_000_000) { setError('That file is larger than 2 MB. Please choose a smaller file.'); return; }
    try {
      const contentBase64 = await readFileBase64(docFile);
      await addDocument(docProfileId, docName.trim() || docFile.name, docType, contentBase64);
      setDocName('');
      setDocFile(null);
      await refreshDocs(docProfileId);
      setStatus('Document added to the profile (encrypted).');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleDeleteDocument = async (index: number) => {
    setError('');
    try {
      await deleteDocument(docProfileId, index);
      setConfirmDeleteDoc(null);
      await refreshDocs(docProfileId);
      setStatus('Document removed.');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const openSidePanel = async () => {
    try {
      const win = await chrome.windows.getCurrent();
      if (win.id === undefined) throw new Error('No window found');
      await chrome.sidePanel.open({ windowId: win.id });
    } catch (e) {
      setError(`Could not open the side panel: ${(e as Error).message}`);
    }
  };

  const handleLanguage = async (lang: Language) => {
    setLang(lang);
    await setLanguage(lang);
    setStatus(lang === 'bn' ? 'Language saved: Bangla (interface translation in progress).' : 'Language saved: English.');
  };

  const filteredProfiles = profiles.filter((p) => {
    const q = profileQuery.trim().toLowerCase();
    return !q || p.label.toLowerCase().includes(q) || p.fullName.toLowerCase().includes(q) || p.mobile.includes(q);
  });

  /* ---------- sub-renderers ---------- */
  const addrFields = (which: 'present' | 'permanent', prefix: string) => (
    <>
      <TextField label={`${prefix} — C/O (care of)`} value={form[which].careOf} onChange={(v) => setAddr(which, 'careOf', v)} placeholder="e.g. Md. Rahim Uddin" />
      <TextField label={`${prefix} — Address`} value={form[which].line1} onChange={(v) => setAddr(which, 'line1', v)} placeholder="House / village / road" full />
      <TextField label="Division" value={form[which].division} onChange={(v) => setAddr(which, 'division', v)} placeholder="e.g. Dhaka" />
      <TextField label="District" value={form[which].district} onChange={(v) => setAddr(which, 'district', v)} />
      <TextField label="Upazila / Thana" value={form[which].upazila} onChange={(v) => setAddr(which, 'upazila', v)} />
      <TextField label="Post office" value={form[which].post} onChange={(v) => setAddr(which, 'post', v)} />
      <TextField label="Postcode" value={form[which].postcode} onChange={(v) => setAddr(which, 'postcode', v)} placeholder="e.g. 1205" />
    </>
  );

  const eduFields = (slot: 'ssc' | 'hsc' | 'gra' | 'mas', kind: 'school' | 'varsity') => {
    const e = form[slot];
    const set = (k: keyof EduForm) => (v: string) => setEdu(slot, k, v);
    return (
      <div className="form-grid">
        <TextField label="Exam / degree name" value={e.exam} onChange={set('exam')} placeholder={kind === 'school' ? 'e.g. SSC' : 'e.g. BSc (Hons)'} />
        {kind === 'school' ? (
          <>
            <TextField label="Roll number" value={e.roll} onChange={set('roll')} />
            <TextField label="Group / subject group" value={e.group} onChange={set('group')} placeholder="e.g. Science" />
            <TextField label="Group (other, if not in list)" value={e.groupOther} onChange={set('groupOther')} />
            <TextField label="Board" value={e.board} onChange={set('board')} placeholder="e.g. Dhaka" />
            <TextField label="Board (other)" value={e.boardOther} onChange={set('boardOther')} />
          </>
        ) : (
          <>
            <TextField label="Institution / university" value={e.institute} onChange={set('institute')} />
            <TextField label="Subject" value={e.subject} onChange={set('subject')} placeholder="e.g. Computer Science" />
            <TextField label="Duration (years)" value={e.duration} onChange={set('duration')} placeholder="e.g. 04" />
          </>
        )}
        <SelectField label="Result type" value={e.resultType} onChange={set('resultType')} options={RESULT_TYPES} />
        <TextField label="Result" value={e.result} onChange={set('result')} placeholder={kind === 'school' ? 'e.g. 4.75 or First Division' : 'e.g. CGPA 3.60'} />
        <TextField label="Passing year" value={e.year} onChange={set('year')} placeholder="e.g. 2019" />
        {kind === 'school' && <TextField label="Registration number" value={e.registration} onChange={set('registration')} />}
      </div>
    );
  };

  const docTypeLabel = (t: string) =>
    t === 'NID' ? 'National ID (NID)' : t === 'PASSPORT' ? 'Passport' : t === 'CERTIFICATE' ? 'Certificate' : 'Other document';

  /* ---------- locked gate ---------- */
  if (initialized === null) {
    return <div className="loading-wrap" style={{ padding: '60px 0' }}>Loading…</div>;
  }
  if (!unlocked) {
    return (
      <div className="lock-wrap">
        <div className="lock-card">
          <div className="brand-row">
            <span className="brand-mark" aria-hidden="true">A</span>
            <div>
              <div className="brand-name">AbedonFill</div>
              <div className="brand-sub">Fill job applications from your saved profiles</div>
            </div>
          </div>
          {lockReason === 'auto' && (
            <p className="banner banner--error" role="status">
              <Icon path={I.lock} className="icon--sm" />
              <span>Your vault locked automatically after a period of inactivity. Enter your passphrase to continue.</span>
            </p>
          )}
          <h1 className="card-title">{initialized ? 'Unlock your vault' : 'Create your vault'}</h1>
          <p className="card-sub">
            {initialized
              ? 'Enter your master passphrase to open your encrypted profiles.'
              : 'Choose a master passphrase. It encrypts everything and never leaves this device — there is no password recovery, so please keep it safe.'}
          </p>
          <div className="field">
            <label htmlFor="unlock-pass">Master passphrase</label>
            <div style={{ position: 'relative' }}>
              <input
                id="unlock-pass"
                className="input"
                type={showPass ? 'text' : 'password'}
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && passphrase && handleUnlock()}
                placeholder="Master passphrase"
                autoFocus
                autoComplete="current-password"
                style={{ paddingRight: 42 }}
              />
              <button
                type="button"
                className="eye-btn"
                onClick={() => setShowPass(!showPass)}
                aria-label={showPass ? 'Hide passphrase' : 'Show passphrase'}
                style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', display: 'grid', placeItems: 'center', width: 30, height: 30, border: 'none', borderRadius: 7, background: 'transparent', color: 'var(--color-text-muted)', cursor: 'pointer' }}
              >
                <Icon path={showPass ? I.eyeOff : I.eye} className="icon--sm" />
              </button>
            </div>
          </div>
          {error && <p className="banner banner--error" role="alert"><Icon path={I.alert} className="icon--sm" /><span>{error}</span></p>}
          <button type="button" className="btn btn--primary" onClick={handleUnlock} disabled={!passphrase}>
            <Icon path={I.lock} className="icon--sm" /> {initialized ? 'Unlock vault' : 'Create vault & unlock'}
          </button>
        </div>
      </div>
    );
  }

  /* ---------- pages ---------- */
  const renderOverview = () => (
    <div className="main-inner">
      <header className="page-head">
        <h1>Overview</h1>
        <p>Welcome back. Your profiles are encrypted on this device. Pick a profile, open a job form, and let AbedonFill do the typing.</p>
      </header>
      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-card__icon"><Icon path={I.shield} className="icon--lg" /></span>
          <span className="stat-card__label">Vault</span>
          <span className="stat-card__value">Unlocked</span>
          <span className="stat-card__hint">Profiles can be read and filled. Lock the vault when you step away.</span>
          <button type="button" className="btn btn--secondary btn--sm" onClick={handleLock}><Icon path={I.lock} className="icon--sm" /> Lock vault</button>
        </div>
        <div className="stat-card">
          <span className="stat-card__icon"><Icon path={I.user} className="icon--lg" /></span>
          <span className="stat-card__label">Saved profiles</span>
          <span className="stat-card__value">{profiles.length}</span>
          <span className="stat-card__hint">{profiles.length ? 'Select one in the popup before autofilling.' : 'Create your first profile — it takes a minute.'}</span>
          <button type="button" className="btn btn--primary btn--sm" onClick={() => { startNew(); setPage('profiles'); }}>
            <Icon path={I.plus} className="icon--sm" /> {profiles.length ? 'New profile' : 'Create a profile'}
          </button>
        </div>
        <div className="stat-card">
          <span className="stat-card__icon"><Icon path={I.sparkles} className="icon--lg" /></span>
          <span className="stat-card__label">Supported sites</span>
          <span className="stat-card__value">{sites.length ? `${sites.length} dedicated` : 'Teletalk + generic'}</span>
          <span className="stat-card__hint">Deep support for Teletalk (Bangladesh government jobs); basic matching works on other forms.</span>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => go('autofill')}>View supported sites</button>
        </div>
        <div className="stat-card">
          <span className="stat-card__icon"><Icon path={I.archive} className="icon--lg" /></span>
          <span className="stat-card__label">Backup</span>
          <span className="stat-card__value">Encrypted file</span>
          <span className="stat-card__hint">Export a portable backup you can restore on another device with your passphrase.</span>
          <button type="button" className="btn btn--secondary btn--sm" onClick={handleExport}><Icon path={I.download} className="icon--sm" /> Export backup</button>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">How autofill works</h2>
        <p className="card-sub">Three small steps — AbedonFill never submits an application for you.</p>
        <div className="steps-row">
          <div className="step-card">
            <span className="step-card__num">1</span>
            <p className="step-card__title">Choose a profile</p>
            <p className="step-card__text">Open the AbedonFill popup and pick the profile you want to use.</p>
          </div>
          <div className="step-card">
            <span className="step-card__num">2</span>
            <p className="step-card__title">Inspect &amp; review</p>
            <p className="step-card__text">AbedonFill reads the form, matches fields, and shows you a review list first.</p>
          </div>
          <div className="step-card">
            <span className="step-card__num">3</span>
            <p className="step-card__title">Fill &amp; check</p>
            <p className="step-card__text">Sensitive fields wait for your tick. You check everything before submitting yourself.</p>
          </div>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">Your profiles</h2>
        <p className="card-sub">Select a profile to edit it, or create a new one.</p>
        {profiles.length === 0 ? (
          <p className="hint">No profiles yet. <button type="button" className="btn btn--primary btn--sm" onClick={() => { startNew(); setPage('profiles'); }}>Create your first profile</button></p>
        ) : (
          <div className="stack">
            {profiles.slice(0, 5).map((p) => (
              <div className="doc-row" key={p.id}>
                <span><strong>{p.label}</strong>{p.fullName && p.fullName !== p.label ? <span className="muted"> · {p.fullName}</span> : ''}{p.mobile ? <span className="muted"> · {p.mobile}</span> : ''}</span>
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => loadForEdit(p.id)}>Edit</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const renderProfiles = () => (
    <div className="main-inner">
      <header className="page-head">
        <h1>Profiles</h1>
        <p>Save your details once and reuse them on every application. Everything is encrypted with your master passphrase and stored only on this device.</p>
      </header>

      <div className="profiles-layout">
        <div className="card">
          <h2 className="card-title">Saved profiles</h2>
          <p className="card-sub">{profiles.length} saved</p>
          <div className="search-wrap" style={{ marginBottom: 10 }}>
            <span className="search-icon"><Icon path={I.search} className="icon--sm" /></span>
            <input className="input search-input" type="search" placeholder="Search by name or mobile…" value={profileQuery} onChange={(e) => setProfileQuery(e.target.value)} aria-label="Search profiles" />
          </div>
          <button type="button" className="btn btn--primary" style={{ width: '100%', marginBottom: 12 }} onClick={startNew}>
            <Icon path={I.plus} className="icon--sm" /> New profile
          </button>
          {profiles.length === 0 && <p className="hint">No profiles yet. Create one to get started.</p>}
          {filteredProfiles.length === 0 && profiles.length > 0 && <p className="hint">No profiles match your search.</p>}
          <div className="profile-list">
            {filteredProfiles.map((p) => (
              <div key={p.id} className="profile-item" style={{ cursor: 'default' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                  <button type="button" className="profile-item" style={{ border: 'none', padding: 0, background: 'none', flex: 1, minWidth: 0 }} onClick={() => loadForEdit(p.id)}>
                    <span className="profile-item__name">{p.label}</span>
                    <span className="profile-item__sub">{[p.fullName, p.mobile].filter(Boolean).join(' · ') || 'Tap to edit'}</span>
                  </button>
                </div>
                <div className="btn-row" style={{ marginTop: 6 }}>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => loadForEdit(p.id)}>Edit</button>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleCopy(p.id)}><Icon path={I.copy} className="icon--sm" /> Copy</button>
                  {confirmDeleteId === p.id ? (
                    <>
                      <button type="button" className="btn btn--danger btn--sm" onClick={() => handleDelete(p.id)}>Confirm delete</button>
                      <button type="button" className="btn btn--secondary btn--sm" onClick={() => setConfirmDeleteId(null)}>Cancel</button>
                    </>
                  ) : (
                    <button type="button" className="btn btn--danger btn--sm" onClick={() => setConfirmDeleteId(p.id)}><Icon path={I.trash} className="icon--sm" /> Delete</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="stack" style={{ gap: 12 }}>
          <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <h2 className="card-title" style={{ margin: 0 }}>{editingId ? 'Edit profile' : 'New profile'}</h2>
              <p className="card-sub" style={{ margin: '3px 0 0' }}>{editingId ? 'Changes are saved when you tap “Save profile”.' : 'Fill in what you can — everything is optional except a name to recognise the profile.'}</p>
            </div>
            {editingId && <button type="button" className="btn btn--secondary btn--sm" onClick={startNew}>Cancel editing</button>}
          </div>

          <Accordion title="Personal information" icon={I.user} defaultOpen>
            <div className="form-grid">
              <TextField label="Profile label *" value={form.label} onChange={(v) => setF('label', v)} placeholder="e.g. Main profile" hint="A name to recognise this profile in the popup." />
              <TextField label="Full name" value={form.fullName} onChange={(v) => setF('fullName', v)} placeholder="As in your certificates" />
              <TextField label="Name in Bangla" value={form.nameBn} onChange={(v) => setF('nameBn', v)} />
              <TextField label="Name in English" value={form.nameEn} onChange={(v) => setF('nameEn', v)} />
              <TextField label="Father's name" value={form.fatherName} onChange={(v) => setF('fatherName', v)} />
              <TextField label="Father's name (Bangla)" value={form.fatherBn} onChange={(v) => setF('fatherBn', v)} />
              <TextField label="Mother's name" value={form.motherName} onChange={(v) => setF('motherName', v)} />
              <TextField label="Mother's name (Bangla)" value={form.motherBn} onChange={(v) => setF('motherBn', v)} />
              <TextField label="Father's occupation" value={form.fatherOccupation} onChange={(v) => setF('fatherOccupation', v)} />
            </div>
          </Accordion>

          <Accordion title="Identity documents" icon={I.file} defaultOpen>
            <div className="form-grid">
              <TextField label="Date of birth" type="date" value={form.dateOfBirth} onChange={(v) => setF('dateOfBirth', v)} />
              <SelectField label="Gender" value={form.gender} onChange={(v) => setF('gender', v)} options={['Male', 'Female', 'Other']} />
              <TextField label="Nationality" value={form.nationality} onChange={(v) => setF('nationality', v)} />
              <TextField label="Religion" value={form.religion} onChange={(v) => setF('religion', v)} />
              <SelectField label="Marital status" value={form.maritalStatus} onChange={(v) => setF('maritalStatus', v)} options={['Single', 'Married']} />
              <TextField label="Spouse name (if married)" value={form.spouseName} onChange={(v) => setF('spouseName', v)} />
              <SelectField label="Blood group" value={form.bloodGroup} onChange={(v) => setF('bloodGroup', v)} options={BLOOD_GROUPS} />
              <SelectField label="NID document type" value={form.nidType} onChange={(v) => setF('nidType', v)} options={NID_TYPES} />
              <TextField label="NID number" value={form.nidNo} onChange={(v) => setF('nidNo', v)} hint="National Identity Card number, as printed." />
              <TextField label="Birth registration number" value={form.birthRegNo} onChange={(v) => setF('birthRegNo', v)} />
              <TextField label="Passport number" value={form.passportNo} onChange={(v) => setF('passportNo', v)} />
            </div>
          </Accordion>

          <Accordion title="Contact & quota" icon={I.globe}>
            <div className="form-grid">
              <TextField label="Mobile number" type="tel" value={form.mobile} onChange={(v) => setF('mobile', v)} placeholder="e.g. 01712-345678" />
              <TextField label="Confirm mobile number" type="tel" value={form.mobileConfirm} onChange={(v) => setF('mobileConfirm', v)} />
              <TextField label="Email address" type="email" value={form.email} onChange={(v) => setF('email', v)} placeholder="you@example.com" />
              <div />
              <TextField label="Quota" value={form.quota} onChange={(v) => setF('quota', v)} placeholder="e.g. Freedom fighter, Women, Disabled" />
              <TextField label="Quota details" value={form.quotaDetails} onChange={(v) => setF('quotaDetails', v)} />
              <TextField label="Department status" value={form.depStatus} onChange={(v) => setF('depStatus', v)} placeholder="e.g. Government employee, Other" />
            </div>
          </Accordion>

          <Accordion title="Present address" icon={I.grid}>
            <div className="form-grid">{addrFields('present', 'Present')}</div>
          </Accordion>

          <Accordion title="Permanent address" icon={I.grid}>
            <label className="check-row">
              <input type="checkbox" checked={form.sameAsPresent} onChange={(e) => setF('sameAsPresent', e.target.checked)} />
              Permanent address is the same as present address
            </label>
            {!form.sameAsPresent && <div className="form-grid">{addrFields('permanent', 'Permanent')}</div>}
          </Accordion>

          <Accordion title="Education — SSC" icon={I.file}>{eduFields('ssc', 'school')}</Accordion>
          <Accordion title="Education — HSC / Intermediate" icon={I.file}>{eduFields('hsc', 'school')}</Accordion>
          <Accordion title="Education — Graduation" icon={I.file}>{eduFields('gra', 'varsity')}</Accordion>
          <Accordion title="Education — Masters" icon={I.file}>{eduFields('mas', 'varsity')}</Accordion>

          <Accordion title="Other education" icon={I.plus}>
            <p className="hint">Add any extra qualification that does not fit above (for example a diploma or training course).</p>
            {form.extraEducation.map((edu, i) => (
              <div className="repeat-block" key={i}>
                <div className="repeat-head">
                  <span className="repeat-head__title">Education {i + 1}</span>
                  <button type="button" className="btn btn--danger btn--sm" onClick={() => setF('extraEducation', form.extraEducation.filter((_, x) => x !== i))}>
                    <Icon path={I.trash} className="icon--sm" /> Remove
                  </button>
                </div>
                <div className="form-grid">
                  <Field label="Level">
                    <select className="select" value={edu.level} onChange={(e) => setF('extraEducation', form.extraEducation.map((x, xi) => xi === i ? { ...x, level: e.target.value } : x))}>
                      {['SSC', 'HSC', 'Graduation', 'Masters', 'Other'].map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </Field>
                  <TextField label="Exam / course name" value={edu.exam} onChange={(v) => setF('extraEducation', form.extraEducation.map((x, xi) => xi === i ? { ...x, exam: v } : x))} />
                  <TextField label="Institution" value={edu.institute} onChange={(v) => setF('extraEducation', form.extraEducation.map((x, xi) => xi === i ? { ...x, institute: v } : x))} />
                  <TextField label="Result" value={edu.result} onChange={(v) => setF('extraEducation', form.extraEducation.map((x, xi) => xi === i ? { ...x, result: v } : x))} placeholder="e.g. GPA 4.50" />
                  <TextField label="Passing year" value={edu.year} onChange={(v) => setF('extraEducation', form.extraEducation.map((x, xi) => xi === i ? { ...x, year: v } : x))} />
                </div>
              </div>
            ))}
            <button type="button" className="btn btn--secondary btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => setF('extraEducation', [...form.extraEducation, emptyEdu('Other')])}>
              <Icon path={I.plus} className="icon--sm" /> Add another education
            </button>
          </Accordion>

          <Accordion title="Work experience" icon={I.archive}>
            <div className="form-grid" style={{ marginBottom: 4 }}>
              <SelectField label="Computer experience" value={form.experienceComputer} onChange={(v) => setF('experienceComputer', v)} options={['Yes', 'No']} />
              <SelectField label="Satlipi typing experience" value={form.experienceSatlipi} onChange={(v) => setF('experienceSatlipi', v)} options={['Yes', 'No']} />
            </div>
            {form.experience.map((exp, i) => (
              <div className="repeat-block" key={i}>
                <div className="repeat-head">
                  <span className="repeat-head__title">Experience {i + 1}</span>
                  <button type="button" className="btn btn--danger btn--sm" onClick={() => setF('experience', form.experience.filter((_, x) => x !== i))}>
                    <Icon path={I.trash} className="icon--sm" /> Remove
                  </button>
                </div>
                <div className="form-grid">
                  <TextField label="Job title" value={exp.title} onChange={(v) => setF('experience', form.experience.map((x, xi) => xi === i ? { ...x, title: v } : x))} placeholder="e.g. Office Assistant" />
                  <TextField label="Organisation / company" value={exp.company} onChange={(v) => setF('experience', form.experience.map((x, xi) => xi === i ? { ...x, company: v } : x))} />
                  <TextField label="From (year)" value={exp.from} onChange={(v) => setF('experience', form.experience.map((x, xi) => xi === i ? { ...x, from: v } : x))} placeholder="e.g. 2021" />
                  <TextField label="To (year)" value={exp.to} onChange={(v) => setF('experience', form.experience.map((x, xi) => xi === i ? { ...x, to: v } : x))} placeholder="e.g. 2024, or Present" />
                  <Field label="Responsibilities" full>
                    <textarea className="textarea" value={exp.responsibilities} onChange={(e) => setF('experience', form.experience.map((x, xi) => xi === i ? { ...x, responsibilities: e.target.value } : x))} placeholder="What did you do in this role?" />
                  </Field>
                  <TextField label="Reference" value={exp.reference} onChange={(v) => setF('experience', form.experience.map((x, xi) => xi === i ? { ...x, reference: v } : x))} />
                </div>
              </div>
            ))}
            <button type="button" className="btn btn--secondary btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => setF('experience', [...form.experience, emptyExp()])}>
              <Icon path={I.plus} className="icon--sm" /> Add work experience
            </button>
          </Accordion>

          <Accordion title="Skills & custom fields" icon={I.plus}>
            <div>
              <p className="hint" style={{ marginBottom: 8 }}>Skills — press Enter or Add to save each one.</p>
              <div className="btn-row" style={{ marginBottom: 8 }}>
                <input
                  className="input"
                  style={{ flex: '1 1 220px' }}
                  value={form.newSkill}
                  placeholder="e.g. MS Office, Typing 40 WPM"
                  onChange={(e) => setF('newSkill', e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && form.newSkill.trim()) {
                      setF('skills', [...form.skills, form.newSkill.trim()]);
                      setF('newSkill', '');
                    }
                  }}
                />
                <button type="button" className="btn btn--secondary btn--sm" disabled={!form.newSkill.trim()} onClick={() => { setF('skills', [...form.skills, form.newSkill.trim()]); setF('newSkill', ''); }}>
                  <Icon path={I.plus} className="icon--sm" /> Add skill
                </button>
              </div>
              <div className="chip-row">
                {form.skills.map((s, i) => (
                  <span className="chip" key={`${s}-${i}`}>{s}
                    <button type="button" aria-label={`Remove ${s}`} onClick={() => setF('skills', form.skills.filter((_, x) => x !== i))}><Icon path={I.x} className="icon--sm" /></button>
                  </span>
                ))}
                {form.skills.length === 0 && <span className="hint">No skills added yet.</span>}
              </div>
            </div>
            <div>
              <p className="hint" style={{ marginBottom: 8 }}>Custom fields — anything else a form might ask for.</p>
              <div className="stack">
                {form.custom.map((row, i) => (
                  <div className="custom-row" key={i}>
                    <input className="input" placeholder="Field name" value={row.key} onChange={(e) => setF('custom', form.custom.map((x, xi) => xi === i ? { ...x, key: e.target.value } : x))} />
                    <input className="input" placeholder="Value" value={row.value} onChange={(e) => setF('custom', form.custom.map((x, xi) => xi === i ? { ...x, value: e.target.value } : x))} />
                    <button type="button" className="btn btn--danger btn--sm" onClick={() => setF('custom', form.custom.filter((_, x) => x !== i))} aria-label="Remove field"><Icon path={I.trash} className="icon--sm" /></button>
                  </div>
                ))}
              </div>
              <button type="button" className="btn btn--secondary btn--sm" style={{ marginTop: 8 }} onClick={() => setF('custom', [...form.custom, { key: '', value: '' }])}>
                <Icon path={I.plus} className="icon--sm" /> Add custom field
              </button>
            </div>
          </Accordion>

          <div className="btn-row">
            <button type="button" className="btn btn--primary" onClick={handleSave} disabled={saving}>
              {saving ? <span className="spinner" aria-hidden="true" /> : <Icon path={I.check} className="icon--sm" />}
              {editingId ? 'Save profile' : 'Create profile'}
            </button>
            <button type="button" className="btn btn--secondary" onClick={startNew}>Clear form</button>
            <span className="hint">* Only a recognisable name is required. Everything else is optional.</span>
          </div>
        </div>
      </div>
    </div>
  );

  const renderDocuments = () => (
    <div className="main-inner">
      <header className="page-head">
        <h1>Documents</h1>
        <p>Attach scans (NID, passport, certificates) to a profile. Files are encrypted with your vault passphrase before they are stored — only on this device.</p>
      </header>
      <div className="card">
        <h2 className="card-title">Add a document</h2>
        <p className="card-sub">Maximum file size 2 MB. PDF or image scans work best.</p>
        <div className="form-grid">
          <Field label="Profile">
            <select className="select" value={docProfileId} onChange={(e) => setDocProfileId(e.target.value)}>
              <option value="">Choose a profile…</option>
              {profiles.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </Field>
          <Field label="Document type">
            <select className="select" value={docType} onChange={(e) => setDocType(e.target.value)}>
              <option value="NID">National ID (NID)</option>
              <option value="PASSPORT">Passport</option>
              <option value="CERTIFICATE">Certificate</option>
              <option value="OTHER">Other document</option>
            </select>
          </Field>
          <TextField label="Document name" value={docName} onChange={setDocName} placeholder="e.g. NID front side" />
          <Field label="File">
            <input className="input" type="file" accept=".pdf,image/*" onChange={(e) => setDocFile(e.target.files?.[0] || null)} />
          </Field>
        </div>
        <div className="btn-row" style={{ marginTop: 12 }}>
          <button type="button" className="btn btn--primary" onClick={handleAddDocument} disabled={!docProfileId || !docFile}>
            <Icon path={I.upload} className="icon--sm" /> Add document (encrypted)
          </button>
        </div>
      </div>
      <div className="card">
        <h2 className="card-title">Documents on selected profile</h2>
        {profiles.length === 0 && <p className="hint">Create a profile first — documents belong to a profile.</p>}
        {docProfileId && docList.length === 0 && <p className="hint">No documents on this profile yet.</p>}
        <div className="stack">
          {docList.map((d: any, i: number) => (
            <div className="doc-row" key={i}>
              <span><strong>{d.name}</strong> <span className="muted">· {docTypeLabel(d.type)}</span></span>
              {confirmDeleteDoc === i ? (
                <span className="btn-row">
                  <button type="button" className="btn btn--danger btn--sm" onClick={() => handleDeleteDocument(i)}>Confirm delete</button>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => setConfirmDeleteDoc(null)}>Cancel</button>
                </span>
              ) : (
                <button type="button" className="btn btn--danger btn--sm" onClick={() => setConfirmDeleteDoc(i)}><Icon path={I.trash} className="icon--sm" /> Delete</button>
              )}
            </div>
          ))}
        </div>
        <p className="hint" style={{ marginTop: 10 }}>Document contents are never shown on web pages. Autofill only uses text fields from your profile.</p>
      </div>
    </div>
  );

  const renderSecurity = () => (
    <div className="main-inner">
      <header className="page-head">
        <h1>Vault &amp; security</h1>
        <p>Your profiles are encrypted with AES-256-GCM using a key derived from your master passphrase (PBKDF2, 100,000 rounds). The passphrase itself is never stored.</p>
      </header>
      <div className="card">
        <h2 className="card-title">Vault status</h2>
        <p className="card-sub">
          Unlocked session · {profiles.length} profile(s) available
          {secSettings?.enabled && secSettings.deadline
            ? ` · Auto-locks at ${new Date(secSettings.deadline).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} if inactive`
            : ''}
        </p>
        <div className="btn-row">
          <button type="button" className="btn btn--secondary" onClick={handleLock}><Icon path={I.lock} className="icon--sm" /> Lock now</button>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">Vault Lock &amp; Security</h2>
        <p className="card-sub">
          {secSettings?.enabled
            ? 'On: your vault locks itself after the inactivity time below. You will need your passphrase to open it again (for example after leaving the computer).'
            : 'Off (simpler): you unlock once while the browser is open and are not asked again during normal use. If you close and reopen the browser, you may need to unlock once more — your profiles always stay encrypted.'}
        </p>
        <label className="check-row" style={{ fontSize: 14.5, fontWeight: 650, marginBottom: 12 }}>
          <input
            type="checkbox"
            checked={!!secSettings?.enabled}
            onChange={(e) => handleToggleSecurity(e.target.checked)}
          />
          Enable Vault Lock &amp; Security
        </label>
        {secSettings?.enabled && (
          <div className="form-grid">
            <Field label="Auto-Lock After" hint="Counts down from your last activity in AbedonFill (typing, clicking, autofilling).">
              <select
                className="select"
                value={secSettings.minutes}
                onChange={(e) => handleAutoLockMinutes(Number(e.target.value))}
                aria-label="Auto-Lock After"
              >
                {[5, 10, 15, 30].map((m) => (
                  <option key={m} value={m}>{m} minutes</option>
                ))}
              </select>
            </Field>
          </div>
        )}
        <p className="hint" style={{ marginTop: 10 }}>
          Turning security off never unlocks a locked vault by itself — you still need your passphrase. Your profiles remain encrypted at rest in both modes.
        </p>
      </div>
      <div className="card">
        <h2 className="card-title">Change master passphrase</h2>
        <p className="card-sub">All profiles are re-encrypted under the new passphrase. You will use it the next time you unlock.</p>
        <div className="form-grid">
          <Field label="New passphrase"><input className="input" type="password" value={newPassphrase} onChange={(e) => setNewPassphrase(e.target.value)} autoComplete="new-password" /></Field>
          <Field label="Confirm new passphrase"><input className="input" type="password" value={confirmPassphrase} onChange={(e) => setConfirmPassphrase(e.target.value)} autoComplete="new-password" /></Field>
        </div>
        <div className="btn-row" style={{ marginTop: 12 }}>
          <button type="button" className="btn btn--primary" onClick={handleRotate} disabled={!newPassphrase || !confirmPassphrase}>Change passphrase</button>
        </div>
      </div>
      <div className="card">
        <h2 className="card-title">Recovery shares</h2>
        <p className="card-sub">
          Generate three recovery shares and store them offline (for example, written down and kept somewhere safe).
          Note: recovery currently also requires your original passphrase, so treat the shares as a second safeguard — not a password reset.
        </p>
        <button type="button" className="btn btn--primary" onClick={handleRecovery}><Icon path={I.shield} className="icon--sm" /> Generate new recovery shares</button>
        {shares && (
          <div style={{ marginTop: 14 }}>
            <span className="share-box"><code>Share 1: {shares.share1}</code></span>
            <span className="share-box"><code>Share 2: {shares.share2}</code></span>
            <span className="share-box"><code>Share 3: {shares.share3}</code></span>
            <div className="btn-row">
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => navigator.clipboard?.writeText(`AbedonFill recovery shares\n1: ${shares.share1}\n2: ${shares.share2}\n3: ${shares.share3}`)}>
                <Icon path={I.copy} className="icon--sm" /> Copy shares
              </button>
              <span className="hint">Store offline. Never share these with anyone.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  const renderBackup = () => (
    <div className="main-inner">
      <header className="page-head">
        <h1>Backup &amp; restore</h1>
        <p>Backups are encrypted files. You need both the backup file and your master passphrase to restore — keep them safe.</p>
      </header>
      <div className="card">
        <h2 className="card-title">Export backup</h2>
        <p className="card-sub">Downloads one encrypted JSON file containing all your profiles.</p>
        <button type="button" className="btn btn--primary" onClick={handleExport}><Icon path={I.download} className="icon--sm" /> Download encrypted backup</button>
      </div>
      <div className="card">
        <h2 className="card-title">Restore from backup</h2>
        <p className="card-sub">Restored profiles are added to your vault (existing profiles are kept).</p>
        <div className="form-grid">
          <Field label="Backup passphrase" hint="The passphrase used when the backup was made.">
            <input className="input" type="password" value={backupPassphrase} onChange={(e) => setBackupPassphrase(e.target.value)} autoComplete="off" />
          </Field>
          <Field label="Backup file">
            <input className="input" type="file" accept="application/json,.json" onChange={(e) => handleImport(e.target.files?.[0])} />
          </Field>
        </div>
      </div>
      <div className="card">
        <h2 className="card-title">Good backup habits</h2>
        <p className="hint" style={{ margin: 0 }}>
          • Export after adding important profiles.<br />
          • Keep the backup file somewhere private (password manager or encrypted drive).<br />
          • Test a restore once in a while so you know it works.<br />
          • A backup without the passphrase cannot be opened — by design.
        </p>
      </div>
    </div>
  );

  const capLabel: Record<string, string> = {
    repeatedSections: 'Repeated education / experience sections',
    dependentDropdowns: 'Dependent dropdowns (e.g. district → upazila)',
    customDatePicker: 'Custom date pickers',
    fileUpload: 'File uploads',
    captchaOtp: 'CAPTCHA / OTP — never auto-filled',
  };

  const renderAutofill = () => (
    <div className="main-inner">
      <header className="page-head">
        <h1>Autofill &amp; supported sites</h1>
        <p>AbedonFill works on any form it can recognise. Some sites get dedicated handling for a smoother fill.</p>
      </header>
      <div className="card">
        <h2 className="card-title">Dedicated support</h2>
        <p className="card-sub">Site-specific adapters improve matching for complex forms.</p>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Site</th><th>Status</th><th>What it handles</th></tr></thead>
            <tbody>
              {sites.map((s, i) => (
                <tr key={i}>
                  <td>{s.domains.join(', ')}</td>
                  <td><span className="tag tag--ok">{s.status}</span> <span className="muted">v{s.version}</span></td>
                  <td>
                    {Object.entries(s.capabilities)
                      .filter(([, v]) => v)
                      .map(([k]) => capLabel[k] || k)
                      .join(' · ') || 'Basic matching'}
                  </td>
                </tr>
              ))}
              {sites.length === 0 && (
                <tr><td colSpan={3} className="muted">Teletalk (teletalk.gov.bd) — dedicated adapter included in this build.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card">
        <h2 className="card-title">Every other form</h2>
        <p className="hint" style={{ margin: 0 }}>
          Basic matching reads field labels (English and Bangla) and fills only confident matches.
          Sensitive fields (name,date of birth, NID, passport…) always wait for your approval in the popup review step.
          Passwords, CAPTCHA, OTP and payment fields are never filled, and AbedonFill never submits a form for you.
        </p>
        <div className="btn-row" style={{ marginTop: 12 }}>
          <button type="button" className="btn btn--secondary" onClick={openSidePanel}><Icon path={I.panel} className="icon--sm" /> Open side panel</button>
          <button type="button" className="btn btn--secondary" onClick={() => go('profiles')}>Manage profiles</button>
        </div>
      </div>
    </div>
  );

  const renderLanguage = () => (
    <div className="main-inner">
      <header className="page-head">
        <h1>Language</h1>
        <p>Choose your preferred language. Your choice is saved on this device.</p>
      </header>
      <div className="radio-cards">
        <label className="radio-card">
          <input type="radio" name="language" checked={language === 'en'} onChange={() => handleLanguage('en')} />
          <span>
            <span className="radio-card__title">English</span>
            <span className="radio-card__text" style={{ display: 'block' }}>Interface language: English.</span>
          </span>
        </label>
        <label className="radio-card">
          <input type="radio" name="language" checked={language === 'bn'} onChange={() => handleLanguage('bn')} />
          <span>
            <span className="radio-card__title">বাংলা (Bangla)</span>
            <span className="radio-card__text" style={{ display: 'block' }}>Preference saved now; full Bangla translation of every screen is in progress.</span>
          </span>
        </label>
      </div>
      <p className="hint">Form labels in Bangla (for example on Teletalk) are already recognised by the matcher in both languages.</p>
    </div>
  );

  const renderPrivacy = () => {
    const manifest = chrome.runtime.getManifest();
    return (
      <div className="main-inner">
        <header className="page-head">
          <h1>Privacy &amp; about</h1>
          <p>AbedonFill is a free, open-source, privacy-first extension. Your data stays on this device.</p>
        </header>
        <div className="card">
          <h2 className="card-title">How your data is handled</h2>
          <p className="hint" style={{ margin: 0 }}>
            • All profile data is stored locally (IndexedDB) and encrypted with your master passphrase.<br />
            • No account, no server, no uploads, no tracking or analytics, no network requests.<br />
            • Site access is requested only when you tap Inspect/Autofill, and only for that site.<br />
            • Backups are encrypted files that only your passphrase can open.<br />
            • Removing the extension removes its local data. Export a backup first if you want to keep it.
          </p>
        </div>
        <div className="card">
          <h2 className="card-title">Permissions used</h2>
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Permission</th><th>Why</th></tr></thead>
              <tbody>
                <tr><td><code>storage</code></td><td>Save your settings and the active-profile choice.</td></tr>
                <tr><td><code>activeTab</code> / <code>scripting</code></td><td>Read and fill the form on the tab you asked AbedonFill to work on.</td></tr>
                <tr><td><code>sidePanel</code></td><td>Show the AbedonFill side panel.</td></tr>
                <tr><td>Optional site access</td><td>Asked for, per site, only when you start an inspection.</td></tr>
              </tbody>
            </table>
          </div>
        </div>
        <div className="card">
          <h2 className="card-title">About</h2>
          <p className="hint" style={{ margin: 0 }}>
            AbedonFill v{manifest.version || '0.1.0'} · Manifest V{manifest.manifest_version}<br />
            Universal job application autofill — deepest support for Bangladesh Teletalk portals, basic matching everywhere else.<br />
            Open source under the MIT License. See the repository LICENSE and Privacy Policy documents for details.
          </p>
        </div>
      </div>
    );
  };

  const pageContent = () => {
    switch (page) {
      case 'overview': return renderOverview();
      case 'profiles': return renderProfiles();
      case 'documents': return renderDocuments();
      case 'security': return renderSecurity();
      case 'backup': return renderBackup();
      case 'autofill': return renderAutofill();
      case 'language': return renderLanguage();
      case 'privacy': return renderPrivacy();
    }
  };

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="brand-row">
          <span className="brand-mark" aria-hidden="true">A</span>
          <div>
            <div className="brand-name">AbedonFill</div>
            <div className="brand-sub">Job application autofill</div>
          </div>
        </div>
        <nav className="nav-list" aria-label="Main">
          {NAV.map((n) => (
            <button
              key={n.id}
              type="button"
              className={`nav-item${page === n.id ? ' active' : ''}`}
              onClick={() => go(n.id)}
              aria-current={page === n.id ? 'page' : undefined}
            >
              <Icon path={n.icon} className="icon--sm" /> {n.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="vault-mini">
            <span className="dot dot--on" aria-hidden="true" />
            <span className="vault-mini__text">Vault <strong>unlocked</strong></span>
          </div>
          <button type="button" className="btn btn--secondary btn--sm" onClick={handleLock}>
            <Icon path={I.lock} className="icon--sm" /> Lock vault
          </button>
        </div>
      </aside>

      <main className="main">
        <div className="main-inner">
          {error && <p className="banner banner--error" role="alert"><Icon path={I.alert} className="icon--sm" /><span>{error}</span></p>}
          {status && <p className="banner banner--success" role="status" aria-live="polite"><Icon path={I.check} className="icon--sm" /><span>{status}</span></p>}
          {pageContent()}
        </div>
      </main>
    </div>
  );
};

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(
    <React.StrictMode>
      <Options />
    </React.StrictMode>,
  );
}
