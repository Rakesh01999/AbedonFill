/** Adapter support status */
export type AdapterSupportStatus = 'unsupported' | 'generic' | 'supported' | 'experimental';

/** Adapter capability flags */
export type AdapterCapabilities = {
  /** Handles repeated education/experience sections */
  repeatedSections: boolean;
  /** Handles dependent/dynamic dropdowns */
  dependentDropdowns: boolean;
  /** Custom date picker interaction */
  customDatePicker: boolean;
  /** File upload support */
  fileUpload: boolean;
  /** CAPTCHA/OTP handling */
  captchaOtp: boolean;
};

/** Per-adapter domain declaration */
export type AdapterDomainDeclaration = {
  /** Domains this adapter supports */
  domains: ReadonlyArray<string>;
  /** Whether the adapter requires host permissions */
  requiresHostPermissions: boolean;
};

/** MatchCandidate type import */
import type { MatchCandidate } from '@/autofill/matching/matcher';
import type { FieldDescriptor } from '@/autofill/detection/inspector';

/** Base adapter interface */
export interface BaseAdapter {
  /** Get the adapter's support status */
  getSupportStatus(): AdapterSupportStatus;

  /** Get the adapter's declared domains */
  getDomains(): ReadonlyArray<string>;

  /** Get the adapter's capabilities */
  getCapabilities(): AdapterCapabilities;

  /** Get the adapter's version */
  getVersion(): string;

  /** Site-specific field matching enhancement */
  enhanceMatchCandidate(
    candidate: MatchCandidate,
    profileData: Record<string, any>,
    descriptor?: FieldDescriptor,
  ): MatchCandidate;

  /** Site-specific field injection */
  injectFillValue(
    descriptor: FieldDescriptor,
    value: string,
  ): Promise<boolean>;

  /** Optional site-specific normalization of a planned value. */
  normalizeFillValue?(
    descriptor: FieldDescriptor,
    canonical: string,
    value: string,
  ): string;
}