import { BaseAdapter, AdapterSupportStatus, AdapterCapabilities } from '@/autofill/adapters/adapter';
import { MatchCandidate } from '@/autofill/matching/matcher';
import { FieldDescriptor } from '@/autofill/detection/inspector';
import { TELETALK_SELECT_GATES, resolveTeletalkFieldKey } from './teletalk-mapping';

/** Teletalk adapter - supports Teletalk government job application forms */
export class TeletalkAdapter implements BaseAdapter {
  /** @internal */
  private readonly supportStatus: AdapterSupportStatus = 'supported';
  /** @internal */
  private readonly version: string = '1.1.0';
  /** @internal */
  private readonly domains: ReadonlyArray<string> = [
    'teletalk.gov.bd',
    'www.teletalk.gov.bd',
    'teletalk.com.bd',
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
    descriptor?: FieldDescriptor,
  ): MatchCandidate {
    if (!descriptor) return candidate;

    // Yes/No gate selects (NID / birth registration / passport) must map to a
    // boolean, not to the identity number itself; the number lives in a detail
    // input that the gate reveals.
    const gateKey = descriptor.name || descriptor.domId || '';
    const gate = descriptor.type === 'select' ? TELETALK_SELECT_GATES[gateKey] : undefined;
    const exact = gate || resolveTeletalkFieldKey(descriptor.name, descriptor.domId);
    if (!exact) return candidate;

    return {
      ...candidate,
      canonical: exact,
      alias: exact,
      confidence: Math.max(candidate.confidence, 0.98),
    };
  }

  /** Teletalk result-type selects need the scale that belongs to the level. */
  normalizeFillValue(
    descriptor: FieldDescriptor,
    _canonical: string,
    value: string,
  ): string {
    const name = descriptor.name || '';
    if (/^(ssc|hsc)_result_type$/.test(name)) {
      const five = descriptor.options?.find((option) => /out of 5/i.test(option.label));
      const four = descriptor.options?.find((option) => /out of 4/i.test(option.label));
      if (five && (/gpa/i.test(value) || (four && value === four.value))) return five.value;
    }
    if (/^(gra|mas)_result_type$/.test(name) && /cgpa/i.test(value)) {
      return descriptor.options?.find((option) => /out of 4/i.test(option.label))?.value || value;
    }
    return value;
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