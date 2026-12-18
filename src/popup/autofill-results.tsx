import React from 'react';
import { translate, translatef } from '@/localization/i18n';
import type { AutofillFieldResult, AutofillFieldStatus, AutofillReport } from '@/shared/autofill-result';

/**
 * Bottom-up Autofill results drawer.
 *
 * Original AbedonFill design: a compact Forest-Green summary bar fixed to the
 * bottom of the popup, expanding upward into grouped field outcomes. It shows
 * labels, matched profile fields and reasons only - never applicant values.
 */

const Chevron = ({ up }: { up: boolean }) => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {up ? <path d="m6 15 6-6 6 6" /> : <path d="m6 9 6 6 6-6" />}
  </svg>
);

/** Reuses existing profile-form translations where possible. */
const CANONICAL_LABEL_KEYS: Record<string, string> = {
  fullName: 'pr.fFullName',
  firstName: 'pr.fFullName',
  lastName: 'pr.fFullName',
  nameBn: 'pr.fNameBn',
  nameEn: 'pr.fNameEn',
  fatherName: 'pr.fFather',
  fatherBn: 'pr.fFatherBn',
  motherName: 'pr.fMother',
  motherBn: 'pr.fMotherBn',
  spouseName: 'pr.fSpouse',
  email: 'pr.fEmail',
  mobile: 'pr.fMobile',
  mobileConfirm: 'pr.fMobileConfirm',
  dateOfBirth: 'pr.fDob',
  gender: 'pr.fGender',
  nationality: 'pr.fNationality',
  religion: 'pr.fReligion',
  maritalStatus: 'pr.fMarital',
  bloodGroup: 'pr.fBlood',
  nid: 'pr.fNidNo',
  birthRegNo: 'pr.fBirthReg',
  passport: 'pr.fPassport',
  presentAddress: 'pr.secPresent',
  permanentAddress: 'pr.secPermanent',
  presentDivision: 'pr.addrDivision',
  presentDistrict: 'pr.addrDistrict',
  presentUpazila: 'pr.addrUpazila',
  presentPost: 'pr.addrPost',
  presentPostcode: 'pr.addrPostcode',
  presentCareOf: 'pr.addrCareOf',
  presentLine: 'pr.addrLine',
  permanentDivision: 'pr.addrDivision',
  permanentDistrict: 'pr.addrDistrict',
  permanentUpazila: 'pr.addrUpazila',
  permanentPost: 'pr.addrPost',
  permanentPostcode: 'pr.addrPostcode',
  permanentCareOf: 'pr.addrCareOf',
  permanentLine: 'pr.addrLine',
  division: 'pr.addrDivision',
  district: 'pr.addrDistrict',
  upazila: 'pr.addrUpazila',
  post: 'pr.addrPost',
  postcode: 'pr.addrPostcode',
  careOf: 'pr.addrCareOf',
  sscExam: 'pr.secSsc',
  hscExam: 'pr.secHsc',
  graExam: 'pr.secGra',
  masExam: 'pr.secMas',
  skills: 'pr.secSkills',
  professionalSummary: 'cv.field.summary',
};

function canonicalText(field: AutofillFieldResult): string {
  const key = field.canonical ? CANONICAL_LABEL_KEYS[field.canonical] : '';
  if (key) {
    const translated = translate(key);
    if (translated !== key) return translated;
  }
  if (field.profileField) return field.profileField;
  return field.canonical
    ? field.canonical.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ')
    : '';
}

function reasonText(field: AutofillFieldResult, status: AutofillFieldStatus): string {
  if (field.reasonCode) {
    const key = `result.reason.${field.reasonCode}`;
    const translated = translate(key);
    if (translated !== key) return translated;
  }
  if (field.reason) return field.reason;
  return translate(`result.status.${status}`);
}

const GROUPS: Array<{ status: AutofillFieldStatus; labelKey: string; tone: 'ok' | 'warn' | 'muted' | 'danger' }> = [
  { status: 'filled', labelKey: 'result.groupFilled', tone: 'ok' },
  { status: 'skipped', labelKey: 'result.groupSkipped', tone: 'warn' },
  { status: 'unmatched', labelKey: 'result.groupUnmatched', tone: 'muted' },
  { status: 'failed', labelKey: 'result.groupFailed', tone: 'danger' },
  { status: 'excluded', labelKey: 'result.groupExcluded', tone: 'muted' },
];

interface AutofillResultsProps {
  report: AutofillReport;
  open: boolean;
  onToggle: () => void;
}

export const AutofillResults: React.FC<AutofillResultsProps> = ({ report, open, onToggle }) => {
  const detailsId = React.useId();
  const groups = GROUPS.map((group) => ({
    ...group,
    items: report.fields.filter((field) => field.status === group.status),
  }));
  const stats: Array<[string, number]> = [
    ['result.statDetected', report.detected],
    ['result.statMatched', report.matched],
    ['result.statFilled', report.filled],
    ['result.statSkipped', report.skipped],
    ['result.statFailed', report.failed],
    ['result.statExcluded', report.excluded],
  ];

  return (
    <section className="results" aria-label={translate('result.title')}>
      <div className="results__bar">
        <span className={`results__badge ${report.failed > 0 ? 'results__badge--warn' : 'results__badge--ok'}`} aria-hidden="true">
          {report.failed > 0 ? '!' : '✓'}
        </span>
        <div className="results__summary">
          <strong className="results__title">{translate('result.title')}</strong>
          <span className="results__line">
            {translatef('result.filledShort', String(report.filled))}
            <span className="results__sep">·</span>
            {translatef('result.skippedShort', String(report.skipped))}
            <span className="results__sep">·</span>
            {translatef('result.failedShort', String(report.failed))}
          </span>
        </div>
        <button
          type="button"
          className="results__toggle"
          aria-expanded={open}
          aria-controls={detailsId}
          onClick={onToggle}
        >
          {open ? translate('result.collapse') : translate('result.expand')}
          <Chevron up={open} />
        </button>
      </div>

      {open && (
        <div className="results__details" id={detailsId} role="region" aria-label={translate('result.detailsAria')}>
          <div className="results__stats">
            {stats.map(([key, value]) => (
              <div className="results__stat" key={key}>
                <span className="results__stat-value">{value}</span>
                <span className="results__stat-label">{translate(key)}</span>
              </div>
            ))}
          </div>

          {groups.filter((group) => group.items.length > 0).map((group) => (
            <div className="result-group" key={group.status}>
              <div className="result-group__head">
                <span className={`dot dot--${group.tone}`} aria-hidden="true" />
                <span className="result-group__title">{translate(group.labelKey)}</span>
                <span className="result-group__count">{group.items.length}</span>
              </div>
              <ul className="result-list">
                {group.items.map((field, index) => (
                  <li className="result-item" key={`${field.id}-${index}`}>
                    <span className="result-item__main">
                      <span className="result-item__label" title={field.label}>{field.label}</span>
                      {field.canonical && <span className="result-item__profile">{canonicalText(field)}</span>}
                    </span>
                    <span className={`result-item__status result-item__status--${group.tone}`}>
                      {reasonText(field, group.status)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {groups.every((group) => group.items.length === 0) && (
            <p className="hint">{translate('result.noFields')}</p>
          )}
        </div>
      )}
    </section>
  );
};
