import { BaseAdapter, AdapterSupportStatus, AdapterCapabilities } from '@/autofill/adapters/adapter';
import { MatchCandidate } from '@/autofill/matching/matcher';
import { FieldDescriptor } from '@/autofill/detection/inspector';

/** Teletalk adapter - supports Teletalk.gov.bd government job application forms */
export class TeletalkAdapter implements BaseAdapter {
  /** @internal */
  private readonly supportStatus: AdapterSupportStatus = 'supported';
  /** @internal */
  private readonly version: string = '1.0.0';
  /** @internal */
  private readonly domains: ReadonlyArray<string> = [
    'teletalk.gov.bd',
    'www.teletalk.gov.bd',
  ];

  getSupportStatus(): AdapterSupportStatus {
    return this.supportStatus;
  }

  getDomains(): ReadonlyArray<string> {
    return this.domains;
  }

  getCapabilities(): AdapterCapabilities {
    return {
      repeatedSections: true,
      dependentDropdowns: true,
      customDatePicker: true,
      fileUpload: false,
      captchaOtp: false,
    };
  }

  getVersion(): string {
    return this.version;
  }

  /** Enhance a match candidate with Teletalk-specific field mapping */
  enhanceMatchCandidate(
    candidate: MatchCandidate,
    _profileData: Record<string, any>,
  ): MatchCandidate {
    // Teletalk-specific alias mapping for Bangladesh government forms
    // Canonical names (from/to) are shared across education and experience sections
    const teletalkAliases: Record<string, string> = {
      // Education section aliases
      exam: 'exam_type',
      result: 'pass_result',
      organization: 'institution_name',
      from: 'education_start_date',
      to: 'education_end_date',
      // Personal fields (shared across both sections)
      fullName: 'full_name',
      dateOfBirth: 'date_of_birth',
      email: 'email_address',
      phone: 'mobile_number',
      // Experience section aliases (same canonical names reused)
      company: 'employer_name',
      responsibilities: 'key_responsibilities',
    };

    const alias = teletalkAliases[candidate.canonical];
    if (alias) {
      return {
        ...candidate,
        alias,
      };
    }

    return candidate;
  }

  /** Inject a fill value using Teletalk-specific DOM interaction */
  async injectFillValue(
    descriptor: FieldDescriptor,
    value: string,
  ): Promise<boolean> {
    // Teletalk forms often use framework-specific widgets
    // Dispatch native input event for compatibility
    if (descriptor.domId) {
      const el = document.getElementById(descriptor.domId);
      if (el && (el as Node).nodeType === Node.ELEMENT_NODE) {
        const htmlEl = el as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
        htmlEl.value = value;
        htmlEl.dispatchEvent(new Event('input', { bubbles: true }));
        htmlEl.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
    }

    // Fallback: search by name
    if (descriptor.name) {
      const el = document.querySelector(
        `input[name="${descriptor.name}"],
         textarea[name="${descriptor.name}"],
         select[name="${descriptor.name}"]`,
      ) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
      if (el) {
        el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
    }

    // Fallback: search by label
    if (descriptor.label) {
      const fields = document.querySelectorAll(
        'input, textarea, select',
      ) as NodeListOf<
        | HTMLInputElement
        | HTMLTextAreaElement
        | HTMLSelectElement
      >;
      for (const el of fields) {
        const ariaLabel = el.getAttribute('aria-label');
        if (
          ariaLabel &&
          ariaLabel.toLowerCase().includes(descriptor.label.toLowerCase())
        ) {
          ;(el as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value = value;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        }
      }
    }

    return false;
  }
}