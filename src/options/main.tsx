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
  enableProtection,
  disableProtection,
  startActivityTracking,
  onVaultLockBroadcast,
  type ProfileSummary,
  type SupportedSite,
  type SecuritySettings,
} from '@/shared/autofill-client';
import { initializeLanguage, setLanguage, translate, translatef, useLanguage, type Language } from '@/localization/i18n';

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
  pencil: (<><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" /><path d="m15 5 4 4" /></>),
  trash: (<><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></>),
  download: (<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /><path d="M12 15V3" /></>),
  upload: (<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m17 8-5-5-5 5" /><path d="M12 3v12" /></>),
  copy: (<><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>),
  check: (<><circle cx="12" cy="12" r="10" /><path d="m8.5 12.5 2.5 2.5 4.5-5" /></>),
  alert: (<><circle cx="12" cy="12" r="10" /><path d="M12 8v4" /><path d="M12 16h.01" /></>),
  chevron: (<><path d="m6 9 6 6 6-6" /></>),
  x: (<><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>),
  menu: (<><path d="M4 6h16" /><path d="M4 12h16" /><path d="M4 18h16" /></>),
  panel: (<><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M15 3v18" /></>),
  eye: (<><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></>),
  eyeOff: (<><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a2.13 2.13 0 0 1 1.72-1.1" /><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" /><path d="M1 1l22 22" /></>),
};

/* ---------- Modal & confirmation dialog (shared) ---------- */
let modalScrollLocks = 0;
// Stack of open modals so that, when dialogs are stacked (e.g. an editor with a
// discard-changes confirmation on top), only the top-most one reacts to
// Escape/Tab and its overlay blocks the one below.
const modalStack: symbol[] = [];

interface ModalProps {
  open: boolean;
  title: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg';
  /** Called for Escape, backdrop click, and the X button. Parent decides (e.g. dirty-check). */
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const Modal: React.FC<ModalProps> = ({ open, title, description, size = 'md', onClose, children, footer }) => {
  const panelRef = React.useRef<HTMLDivElement>(null);
  const titleId = React.useId();
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  React.useEffect(() => {
    if (!open) return;
    const token = Symbol('modal');
    modalStack.push(token);
    const isTopMost = () => modalStack[modalStack.length - 1] === token;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    modalScrollLocks++;
    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';

    const focusables = () =>
      Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);

    const panel = panelRef.current;
    const initial = focusables()[0] ?? panel;
    initial?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (!isTopMost()) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab') {
        const f = focusables();
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      const stackIndex = modalStack.indexOf(token);
      if (stackIndex >= 0) modalStack.splice(stackIndex, 1);
      modalScrollLocks = Math.max(0, modalScrollLocks - 1);
      if (modalScrollLocks === 0) document.documentElement.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div
      className="modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className={`modal-panel modal-panel--${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="modal-head">
          <div className="modal-head__text">
            <h2 className="modal-title" id={titleId}>{title}</h2>
            {description && <p className="modal-desc">{description}</p>}
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label={translate('dlg.close')}>
            <Icon path={I.x} className="icon--sm" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
};

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ open, title, message, confirmLabel, cancelLabel, danger, busy, onConfirm, onCancel }) => (
  <Modal open={open} title={title} size="sm" onClose={busy ? () => undefined : onCancel}
    footer={
      <>
        <span className="spacer" />
        <button type="button" className="btn btn--secondary" onClick={onCancel} disabled={busy}>{cancelLabel ?? translate('common.cancel')}</button>
        <button type="button" className={`btn ${danger ? 'btn--danger' : 'btn--primary'}`} onClick={onConfirm} disabled={busy} autoFocus>
          {busy ? <span className="spinner" aria-hidden="true" /> : null}
          {confirmLabel}
        </button>
      </>
    }
  >
    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
      <span className="confirm-icon" aria-hidden="true"><Icon path={danger ? I.alert : I.info} className="icon--lg" /></span>
      <p style={{ margin: '6px 0 0', fontSize: 13.5, lineHeight: 1.55 }}>{message}</p>
    </div>
  </Modal>
);

// Labels stay as translation KEYS and are resolved at render time, so the
// sidebar re-renders in the new language immediately on preference change.
const NAV: { id: Page; labelKey: string; icon: React.ReactNode }[] = [
  { id: 'overview', labelKey: 'opt.navOverview', icon: I.grid },
  { id: 'profiles', labelKey: 'opt.navProfiles', icon: I.user },
  { id: 'documents', labelKey: 'opt.navDocuments', icon: I.file },
  { id: 'security', labelKey: 'opt.navSecurity', icon: I.shield },
  { id: 'backup', labelKey: 'opt.navBackup', icon: I.archive },
  { id: 'autofill', labelKey: 'opt.navAutofill', icon: I.sparkles },
  { id: 'language', labelKey: 'opt.navLanguage', icon: I.globe },
  { id: 'privacy', labelKey: 'opt.navPrivacy', icon: I.info },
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
      <option value="">{translate('pr.selectPh')}</option>
      {props.options.map((o) => (
        <option key={o} value={o}>{OPTION_LABELS[o] ? translate(OPTION_LABELS[o]) : o}</option>
      ))}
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

const OPTION_LABELS: Record<string, string> = {
  Male: 'pr.genderMale', Female: 'pr.genderFemale', Other: 'pr.genderOther',
  Single: 'pr.maritalSingle', Married: 'pr.maritalMarried',
  Division: 'pr.addrDivision', Yes: 'pr.yes', No: 'pr.no',
  NID: 'pr.nidTypeNid', 'Online NID Application Slip': 'pr.nidTypeSlip', 'Not Available': 'pr.nidTypeNone',
};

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
  const [, langReady] = useLanguage();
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
  /** 'none' = empty/selection state on the right; 'form' = creation or edit form. */
  const [editorMode, setEditorMode] = React.useState<'none' | 'form'>('none');
  const [form, setForm] = React.useState<ProfileForm>(emptyForm());
  const [editorSnapshot, setEditorSnapshot] = React.useState(JSON.stringify(emptyForm()));
  const [discardOpen, setDiscardOpen] = React.useState(false);
  const [navOpen, setNavOpen] = React.useState(false);
  const pendingActionRef = React.useRef<(() => void) | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<ProfileSummary | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [pendingRemove, setPendingRemove] = React.useState<{ kind: 'edu' | 'exp' | 'custom'; index: number } | null>(null);
  const [deleteDocTarget, setDeleteDocTarget] = React.useState<{ index: number; name: string } | null>(null);
  const [pendingRestore, setPendingRestore] = React.useState<{ fileName: string; manifest: any } | null>(null);
  const [restoring, setRestoring] = React.useState(false);
  const [secOffConfirm, setSecOffConfirm] = React.useState(false);
  const [securityEnabled, setSecurityEnabled] = React.useState(false);
  const [protectedFormOpen, setProtectedFormOpen] = React.useState(false);
  const [protPass, setProtPass] = React.useState('');
  const [protConfirm, setProtConfirm] = React.useState('');
  const [recoveryConfirm, setRecoveryConfirm] = React.useState(false);
  const [rotating, setRotating] = React.useState(false);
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
    try {
      const s = await getSecuritySettings();
      setSecSettings(s);
      setSecurityEnabled(s.enabled);
    } catch { /* worker unavailable */ }
  }, []);

  React.useEffect(() => {
    if (page === 'security' && unlocked) void refreshSecurity();
  }, [page, unlocked, refreshSecurity]);

  // Reflect persisted security settings immediately (another tab/surface may
  // have changed them) — the toggle must show actual stored state, not stale UI state.
  React.useEffect(() => {
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if (changes.vaultSecurityEnabled || changes.autoLockEnabled || changes.autoLockMinutes) {
        void refreshSecurity();
      }
    };
    chrome.storage.local.onChanged.addListener(listener);
    return () => chrome.storage.local.onChanged.removeListener(listener);
  }, [refreshSecurity]);

  React.useEffect(() => {
    initializeLanguage().then(setLang).catch(() => undefined);
    getVaultState()
      .then(async (s) => {
        setInitialized(s.initialized);
        setUnlocked(s.unlocked);
        setSecurityEnabled(s.securityEnabled === true || s.mode === 'protected');
        if (s.unlocked) {
          await refreshProfiles();
          void refreshSites();
          void refreshSecurity();
        }
      })
      .catch(() => setInitialized(true));
  }, [refreshProfiles, refreshSites]);

  React.useEffect(() => {
    if (docProfileId) void refreshDocs(docProfileId);
  }, [docProfileId, refreshDocs]);

  const go = (p: Page) => {
    setNavOpen(false); // collapse the mobile menu after navigating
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

  const editorIsDirty = () => JSON.stringify(form) !== editorSnapshot;

  /** Run a form-replacing action, asking first if the form has unsaved changes. */
  const guardDirty = (action: () => void) => {
    if (editorIsDirty()) {
      pendingActionRef.current = action;
      setDiscardOpen(true);
    } else {
      action();
    }
  };

  const applyNew = () => {
    const blank = emptyForm();
    setEditingId(null);
    setForm(blank);
    setEditorSnapshot(JSON.stringify(blank));
    setEditorMode('form');
    setError('');
    setStatus('');
  };

  /** Leave the form and return to the empty/selection state (guarded when dirty). */
  const closeEditor = () => guardDirty(() => {
    const blank = emptyForm();
    setEditingId(null);
    setForm(blank);
    setEditorSnapshot(JSON.stringify(blank));
    setEditorMode('none');
    setError('');
  });

  const startNew = () => guardDirty(applyNew);

  const applyRemove = (kind: 'edu' | 'exp' | 'custom', index: number) => {
    if (kind === 'edu') setF('extraEducation', form.extraEducation.filter((_, x) => x !== index));
    else if (kind === 'exp') setF('experience', form.experience.filter((_, x) => x !== index));
    else setF('custom', form.custom.filter((_, x) => x !== index));
  };

  const requestRemoveEntry = (kind: 'edu' | 'exp' | 'custom', index: number) => {
    const hasValues =
      kind === 'edu' ? eduHasValues(form.extraEducation[index] ?? emptyEdu())
      : kind === 'exp' ? Object.values(form.experience[index] ?? emptyExp()).some(Boolean)
      : !!((form.custom[index]?.key || '').trim() || (form.custom[index]?.value || '').trim());
    if (hasValues) setPendingRemove({ kind, index });
    else applyRemove(kind, index);
  };

  const loadForEditInternal = async (id: string) => {
    setError('');
    setStatus('');
    try {
      const profile = await getProfile(id);
      const loaded = profileToForm(profile);
      setEditingId(id);
      setForm(loaded);
      setEditorSnapshot(JSON.stringify(loaded));
      setEditorMode('form');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const loadForEdit = async (id: string) => {
    if (editorIsDirty()) {
      // Store the UNGUARDED action: after the user confirms discarding, the
      // action must not re-trigger the guard (state updates are async).
      pendingActionRef.current = () => { void loadForEditInternal(id); };
      setDiscardOpen(true);
      return;
    }
    await loadForEditInternal(id);
  };

  const handleSave = async (): Promise<boolean> => {
    if (saving) return false;
    setError('');
    setStatus('');
    if (form.mobile && form.mobileConfirm && form.mobile !== form.mobileConfirm) {
      setError(translate('pr.errMobileMismatch'));
      return false;
    }
    const label = form.label.trim() || form.fullName.trim();
    if (!label) {
      setError(translate('pr.errNameRequired'));
      return false;
    }
    setSaving(true);
    try {
      const data = formToProfileData(form);
      let nextForm = form;
      if (editingId) {
        // Label updates go to the SAME record (same id) — never a new profile.
        await updateProfile(editingId, data as any, label);
        // Re-sync the editor from the PERSISTED record (the repository may
        // normalize the label, e.g. trim or fall back to the full name when
        // the field was cleared) so the form never shows a stale value.
        const fresh = await getProfile(editingId);
        nextForm = { ...form, label: fresh.label };
        setForm(nextForm);
        setStatus(translatef('pr.statusUpdated', fresh.label));
      } else {
        const id = await createProfile(label, data as any);
        // Select the newly created profile (same behavior as clicking it).
        const fresh = await getProfile(id);
        nextForm = profileToForm(fresh);
        setForm(nextForm);
        setEditingId(id);
        setEditorMode('form');
        setStatus(translatef('pr.statusCreated', fresh.label));
      }
      setEditorSnapshot(JSON.stringify(nextForm));
      await refreshProfiles();
      // If an active search no longer matches the saved label, clear it so the
      // updated profile stays visible in the list instead of silently missing.
      if (profileQuery.trim()) {
        const q = profileQuery.trim().toLowerCase();
        const stillMatches =
          nextForm.label.toLowerCase().includes(q) ||
          nextForm.fullName.toLowerCase().includes(q) ||
          nextForm.mobile.includes(q);
        if (!stillMatches) setProfileQuery('');
      }
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async (id: string) => {
    setError('');
    try {
      const profile = await getProfile(id);
      const data = { ...profile.data };
      delete data.documents; // copied profile starts without documents
      await createProfile(translatef('pr.copySuffix', profile.label), data);
      await refreshProfiles();
      setStatus(translate('pr.statusCopied'));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!deleteTarget || deleting) return;
    setError('');
    setDeleting(true);
    try {
      await deleteProfile(deleteTarget.id);
      if (editingId === deleteTarget.id) {
        const blank = emptyForm();
        setEditingId(null);
        setForm(blank);
        setEditorSnapshot(JSON.stringify(blank));
        setEditorMode('none');
      }
      setDeleteTarget(null);
      await refreshProfiles();
      setStatus(translate('pr.statusDeleted'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  const requestModeChange = (mode: 'convenience' | 'protected') => {
    setError('');
    setStatus('');
    if (mode === 'protected') {
      if (!secSettings?.enabled) setProtectedFormOpen(true);
    } else {
      setProtectedFormOpen(false);
      if (secSettings?.enabled) setSecOffConfirm(true); // explicit confirmation
    }
  };

  const handleEnableProtection = async () => {
    setError('');
    setStatus('');
    if (protPass.length < 8) { setError(translate('sec.errShort')); return; }
    if (protPass !== protConfirm) { setError(translate('sec.errMismatch')); return; }
    try {
      await enableProtection(protPass);
      setProtPass('');
      setProtConfirm('');
      setProtectedFormOpen(false);
      await refreshSecurity();
      setStatus(translate('sec.statusProtectedOn'));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleDisableProtection = async () => {
    setError('');
    setStatus('');
    try {
      await disableProtection();
      await refreshSecurity();
      setStatus(translate('sec.statusConvenienceOn'));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleAutoLockToggle = async (enabled: boolean) => {
    setError('');
    setStatus('');
    try {
      const updated = await setSecuritySettings({ autoLockEnabled: enabled });
      const fresh = await getSecuritySettings().catch(() => null);
      setSecSettings(fresh);
      setStatus(
        enabled
          ? translatef('sec.statusMinutes', String(fresh?.minutes ?? updated.minutes))
          : translate('sec.statusAutoOff'),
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
      setStatus(translatef('sec.statusMinutes', String(minutes)));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleRotate = async () => {
    if (rotating) return;
    setRotating(true);
    setError('');
    setStatus('');
    if (newPassphrase.length < 8) { setError(translate('sec.errShort')); return; }
    if (newPassphrase !== confirmPassphrase) { setError(translate('sec.errMismatch')); return; }
    try {
      await rotatePassphrase(newPassphrase);
      setNewPassphrase('');
      setConfirmPassphrase('');
      setStatus(translate('sec.statusRotated'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRotating(false);
    }
  };

  const handleRecovery = async () => {
    setError('');
    try {
      setShares(await regenerateRecoveryShares());
      setStatus(translate('sec.recoveryDone'));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleExport = async () => {
    setError('');
    setStatus('');
    try {
      const json = await exportBackupJson(backupPassphrase || undefined);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `abedonfill-backup-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatus(translate('bak.exportDone'));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleRestoreFile = async (file: File | undefined) => {
    setError('');
    setStatus('');
    if (!file) return;
    if (!backupPassphrase) { setError(translate('bak.errNoPass')); return; }
    try {
      const manifest = JSON.parse(await file.text());
      setPendingRestore({ fileName: file.name, manifest });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleRestoreConfirmed = async () => {
    if (!pendingRestore || restoring) return;
    setError('');
    setRestoring(true);
    try {
      const restored = await restoreBackup(pendingRestore.manifest, backupPassphrase);
      setPendingRestore(null);
      setStatus(translatef('bak.statusRestored', String(restored)));
      await refreshProfiles();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRestoring(false);
    }
  };

  const handleAddDocument = async (): Promise<boolean> => {
    setError('');
    setStatus('');
    if (!docProfileId) { setError(translate('doc.errChooseProfile')); return false; }
    if (!docFile) { setError(translate('doc.errChooseFile')); return false; }
    if (docFile.size > 2_000_000) { setError(translate('doc.errTooLarge')); return false; }
    try {
      const contentBase64 = await readFileBase64(docFile);
      await addDocument(docProfileId, docName.trim() || docFile.name, docType, contentBase64);
      setDocName('');
      setDocFile(null);
      await refreshDocs(docProfileId);
      setStatus(translate('doc.statusAdded'));
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };

  const handleDeleteDocument = async (index: number) => {
    setError('');
    try {
      await deleteDocument(docProfileId, index);
      await refreshDocs(docProfileId);
      setStatus(translate('doc.statusDeleted'));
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
      setError(translatef('af.errSidePanel', (e as Error).message));
    }
  };

  const handleLanguage = async (lang: Language) => {
    setLang(lang);
    await setLanguage(lang);
    setStatus(translate(lang === 'bn' ? 'lang.savedBn' : 'lang.savedEn'));
  };

  // Persisted label of the profile currently loaded in the editor (the form's
  // own label may differ until saved).
  const selectedProfileLabel = editingId ? profiles.find((p) => p.id === editingId)?.label ?? '' : '';

  const filteredProfiles = profiles.filter((p) => {
    const q = profileQuery.trim().toLowerCase();
    return !q || p.label.toLowerCase().includes(q) || p.fullName.toLowerCase().includes(q) || p.mobile.includes(q);
  });

  /* ---------- sub-renderers ---------- */
  const addrFields = (which: 'present' | 'permanent', prefix: string) => (
    <>
      <TextField label={translatef('pr.addrCareOf', prefix)} value={form[which].careOf} onChange={(v) => setAddr(which, 'careOf', v)} placeholder={translate('pr.addrCareOfPh')} />
      <TextField label={translatef('pr.addrLine', prefix)} value={form[which].line1} onChange={(v) => setAddr(which, 'line1', v)} placeholder={translate('pr.addrLinePh')} full />
      <TextField label={translate('pr.addrDivision')} value={form[which].division} onChange={(v) => setAddr(which, 'division', v)} placeholder={translate('pr.addrDivisionPh')} />
      <TextField label={translate('pr.addrDistrict')} value={form[which].district} onChange={(v) => setAddr(which, 'district', v)} />
      <TextField label={translate('pr.addrUpazila')} value={form[which].upazila} onChange={(v) => setAddr(which, 'upazila', v)} />
      <TextField label={translate('pr.addrPost')} value={form[which].post} onChange={(v) => setAddr(which, 'post', v)} />
      <TextField label={translate('pr.addrPostcode')} value={form[which].postcode} onChange={(v) => setAddr(which, 'postcode', v)} placeholder={translate('pr.addrPostcodePh')} />
    </>
  );

  const eduFields = (slot: 'ssc' | 'hsc' | 'gra' | 'mas', kind: 'school' | 'varsity') => {
    const e = form[slot];
    const set = (k: keyof EduForm) => (v: string) => setEdu(slot, k, v);
    return (
      <div className="form-grid">
        <TextField label={translate('pr.eduExam')} value={e.exam} onChange={set('exam')} placeholder={kind === 'school' ? translate('pr.eduExamSchoolPh') : translate('pr.eduExamVarsityPh')} />
        {kind === 'school' ? (
          <>
            <TextField label={translate('pr.eduRoll')} value={e.roll} onChange={set('roll')} />
            <TextField label={translate('pr.eduGroup')} value={e.group} onChange={set('group')} placeholder={translate('pr.eduGroupPh')} />
            <TextField label={translate('pr.eduGroupOther')} value={e.groupOther} onChange={set('groupOther')} />
            <TextField label={translate('pr.eduBoard')} value={e.board} onChange={set('board')} placeholder={translate('pr.addrDivisionPh')} />
            <TextField label={translate('pr.eduBoardOther')} value={e.boardOther} onChange={set('boardOther')} />
          </>
        ) : (
          <>
            <TextField label={translate('pr.eduInstitute')} value={e.institute} onChange={set('institute')} />
            <TextField label={translate('pr.eduSubject')} value={e.subject} onChange={set('subject')} placeholder={translate('pr.eduSubjectPh')} />
            <TextField label={translate('pr.eduDuration')} value={e.duration} onChange={set('duration')} placeholder={translate('pr.eduDurationPh')} />
          </>
        )}
        <SelectField label={translate('pr.eduResultType')} value={e.resultType} onChange={set('resultType')} options={RESULT_TYPES} />
        <TextField label={translate('pr.eduResult')} value={e.result} onChange={set('result')} placeholder={kind === 'school' ? translate('pr.eduResultSchoolPh') : translate('pr.eduResultVarsityPh')} />
        <TextField label={translate('pr.eduYear')} value={e.year} onChange={set('year')} placeholder={translate('pr.eduYearPh')} />
        {kind === 'school' && <TextField label={translate('pr.eduRegistration')} value={e.registration} onChange={set('registration')} />}
      </div>
    );
  };

  const docTypeLabel = (t: string) =>
    t === 'NID' ? translate('doc.typeNid') : t === 'PASSPORT' ? translate('doc.typePassport') : t === 'CERTIFICATE' ? translate('doc.typeCert') : translate('doc.typeOther');

  /* ---------- locked gate ---------- */
  if (initialized === null || !langReady) {
    return <div className="loading-wrap" style={{ padding: '60px 0' }}>{translate('common.loading')}</div>;
  }
  if (!unlocked) {
    return (
      <div className="lock-wrap">
        <div className="lock-card">
          <div className="brand-row">
            <span className="brand-mark" aria-hidden="true">A</span>
            <div>
              <div className="brand-name">AbedonFill</div>
              <div className="brand-sub">{translate('popup.tagline')}</div>
            </div>
          </div>
          {lockReason === 'auto' && (
            <p className="banner banner--error" role="status">
              <Icon path={I.lock} className="icon--sm" />
              <span>{translate('opt.gateAutoLocked')}</span>
            </p>
          )}
          <h1 className="card-title">{initialized ? translate('opt.gateUnlockTitle') : translate('opt.gateCreateTitle')}</h1>
          <p className="card-sub">
            {initialized ? translate('opt.gateUnlockHint') : translate('opt.gateCreateHint')}
            {!securityEnabled && ' ' + translate('opt.gateMigrateHint')}
          </p>
          <div className="field">
            <label htmlFor="unlock-pass">{translate('popup.passphraseLabel')}</label>
            <div style={{ position: 'relative' }}>
              <input
                id="unlock-pass"
                className="input"
                type={showPass ? 'text' : 'password'}
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && passphrase && handleUnlock()}
                placeholder={translate('popup.passphrasePlaceholder')}
                autoFocus
                autoComplete="current-password"
                style={{ paddingRight: 42 }}
              />
              <button
                type="button"
                className="eye-btn"
                onClick={() => setShowPass(!showPass)}
                aria-label={showPass ? translate('popup.hidePassphrase') : translate('popup.showPassphrase')}
                style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', display: 'grid', placeItems: 'center', width: 30, height: 30, border: 'none', borderRadius: 7, background: 'transparent', color: 'var(--color-text-muted)', cursor: 'pointer' }}
              >
                <Icon path={showPass ? I.eyeOff : I.eye} className="icon--sm" />
              </button>
            </div>
          </div>
          {error && <p className="banner banner--error" role="alert"><Icon path={I.alert} className="icon--sm" /><span>{error}</span></p>}
          <button type="button" className="btn btn--primary" onClick={handleUnlock} disabled={!passphrase}>
            <Icon path={I.lock} className="icon--sm" /> {initialized ? translate('opt.gateUnlockBtn') : translate('popup.createVault')}
          </button>
        </div>
      </div>
    );
  }

  /* ---------- pages ---------- */
  const renderOverview = () => (
    <div className="main-inner">
      <header className="page-head">
        <h1>{translate('ov.title')}</h1>
        <p>{translate('ov.sub')}</p>
      </header>
      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-card__icon"><Icon path={I.shield} className="icon--lg" /></span>
          <span className="stat-card__label">{translate('ov.vaultLabel')}</span>
          <span className="stat-card__value">{translate('ov.vaultValue')}</span>
          <span className="stat-card__hint">{translate('ov.vaultHint')}</span>
          <button type="button" className="btn btn--secondary btn--sm" onClick={handleLock}><Icon path={I.lock} className="icon--sm" />{translate('opt.lockVault')}</button>
        </div>
        <div className="stat-card">
          <span className="stat-card__icon"><Icon path={I.user} className="icon--lg" /></span>
          <span className="stat-card__label">{translate('pr.savedTitle')}</span>
          <span className="stat-card__value">{profiles.length}</span>
          <span className="stat-card__hint">{profiles.length ? translate('ov.profilesHint') : translate('ov.profilesHintEmpty')}</span>
          <button type="button" className="btn btn--primary btn--sm" onClick={() => { startNew(); setPage('profiles'); }}>
            <Icon path={I.plus} className="icon--sm" /> {profiles.length ? translate('ov.newProfile') : translate('ov.createProfile')}
          </button>
        </div>
        <div className="stat-card">
          <span className="stat-card__icon"><Icon path={I.sparkles} className="icon--lg" /></span>
          <span className="stat-card__label">{translate('ov.sitesLabel')}</span>
          <span className="stat-card__value">{sites.length ? translatef('ov.sitesDedicated', String(sites.length)) : translate('ov.sitesFallback')}</span>
          <span className="stat-card__hint">{translate('ov.sitesHint')}</span>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => go('autofill')}>{translate('ov.viewSites')}</button>
        </div>
        <div className="stat-card">
          <span className="stat-card__icon"><Icon path={I.archive} className="icon--lg" /></span>
          <span className="stat-card__label">{translate('ov.backupLabel')}</span>
          <span className="stat-card__value">{translate('ov.backupValue')}</span>
          <span className="stat-card__hint">{translate('ov.backupHint')}</span>
          <button type="button" className="btn btn--secondary btn--sm" onClick={handleExport}><Icon path={I.download} className="icon--sm" />{translate('ov.exportBackup')}</button>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">{translate('ov.howTitle')}</h2>
        <p className="card-sub">{translate('ov.howSub')}</p>
        <div className="steps-row">
          <div className="step-card">
            <span className="step-card__num">1</span>
            <p className="step-card__title">{translate('ov.step1Title')}</p>
            <p className="step-card__text">{translate('ov.step1Text')}</p>
          </div>
          <div className="step-card">
            <span className="step-card__num">2</span>
            <p className="step-card__title">{translate('ov.step2Title')}</p>
            <p className="step-card__text">{translate('ov.step2Text')}</p>
          </div>
          <div className="step-card">
            <span className="step-card__num">3</span>
            <p className="step-card__title">{translate('ov.step3Title')}</p>
            <p className="step-card__text">{translate('ov.step3Text')}</p>
          </div>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title">{translate('ov.yourProfiles')}</h2>
        <p className="card-sub">{translate('ov.yourProfilesSub')}</p>
        {profiles.length === 0 ? (
          <p className="hint">{translate('ov.noProfilesYet')} <button type="button" className="btn btn--primary btn--sm" onClick={() => { startNew(); setPage('profiles'); }}>{translate('ov.createFirst')}</button></p>
        ) : (
          <div className="stack">
            {profiles.slice(0, 5).map((p) => (
              <div className="doc-row" key={p.id}>
                <span><strong>{p.label}</strong>{p.fullName && p.fullName !== p.label ? <span className="muted"> · {p.fullName}</span> : ''}{p.mobile ? <span className="muted"> · {p.mobile}</span> : ''}</span>
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => loadForEdit(p.id)}>{translate('common.edit')}</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const profileFormFields = (
    <div className="stack" style={{ gap: 12 }}>
<Accordion title={translate('pr.secPersonal')} icon={I.user} defaultOpen>
            <div className="form-grid">
              <TextField label={translate('pr.fLabel')} value={form.label} onChange={(v) => setF('label', v)} placeholder={translate('pr.fLabelPh')} hint={translate('pr.fLabelHint')} />
              <TextField label={translate('pr.fFullName')} value={form.fullName} onChange={(v) => setF('fullName', v)} placeholder={translate('pr.fFullNamePh')} />
              <TextField label={translate('pr.fNameBn')} value={form.nameBn} onChange={(v) => setF('nameBn', v)} />
              <TextField label={translate('pr.fNameEn')} value={form.nameEn} onChange={(v) => setF('nameEn', v)} />
              <TextField label={translate('pr.fFather')} value={form.fatherName} onChange={(v) => setF('fatherName', v)} />
              <TextField label={translate('pr.fFatherBn')} value={form.fatherBn} onChange={(v) => setF('fatherBn', v)} />
              <TextField label={translate('pr.fMother')} value={form.motherName} onChange={(v) => setF('motherName', v)} />
              <TextField label={translate('pr.fMotherBn')} value={form.motherBn} onChange={(v) => setF('motherBn', v)} />
              <TextField label={translate('pr.fFatherOcc')} value={form.fatherOccupation} onChange={(v) => setF('fatherOccupation', v)} />
            </div>
          </Accordion>

          <Accordion title={translate('pr.secIdentity')} icon={I.file} defaultOpen>
            <div className="form-grid">
              <TextField label={translate('pr.fDob')} type="date" value={form.dateOfBirth} onChange={(v) => setF('dateOfBirth', v)} />
              <SelectField label={translate('pr.fGender')} value={form.gender} onChange={(v) => setF('gender', v)} options={['Male', 'Female', 'Other']} />
              <TextField label={translate('pr.fNationality')} value={form.nationality} onChange={(v) => setF('nationality', v)} />
              <TextField label={translate('pr.fReligion')} value={form.religion} onChange={(v) => setF('religion', v)} />
              <SelectField label={translate('pr.fMarital')} value={form.maritalStatus} onChange={(v) => setF('maritalStatus', v)} options={['Single', 'Married']} />
              <TextField label={translate('pr.fSpouse')} value={form.spouseName} onChange={(v) => setF('spouseName', v)} />
              <SelectField label={translate('pr.fBlood')} value={form.bloodGroup} onChange={(v) => setF('bloodGroup', v)} options={BLOOD_GROUPS} />
              <SelectField label={translate('pr.fNidType')} value={form.nidType} onChange={(v) => setF('nidType', v)} options={NID_TYPES} />
              <TextField label={translate('pr.fNidNo')} value={form.nidNo} onChange={(v) => setF('nidNo', v)} hint={translate('pr.fNidHint')} />
              <TextField label={translate('pr.fBirthReg')} value={form.birthRegNo} onChange={(v) => setF('birthRegNo', v)} />
              <TextField label={translate('pr.fPassport')} value={form.passportNo} onChange={(v) => setF('passportNo', v)} />
            </div>
          </Accordion>

          <Accordion title={translate('pr.secContact')} icon={I.globe}>
            <div className="form-grid">
              <TextField label={translate('pr.fMobile')} type="tel" value={form.mobile} onChange={(v) => setF('mobile', v)} placeholder={translate('pr.fMobilePh')} />
              <TextField label={translate('pr.fMobileConfirm')} type="tel" value={form.mobileConfirm} onChange={(v) => setF('mobileConfirm', v)} />
              <TextField label={translate('pr.fEmail')} type="email" value={form.email} onChange={(v) => setF('email', v)} placeholder="you@example.com" />
              <div />
              <TextField label={translate('pr.fQuota')} value={form.quota} onChange={(v) => setF('quota', v)} placeholder={translate('pr.fQuotaPh')} />
              <TextField label={translate('pr.fQuotaDetails')} value={form.quotaDetails} onChange={(v) => setF('quotaDetails', v)} />
              <TextField label={translate('pr.fDepStatus')} value={form.depStatus} onChange={(v) => setF('depStatus', v)} placeholder={translate('pr.fDepStatusPh')} />
            </div>
          </Accordion>

          <Accordion title={translate('pr.secPresent')} icon={I.grid}>
            <div className="form-grid">{addrFields('present', translate('pr.addrPresent'))}</div>
          </Accordion>

          <Accordion title={translate('pr.secPermanent')} icon={I.grid}>
            <label className="check-row">
              <input type="checkbox" checked={form.sameAsPresent} onChange={(e) => setF('sameAsPresent', e.target.checked)} />
              {translate('pr.sameAsPresent')}
            </label>
            {!form.sameAsPresent && <div className="form-grid">{addrFields('permanent', translate('pr.addrPermanent'))}</div>}
          </Accordion>

          <Accordion title={translate('pr.secSsc')} icon={I.file}>{eduFields('ssc', 'school')}</Accordion>
          <Accordion title={translate('pr.secHsc')} icon={I.file}>{eduFields('hsc', 'school')}</Accordion>
          <Accordion title={translate('pr.secGra')} icon={I.file}>{eduFields('gra', 'varsity')}</Accordion>
          <Accordion title={translate('pr.secMas')} icon={I.file}>{eduFields('mas', 'varsity')}</Accordion>

          <Accordion title={translate('pr.secOtherEdu')} icon={I.plus}>
            <p className="hint">{translate('pr.otherEduHint')}</p>
            {form.extraEducation.map((edu, i) => (
              <div className="repeat-block" key={i}>
                <div className="repeat-head">
                  <span className="repeat-head__title">{translatef('pr.otherEduTitle', String(i + 1))}</span>
                  <button type="button" className="btn btn--danger btn--sm" onClick={() => requestRemoveEntry('edu', i)}>
                    <Icon path={I.trash} className="icon--sm" />{translate('common.remove')}
                  </button>
                </div>
                <div className="form-grid">
                  <Field label={translate('pr.eduLevel')}>
                    <select className="select" value={edu.level} onChange={(e) => setF('extraEducation', form.extraEducation.map((x, xi) => xi === i ? { ...x, level: e.target.value } : x))}>
                      {['SSC', 'HSC', 'Graduation', 'Masters', 'Other'].map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </Field>
                  <TextField label={translate('pr.eduCourseName')} value={edu.exam} onChange={(v) => setF('extraEducation', form.extraEducation.map((x, xi) => xi === i ? { ...x, exam: v } : x))} />
                  <TextField label={translate('pr.eduInstitute')} value={edu.institute} onChange={(v) => setF('extraEducation', form.extraEducation.map((x, xi) => xi === i ? { ...x, institute: v } : x))} />
                  <TextField label={translate('pr.eduResult')} value={edu.result} onChange={(v) => setF('extraEducation', form.extraEducation.map((x, xi) => xi === i ? { ...x, result: v } : x))} placeholder={translate('pr.eduResultVarsityPh')} />
                  <TextField label={translate('pr.eduYear')} value={edu.year} onChange={(v) => setF('extraEducation', form.extraEducation.map((x, xi) => xi === i ? { ...x, year: v } : x))} />
                </div>
              </div>
            ))}
            <button type="button" className="btn btn--secondary btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => setF('extraEducation', [...form.extraEducation, emptyEdu('Other')])}>
              <Icon path={I.plus} className="icon--sm" />{translate('pr.addOtherEdu')}
            </button>
          </Accordion>

          <Accordion title={translate('pr.secExperience')} icon={I.archive}>
            <div className="form-grid" style={{ marginBottom: 4 }}>
              <SelectField label={translate('pr.expComputer')} value={form.experienceComputer} onChange={(v) => setF('experienceComputer', v)} options={['Yes', 'No']} />
              <SelectField label={translate('pr.expSatlipi')} value={form.experienceSatlipi} onChange={(v) => setF('experienceSatlipi', v)} options={['Yes', 'No']} />
            </div>
            {form.experience.map((exp, i) => (
              <div className="repeat-block" key={i}>
                <div className="repeat-head">
                  <span className="repeat-head__title">{translatef('pr.expTitle', String(i + 1))}</span>
                  <button type="button" className="btn btn--danger btn--sm" onClick={() => requestRemoveEntry('exp', i)}>
                    <Icon path={I.trash} className="icon--sm" />{translate('common.remove')}
                  </button>
                </div>
                <div className="form-grid">
                  <TextField label={translate('pr.expJobTitle')} value={exp.title} onChange={(v) => setF('experience', form.experience.map((x, xi) => xi === i ? { ...x, title: v } : x))} placeholder={translate('pr.expJobTitlePh')} />
                  <TextField label={translate('pr.expCompany')} value={exp.company} onChange={(v) => setF('experience', form.experience.map((x, xi) => xi === i ? { ...x, company: v } : x))} />
                  <TextField label={translate('pr.expFrom')} value={exp.from} onChange={(v) => setF('experience', form.experience.map((x, xi) => xi === i ? { ...x, from: v } : x))} placeholder={translate('pr.expFromPh')} />
                  <TextField label={translate('pr.expTo')} value={exp.to} onChange={(v) => setF('experience', form.experience.map((x, xi) => xi === i ? { ...x, to: v } : x))} placeholder={translate('pr.expToPh')} />
                  <Field label={translate('pr.expResp')} full>
                    <textarea className="textarea" value={exp.responsibilities} onChange={(e) => setF('experience', form.experience.map((x, xi) => xi === i ? { ...x, responsibilities: e.target.value } : x))} placeholder={translate('pr.expRespPh')} />
                  </Field>
                  <TextField label={translate('pr.expReference')} value={exp.reference} onChange={(v) => setF('experience', form.experience.map((x, xi) => xi === i ? { ...x, reference: v } : x))} />
                </div>
              </div>
            ))}
            <button type="button" className="btn btn--secondary btn--sm" style={{ alignSelf: 'flex-start' }} onClick={() => setF('experience', [...form.experience, emptyExp()])}>
              <Icon path={I.plus} className="icon--sm" />{translate('pr.addExperience')}
            </button>
          </Accordion>

          <Accordion title={translate('pr.secSkills')} icon={I.plus}>
            <div>
              <p className="hint" style={{ marginBottom: 8 }}>{translate('pr.skillsHint')}</p>
              <div className="btn-row" style={{ marginBottom: 8 }}>
                <input
                  className="input"
                  style={{ flex: '1 1 220px' }}
                  value={form.newSkill}
                  placeholder={translate('pr.skillsPh')}
                  onChange={(e) => setF('newSkill', e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && form.newSkill.trim()) {
                      setF('skills', [...form.skills, form.newSkill.trim()]);
                      setF('newSkill', '');
                    }
                  }}
                />
                <button type="button" className="btn btn--secondary btn--sm" disabled={!form.newSkill.trim()} onClick={() => { setF('skills', [...form.skills, form.newSkill.trim()]); setF('newSkill', ''); }}>
                  <Icon path={I.plus} className="icon--sm" />{translate('pr.addSkill')}
                </button>
              </div>
              <div className="chip-row">
                {form.skills.map((s, i) => (
                  <span className="chip" key={`${s}-${i}`}>{s}
                    <button type="button" aria-label={translatef('pr.removeNamed', s)} onClick={() => setF('skills', form.skills.filter((_, x) => x !== i))}><Icon path={I.x} className="icon--sm" /></button>
                  </span>
                ))}
                {form.skills.length === 0 && <span className="hint">{translate('pr.skillsEmpty')}</span>}
              </div>
            </div>
            <div>
              <p className="hint" style={{ marginBottom: 8 }}>{translate('pr.customHint')}</p>
              <div className="stack">
                {form.custom.map((row, i) => (
                  <div className="custom-row" key={i}>
                    <input className="input" placeholder={translate('pr.customKeyPh')} value={row.key} onChange={(e) => setF('custom', form.custom.map((x, xi) => xi === i ? { ...x, key: e.target.value } : x))} />
                    <input className="input" placeholder={translate('pr.customValPh')} value={row.value} onChange={(e) => setF('custom', form.custom.map((x, xi) => xi === i ? { ...x, value: e.target.value } : x))} />
                    <button type="button" className="btn btn--danger btn--sm" onClick={() => requestRemoveEntry('custom', i)} aria-label={translate('pr.removeField')}><Icon path={I.trash} className="icon--sm" /></button>
                  </div>
                ))}
              </div>
              <button type="button" className="btn btn--secondary btn--sm" style={{ marginTop: 8 }} onClick={() => setF('custom', [...form.custom, { key: '', value: '' }])}>
                <Icon path={I.plus} className="icon--sm" />{translate('pr.addCustom')}
              </button>
            </div>
          </Accordion>
    </div>
  );

  const renderProfiles = () => (
    <div className="main-inner">
      <header className="page-head">
        <h1>{translate('pr.title')}</h1>
        <p>{translate('pr.sub')}</p>
      </header>
      <div className="profiles-layout">
        <div className="card profile-list-panel">
          <h2 className="card-title">{translate('pr.savedTitle')}</h2>
          <p className="card-sub">{translatef('pr.savedCount', String(profiles.length))}</p>
          <div className="search-wrap" style={{ marginBottom: 10 }}>
            <span className="search-icon"><Icon path={I.search} className="icon--sm" /></span>
            <input className="input search-input" type="search" placeholder={translate('pr.searchPlaceholder')} value={profileQuery} onChange={(e) => setProfileQuery(e.target.value)} aria-label={translate('pr.searchAria')} />
          </div>
          {profiles.length > 0 && (
            <button type="button" className="btn btn--primary" style={{ width: '100%', marginBottom: 12 }} onClick={startNew}>
              <Icon path={I.plus} className="icon--sm" />{translate('pr.newProfile')}
            </button>
          )}
          {profiles.length === 0 && <p className="hint">{translate('pr.empty')}</p>}
          {filteredProfiles.length === 0 && profiles.length > 0 && <p className="hint">{translate('pr.noMatch')}</p>}
          <div className="stack">
            {filteredProfiles.map((p) => (
              <div className={`profile-row${editingId === p.id ? ' profile-row--active' : ''}`} key={p.id}>
                <button
                  type="button"
                  className="profile-row__select"
                  onClick={() => loadForEdit(p.id)}
                  aria-current={editingId === p.id ? 'true' : undefined}
                  title={translate('pr.selectProfileAria')}
                >
                  <div className="profile-row__meta">
                    <div className="profile-row__name">{p.label}</div>
                    {(p.fullName || p.mobile) && (
                      <div className="profile-row__sub">{[p.fullName, p.mobile].filter(Boolean).join(' · ')}</div>
                    )}
                  </div>
                  {editingId === p.id && <span className="tag tag--ok">{translate('pr.selectedTag')}</span>}
                </button>
                <div className="profile-row__actions">
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => loadForEdit(p.id)}>
                    <Icon path={I.pencil} className="icon--sm" /><span className="btn__label">{translate('common.edit')}</span>
                  </button>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleCopy(p.id)}>
                    <Icon path={I.copy} className="icon--sm" /><span className="btn__label">{translate('common.copy')}</span>
                  </button>
                  <button type="button" className="btn btn--danger btn--sm" onClick={() => setDeleteTarget(p)}>
                    <Icon path={I.trash} className="icon--sm" /><span className="btn__label">{translate('common.delete')}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {editorMode === 'form' ? (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="editor-head">
              <div style={{ minWidth: 0 }}>
                <h2 className="card-title" style={{ margin: 0 }}>
                  {editingId ? translate('pr.editHeading') : translate('pr.newHeading')}
                  {editingId && selectedProfileLabel && (
                    <span className="tag tag--ok" style={{ marginLeft: 8, verticalAlign: 'middle' }}>{selectedProfileLabel}</span>
                  )}
                </h2>
                <p className="card-sub" style={{ margin: '3px 0 0' }}>{editingId ? translate('pr.editSub') : translate('pr.newSub')}</p>
              </div>
              <button type="button" className="btn btn--primary editor-head__save" onClick={() => void handleSave()} disabled={saving}>
                {saving ? <span className="spinner" aria-hidden="true" /> : <Icon path={I.check} className="icon--sm" />}
                {editingId ? translate('pr.saveProfile') : translate('pr.createProfile')}
              </button>
            </div>
            {profileFormFields}
            <div className="btn-row">
              <button type="button" className="btn btn--primary" onClick={() => void handleSave()} disabled={saving}>
                {saving ? <span className="spinner" aria-hidden="true" /> : <Icon path={I.check} className="icon--sm" />}
                {editingId ? translate('pr.saveProfile') : translate('pr.createProfile')}
              </button>
              <button type="button" className="btn btn--secondary" onClick={closeEditor}>{translate('common.cancel')}</button>
              <span className="hint">{translate('pr.requiredNote')}</span>
            </div>
          </div>
        ) : profiles.length === 0 ? (
          <div className="card profiles-empty">
            <span className="profiles-empty__icon" aria-hidden="true"><Icon path={I.user} className="icon--lg" /></span>
            <h2 className="card-title" style={{ margin: 0 }}>{translate('pr.emptyTitle')}</h2>
            <p className="card-sub" style={{ maxWidth: 380, margin: 0 }}>{translate('pr.emptyText')}</p>
            <button type="button" className="btn btn--primary" onClick={startNew} style={{ marginTop: 6 }}>
              <Icon path={I.plus} className="icon--sm" />{translate('pr.newProfile')}
            </button>
          </div>
        ) : (
          <div className="card profiles-empty">
            <span className="profiles-empty__icon" aria-hidden="true"><Icon path={I.user} className="icon--lg" /></span>
            <h2 className="card-title" style={{ margin: 0 }}>{translate('pr.selectTitle')}</h2>
            <p className="card-sub" style={{ maxWidth: 380, margin: 0 }}>{translate('pr.selectText')}</p>
          </div>
        )}
      </div>
    </div>
  );

  const renderDocuments = () => (
    <div className="main-inner">
      <header className="page-head">
        <h1>{translate('doc.title')}</h1>
        <p>{translate('doc.sub')}</p>
      </header>
      <div className="card">
        <h2 className="card-title">{translate('doc.addTitle')}</h2>
        <p className="card-sub">{translate('doc.addSub')}</p>
        <div className="form-grid">
          <Field label={translate('doc.profile')}>
            <select className="select" value={docProfileId} onChange={(e) => setDocProfileId(e.target.value)}>
              <option value="">{translate('doc.chooseProfile')}</option>
              {profiles.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </Field>
          <Field label={translate('doc.type')}>
            <select className="select" value={docType} onChange={(e) => setDocType(e.target.value)}>
              <option value="NID">{translate('doc.typeNid')}</option>
              <option value="PASSPORT">{translate('doc.typePassport')}</option>
              <option value="CERTIFICATE">{translate('doc.typeCert')}</option>
              <option value="OTHER">{translate('doc.typeOther')}</option>
            </select>
          </Field>
          <TextField label={translate('doc.name')} value={docName} onChange={setDocName} placeholder={translate('doc.namePh')} />
          <Field label={translate('doc.file')} hint={docFile ? docFile.name : undefined}>
            <input className="input" type="file" accept=".pdf,image/*" onChange={(e) => setDocFile(e.target.files?.[0] || null)} />
          </Field>
        </div>
        <div className="btn-row" style={{ marginTop: 12 }}>
          <button type="button" className="btn btn--primary" onClick={() => void handleAddDocument()} disabled={!docProfileId || !docFile}>
            <Icon path={I.upload} className="icon--sm" />{translate('doc.addBtn')}
          </button>
        </div>
      </div>
      <div className="card">
        <h2 className="card-title">{translate('doc.listTitle')}</h2>
        <div className="form-grid" style={{ marginBottom: 12, maxWidth: 420 }}>
          <Field label={translate('doc.profile')}>
            <select className="select" value={docProfileId} onChange={(e) => setDocProfileId(e.target.value)}>
              <option value="">{translate('doc.chooseProfile')}</option>
              {profiles.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </Field>
        </div>
        {profiles.length === 0 && <p className="hint">{translate('doc.noneSelected')}</p>}
        {docProfileId && docList.length === 0 && <p className="hint">{translate('doc.none')}</p>}
        <div className="stack">
          {docList.map((d: any, i: number) => (
            <div className="doc-row" key={i}>
              <span><strong>{d.name}</strong> <span className="muted">· {docTypeLabel(d.type)}</span></span>
              <button type="button" className="btn btn--danger btn--sm" onClick={() => setDeleteDocTarget({ index: i, name: d.name })}><Icon path={I.trash} className="icon--sm" />{translate('common.delete')}</button>
            </div>
          ))}
        </div>
        <p className="hint" style={{ marginTop: 10 }}>{translate('doc.note')}</p>
      </div>
    </div>
  );

  const renderSecurity = () => (
    <div className="main-inner">
      <header className="page-head">
        <h1>{translate('sec.title')}</h1>
        <p>{translate('sec.sub')}</p>
      </header>
      <div className="card">
        <h2 className="card-title">{translate('sec.statusTitle')}</h2>
        {securityEnabled ? (
          <>
            <p className="card-sub">
              <span className="tag tag--ok">{translate('sec.modeProtectedTitle')}</span>{' '}
              {translatef('sec.statusUnlocked', String(profiles.length))}
              {secSettings?.autoLockEnabled && secSettings.deadline
                ? ` · ` + translatef('sec.autoLockAt', new Date(secSettings.deadline).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))
                : ''}
            </p>
            <div className="btn-row">
              <button type="button" className="btn btn--secondary" onClick={handleLock}><Icon path={I.lock} className="icon--sm" />{translate('sec.lockNow')}</button>
            </div>
          </>
        ) : (
          <p className="card-sub" style={{ margin: 0 }}>
            <span className="tag tag--ok">{translate('sec.modeConvenienceTitle')}</span>{' '}
            {translate('sec.convenienceStatus')}
          </p>
        )}
      </div>

      <div className="card">
        <h2 className="card-title">{translate('sec.modeTitle')}</h2>
        <p className="card-sub">
          {securityEnabled ? translate('sec.modeProtectedDesc') : translate('sec.modeConvenienceDesc')}
        </p>
        <div className="radio-cards" role="radiogroup" aria-label={translate('sec.modeTitle')}>
          <label className="radio-card">
            <input type="radio" name="vault-mode" checked={!securityEnabled} onChange={() => requestModeChange('convenience')} />
            <span>
              <span className="radio-card__title">{translate('sec.modeConvenienceTitle')}</span>
              <span className="radio-card__text" style={{ display: 'block' }}>{translate('sec.modeConvenienceText')}</span>
            </span>
          </label>
          <label className="radio-card">
            <input type="radio" name="vault-mode" checked={securityEnabled} onChange={() => requestModeChange('protected')} />
            <span>
              <span className="radio-card__title">{translate('sec.modeProtectedTitle')}</span>
              <span className="radio-card__text" style={{ display: 'block' }}>{translate('sec.modeProtectedText')}</span>
            </span>
          </label>
        </div>
        {!securityEnabled && protectedFormOpen && (
          <>
            <div className="form-grid" style={{ marginTop: 14 }}>
              <Field label={translate('sec.newPass')} hint={translate('sec.protectedPassHint')}>
                <input className="input" type="password" value={protPass} onChange={(e) => setProtPass(e.target.value)} autoComplete="new-password" />
              </Field>
              <Field label={translate('sec.confirmPass')}>
                <input className="input" type="password" value={protConfirm} onChange={(e) => setProtConfirm(e.target.value)} autoComplete="new-password" />
              </Field>
            </div>
            <div className="btn-row" style={{ marginTop: 12 }}>
              <button type="button" className="btn btn--primary" onClick={() => void handleEnableProtection()} disabled={!protPass || !protConfirm}>
                <Icon path={I.shield} className="icon--sm" />{translate('sec.enableProtectedBtn')}
              </button>
              <button type="button" className="btn btn--secondary" onClick={() => { setProtectedFormOpen(false); setProtPass(''); setProtConfirm(''); }}>
                {translate('common.cancel')}
              </button>
            </div>
          </>
        )}
      </div>

      <div className="card">
        <h2 className="card-title">{translate('sec.autoTitle')}</h2>
        <p className="card-sub">
          {secSettings?.autoLockEnabled ? translate('sec.autoOnDesc') : translate('sec.autoOffDesc')}
        </p>
        <label className="check-row" style={{ fontSize: 14.5, fontWeight: 650, marginBottom: 12 }}>
          <input
            type="checkbox"
            checked={!!secSettings?.autoLockEnabled}
            onChange={(e) => handleAutoLockToggle(e.target.checked)}
            aria-label={translate('sec.autoLabel')}
            disabled={!securityEnabled}
          />
          {translate('sec.autoLabel')}
          <span className={`tag ${secSettings?.autoLockEnabled ? 'tag--ok' : 'tag--muted'}`} aria-live="polite">
            {secSettings?.autoLockEnabled ? 'ON' : 'OFF'}
          </span>
        </label>
        {secSettings?.autoLockEnabled && (
          <div className="form-grid">
            <Field label={translate('sec.autoLockAfter')} hint={translate('sec.autoLockHint')}>
              <select
                className="select"
                value={secSettings.minutes}
                onChange={(e) => handleAutoLockMinutes(Number(e.target.value))}
                aria-label={translate('sec.autoLockAfter')}
              >
                {[5, 10, 15, 30].map((m) => (
                  <option key={m} value={m}>{translatef('common.minutes', String(m))}</option>
                ))}
              </select>
            </Field>
          </div>
        )}
        <p className="hint" style={{ marginTop: 10 }}>
          {securityEnabled ? translate('sec.autoNote') : translate('sec.autoInactive')}
        </p>
      </div>
      {securityEnabled && (
      <div className="card">
        <h2 className="card-title">{translate('sec.rotateTitle')}</h2>
        <p className="card-sub">{translate('sec.rotateSub')}</p>
        <div className="form-grid">
          <Field label={translate('sec.newPass')}><input className="input" type="password" value={newPassphrase} onChange={(e) => setNewPassphrase(e.target.value)} autoComplete="new-password" /></Field>
          <Field label={translate('sec.confirmPass')}><input className="input" type="password" value={confirmPassphrase} onChange={(e) => setConfirmPassphrase(e.target.value)} autoComplete="new-password" /></Field>
        </div>
        <div className="btn-row" style={{ marginTop: 12 }}>
          <button type="button" className="btn btn--primary" onClick={handleRotate} disabled={rotating || !newPassphrase || !confirmPassphrase}>{translate('sec.changeBtn')}</button>
        </div>
      </div>
      )}
      <div className="card">
        <h2 className="card-title">{translate('sec.recoveryTitle')}</h2>
        <p className="card-sub">
          {translate('sec.recoverySub')}
        </p>
        <button type="button" className="btn btn--primary" onClick={() => setRecoveryConfirm(true)}><Icon path={I.shield} className="icon--sm" />{translate('sec.recoveryBtn')}</button>
        {shares && (
          <div style={{ marginTop: 14 }}>
            <span className="share-box"><code>{translatef('sec.shareN', '1')}{shares.share1}</code></span>
            <span className="share-box"><code>{translatef('sec.shareN', '2')}{shares.share2}</code></span>
            <span className="share-box"><code>{translatef('sec.shareN', '3')}{shares.share3}</code></span>
            <div className="btn-row">
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => navigator.clipboard?.writeText(translatef('sec.copySharesText', shares.share1, shares.share2, shares.share3))}>
                <Icon path={I.copy} className="icon--sm" />{translate('sec.copyShares')}
              </button>
              <span className="hint">{translate('sec.sharesOffline')}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  const renderBackup = () => (
    <div className="main-inner">
      <header className="page-head">
        <h1>{translate('bak.title')}</h1>
        <p>{translate('bak.sub')}</p>
      </header>
      <div className="card">
        <h2 className="card-title">{translate('ov.exportBackup')}</h2>
        <p className="card-sub">{translate('bak.exportSub')}</p>
        <button type="button" className="btn btn--primary" onClick={handleExport}><Icon path={I.download} className="icon--sm" />{translate('bak.exportBtn')}</button>
      </div>
      <div className="card">
        <h2 className="card-title">{translate('bak.restoreTitle')}</h2>
        <p className="card-sub">{translate('bak.restoreSub')}</p>
        <div className="form-grid">
          <Field label={translate('bak.passLabel')} hint={translate('bak.passHint')}>
            <input className="input" type="password" value={backupPassphrase} onChange={(e) => setBackupPassphrase(e.target.value)} autoComplete="off" />
          </Field>
          <Field label={translate('bak.fileLabel')}>
            <input className="input" type="file" accept="application/json,.json" onChange={(e) => handleRestoreFile(e.target.files?.[0])} />
          </Field>
        </div>
      </div>
      <div className="card">
        <h2 className="card-title">{translate('bak.habitsTitle')}</h2>
        <p className="hint" style={{ margin: 0, whiteSpace: 'pre-line' }}>
          {translate('bak.habitsText')}
        </p>
      </div>
    </div>
  );

  const capLabel: Record<string, string> = {
    repeatedSections: 'af.capRepeated',
    dependentDropdowns: 'af.capDependent',
    customDatePicker: 'af.capDate',
    fileUpload: 'af.capFile',
    captchaOtp: 'af.capCaptcha',
  };

  const renderAutofill = () => (
    <div className="main-inner">
      <header className="page-head">
        <h1>{translate('af.title')}</h1>
        <p>{translate('af.sub')}</p>
      </header>
      <div className="card">
        <h2 className="card-title">{translate('af.dedTitle')}</h2>
        <p className="card-sub">{translate('af.dedSub')}</p>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>{translate('af.thSite')}</th><th>{translate('af.thStatus')}</th><th>{translate('af.thHandles')}</th></tr></thead>
            <tbody>
              {sites.map((s, i) => (
                <tr key={i}>
                  <td>{s.domains.join(', ')}</td>
                  <td><span className="tag tag--ok">{s.status}</span> <span className="muted">v{s.version}</span></td>
                  <td>
                    {Object.entries(s.capabilities)
                      .filter(([, v]) => v)
                      .map(([k]) => (capLabel[k] ? translate(capLabel[k]) : k))
                      .join(' · ') || translate('af.basicMatching')}
                  </td>
                </tr>
              ))}
              {sites.length === 0 && (
                <tr><td colSpan={3} className="muted">{translate('af.fallbackRow')}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card">
        <h2 className="card-title">{translate('af.genericTitle')}</h2>
        <p className="hint" style={{ margin: 0 }}>
          {translate('af.genericText')}
        </p>
        <div className="btn-row" style={{ marginTop: 12 }}>
          <button type="button" className="btn btn--secondary" onClick={openSidePanel}><Icon path={I.panel} className="icon--sm" />{translate('af.openSidePanel')}</button>
          <button type="button" className="btn btn--secondary" onClick={() => go('profiles')}>{translate('af.manageProfiles')}</button>
        </div>
      </div>
    </div>
  );

  const renderLanguage = () => (
    <div className="main-inner">
      <header className="page-head">
        <h1>{translate('lang.title')}</h1>
        <p>{translate('lang.sub')}</p>
      </header>
      <div className="radio-cards">
        <label className="radio-card">
          <input type="radio" name="language" checked={language === 'en'} onChange={() => handleLanguage('en')} />
          <span>
            <span className="radio-card__title">{translate('lang.enTitle')}</span>
            <span className="radio-card__text" style={{ display: 'block' }}>{translate('lang.enText')}</span>
          </span>
        </label>
        <label className="radio-card">
          <input type="radio" name="language" checked={language === 'bn'} onChange={() => handleLanguage('bn')} />
          <span>
            <span className="radio-card__title">{translate('lang.bnTitle')}</span>
            <span className="radio-card__text" style={{ display: 'block' }}>{translate('lang.bnText')}</span>
          </span>
        </label>
      </div>
      <p className="hint">{translate('lang.note')}</p>
    </div>
  );

  const renderPrivacy = () => {
    const manifest = chrome.runtime.getManifest();
    return (
      <div className="main-inner">
        <header className="page-head">
          <h1>{translate('priv.title')}</h1>
          <p>{translate('priv.sub')}</p>
        </header>
        <div className="card">
          <h2 className="card-title">{translate('priv.howTitle')}</h2>
          <p className="hint" style={{ margin: 0, whiteSpace: 'pre-line' }}>
            {translate('priv.howText')}
          </p>
        </div>
        <div className="card">
          <h2 className="card-title">{translate('priv.permTitle')}</h2>
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>{translate('priv.thPerm')}</th><th>{translate('priv.thWhy')}</th></tr></thead>
              <tbody>
                <tr><td><code>storage</code></td><td>{translate('priv.pStorage')}</td></tr>
                <tr><td><code>activeTab</code> / <code>scripting</code></td><td>{translate('priv.pScripting')}</td></tr>
                <tr><td><code>sidePanel</code></td><td>{translate('priv.pSidePanel')}</td></tr>
                <tr><td>{translate('priv.pOptionalName')}</td><td>{translate('priv.pOptional')}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
        <div className="card">
          <h2 className="card-title">{translate('priv.aboutTitle')}</h2>
          <p className="hint" style={{ margin: 0, whiteSpace: 'pre-line' }}>
            {translatef('priv.aboutText', manifest.version || '0.1.0', String(manifest.manifest_version))}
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
      <aside
        className={`sidebar${navOpen ? ' sidebar--nav-open' : ''}`}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && navOpen) {
            setNavOpen(false);
            document.getElementById('nav-toggle')?.focus();
          }
        }}
      >
        <div className="brand-row">
          <span className="brand-mark" aria-hidden="true">A</span>
          <div>
            <div className="brand-name">AbedonFill</div>
            <div className="brand-sub">{translate('opt.brandSub')}</div>
          </div>
          <button
            id="nav-toggle"
            type="button"
            className="nav-toggle"
            aria-expanded={navOpen}
            aria-controls="main-nav"
            aria-label={translate('opt.navMenu')}
            onClick={() => setNavOpen((v) => !v)}
          >
            <Icon path={navOpen ? I.x : I.menu} className="icon--lg" />
          </button>
        </div>
        <nav id="main-nav" className="nav-list" aria-label={translate('opt.navAria')}>
          {NAV.map((n) => (
            <button
              key={n.id}
              type="button"
              className={`nav-item${page === n.id ? ' active' : ''}`}
              onClick={() => go(n.id)}
              aria-current={page === n.id ? 'page' : undefined}
            >
              <Icon path={n.icon} className="icon--sm" /> {translate(n.labelKey)}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="vault-mini">
            <span className="dot dot--on" aria-hidden="true" />
            <span className="vault-mini__text">{translate('opt.vaultUnlocked')}</span>
          </div>
          {securityEnabled && (
            <button type="button" className="btn btn--secondary btn--sm" onClick={handleLock}>
              <Icon path={I.lock} className="icon--sm" />{translate('opt.lockVault')}
            </button>
          )}
        </div>
      </aside>

      <main className="main">
        <div className="main-inner">
          {error && <p className="banner banner--error" role="alert"><Icon path={I.alert} className="icon--sm" /><span>{error}</span></p>}
          {status && <p className="banner banner--success" role="status" aria-live="polite"><Icon path={I.check} className="icon--sm" /><span>{status}</span></p>}
          {pageContent()}
        </div>
      </main>

      <ConfirmDialog
        open={discardOpen}
        title={translate('dlg.discardTitle')}
        message={translate('dlg.discardMsg')}
        confirmLabel={translate('dlg.discardBtn')}
        cancelLabel={translate('dlg.keepEditing')}
        danger
        onConfirm={() => {
          const action = pendingActionRef.current;
          pendingActionRef.current = null;
          setDiscardOpen(false);
          action?.();
        }}
        onCancel={() => { pendingActionRef.current = null; setDiscardOpen(false); }}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title={translate('dlg.deleteProfileTitle')}
        message={deleteTarget ? translatef('dlg.deleteProfileMsg', deleteTarget.label) : ''}
        confirmLabel={translate('common.delete')}
        danger
        busy={deleting}
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={!!pendingRemove}
        title={translate('dlg.removeEntryTitle')}
        message={translate('dlg.removeEntryMsg')}
        confirmLabel={translate('common.delete')}
        danger
        onConfirm={() => { if (pendingRemove) applyRemove(pendingRemove.kind, pendingRemove.index); setPendingRemove(null); }}
        onCancel={() => setPendingRemove(null)}
      />

      <ConfirmDialog
        open={!!deleteDocTarget}
        title={translate('dlg.deleteDocTitle')}
        message={deleteDocTarget ? translatef('dlg.deleteDocMsg', deleteDocTarget.name) : ''}
        confirmLabel={translate('common.delete')}
        danger
        onConfirm={async () => { if (deleteDocTarget) { await handleDeleteDocument(deleteDocTarget.index); setDeleteDocTarget(null); } }}
        onCancel={() => setDeleteDocTarget(null)}
      />

      <ConfirmDialog
        open={!!pendingRestore}
        title={translate('dlg.restoreTitle')}
        message={pendingRestore ? translatef('dlg.restoreMsg', pendingRestore.fileName) : ''}
        confirmLabel={translate('dlg.restoreBtn')}
        busy={restoring}
        onConfirm={handleRestoreConfirmed}
        onCancel={() => setPendingRestore(null)}
      />

      <ConfirmDialog
        open={secOffConfirm}
        title={translate('dlg.secOffTitle')}
        message={translate('dlg.secOffMsg')}
        confirmLabel={translate('dlg.secOffBtn')}
        danger
        onConfirm={async () => { setSecOffConfirm(false); await handleDisableProtection(); }}
        onCancel={() => setSecOffConfirm(false)}
      />

      <ConfirmDialog
        open={recoveryConfirm}
        title={translate('dlg.recoveryTitle')}
        message={translate('dlg.recoveryMsg')}
        confirmLabel={translate('dlg.recoveryBtn')}
        onConfirm={async () => { setRecoveryConfirm(false); await handleRecovery(); }}
        onCancel={() => setRecoveryConfirm(false)}
      />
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
