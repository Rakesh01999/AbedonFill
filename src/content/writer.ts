import { FieldDescriptor } from '@/autofill/detection/inspector';

/** Write a value to a form field using native events.
 *  Dispatches trusted 'change' and 'input' events to notify the page.
 *  Safe for isolated-world execution; never accesses vault or sensitive data.
 */
export function writeValue(
  descriptor: FieldDescriptor,
  value: string,
): boolean {
  try {
    // Find the form element by searching up from the field
    let field: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null =
      null;

    // Use the descriptor's domId if available
    if (descriptor.domId) {
      const el = document.getElementById(descriptor.domId);
      if (el && (el as Node).nodeType === Node.ELEMENT_NODE) {
        field = el as
          | HTMLInputElement
          | HTMLTextAreaElement
          | HTMLSelectElement;
      }
    }

    // Fallback: search by name
    if (!field && descriptor.name) {
      const el = document.querySelector(
        `input[name="${descriptor.name}"],
textarea[name="${descriptor.name}"],
select[name="${descriptor.name}"]`,
      ) as
        | HTMLInputElement
        | HTMLTextAreaElement
        | HTMLSelectElement;
      if (el) field = el;
    }

    // Fallback: search by label
    if (!field && descriptor.label) {
      const fields = document.querySelectorAll(
        'input, textarea, select',
      ) as NodeListOf<
        | HTMLInputElement
        | HTMLTextAreaElement
        | HTMLSelectElement
      >;
      for (const el of fields) {
        const ariaLabel = el.getAttribute('aria-label');
        const placeholder = el.getAttribute('placeholder');
        if (
          ariaLabel &&
          ariaLabel.toLowerCase().includes(descriptor.label.toLowerCase())
        ) {
          field = el as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
          break;
        }
        if (
          placeholder &&
          placeholder.toLowerCase().includes(descriptor.label.toLowerCase())
        ) {
          field = el as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
          break;
        }
      }
    }

    // Fallback: search by the descriptor id
    if (!field && descriptor.id) {
      const el = document.getElementById(descriptor.id as string);
      if (el && (el as Node).nodeType === Node.ELEMENT_NODE) {
        field = el as
          | HTMLInputElement
          | HTMLTextAreaElement
          | HTMLSelectElement;
      }
    }

    if (!field) {
      console.warn(
        `[abedon-fill] Could not find field element for descriptor:`,
        descriptor,
      );
      return false;
    }

    // Skip hidden, disabled, or readonly fields
    // Use hasAttribute for readOnly since HTMLSelectElement may not have the typed property
    if (
      field.disabled ||
      field.hasAttribute('readonly') ||
      field.getAttribute('type') === 'hidden'
    ) {
      console.warn(
        `[abedon-fill] Field skipped - disabled/readonly:`,
        descriptor.id,
      );
      return false;
    }

    // Radio groups: check the option whose value matches the planned value.
    if (descriptor.type === 'radio' && descriptor.name) {
      const radios = document.querySelectorAll<HTMLInputElement>(
        `input[type="radio"][name="${CSS.escape(descriptor.name)}"]`,
      );
      for (const radio of Array.from(radios)) {
        if (radio.disabled) continue;
        if (radio.value === value) {
          radio.checked = true;
          radio.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
          radio.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
          return true;
        }
      }
      console.warn(`[abedon-fill] No radio option "${value}" in group ${descriptor.name}`);
      return false;
    }

    // Checkboxes: set the checked state from the planned value.
    if (field instanceof HTMLInputElement && field.type === 'checkbox') {
      const truthy =
        ['true', 'yes', 'on', '1'].includes(value.toLowerCase()) || value === field.value;
      field.checked = truthy;
      field.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
      field.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
      return truthy;
    }

    // Selects: choose the matching option by value or label, then set .value
    // (setAttribute('value', …) does not change a select's selection).
    if (field instanceof HTMLSelectElement) {
      const opt = Array.from(field.options).find(
        (o) => o.value === value || o.label === value || o.text.trim() === value,
      );
      if (!opt) {
        console.warn(`[abedon-fill] No select option matching "${value}" for ${descriptor.id}`);
        return false;
      }
      field.value = opt.value;
      field.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
      field.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
      return true;
    }

    // Do not overwrite values that are not empty, unless the field is explicitly empty
    const existingValue = field.getAttribute('value') || '';
    if (existingValue && existingValue !== value) {
      // Field already has user-entered content; do not overwrite without explicit approval
      console.debug(
        `[abedon-fill] Not overwriting existing value in field:`,
        descriptor.id,
      );
      return false;
    }

    // Set the value via the native setter so framework-controlled inputs and
    // textareas actually update (setAttribute('value') no-ops on textareas
    // and is ignored by React-controlled inputs).
    if (field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) {
      const proto =
        field instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(field, value);
      else field.value = value;
    }

    // Dispatch native events to notify the page and any frameworks
    const inputEvent = new Event('input', { bubbles: true, cancelable: true });
    const changeEvent = new Event('change', { bubbles: true, cancelable: true });

    field.dispatchEvent(inputEvent);
    field.dispatchEvent(changeEvent);

    console.debug(
      `[abedon-fill] Wrote value to field ${descriptor.id}:`,
      value,
    );
    return true;
  } catch (error) {
    console.error(`[abedon-fill] Error writing value to field:`, error);
    return false;
  }
}

/** Write values to multiple fields from a fill plan.
 *  Only writes to Confirmed entries; skips Needs review (requires user approval).
 *  Skips all Skipped entries (CAPTCHA, OTP, passwords, etc.).
 *  Never auto-submits the form.
 */
export function writeFillPlan(
  plan: ReadonlyArray<{
    status: 'Confirmed' | 'Needs review' | 'Skipped';
    descriptor?: FieldDescriptor;
    value?: string;
    canonical?: string;
  }>,
): {
  filled: number;
  skipped: number;
  needsReview: number;
} {
  let filled = 0;
  let skipped = 0;
  let needsReview = 0;

  for (const entry of plan) {
    // Skip fields that are marked as Skipped (hard skips: password, CAPTCHA, OTP, payment, etc.)
    if (entry.status === 'Skipped') {
      skipped++;
      continue;
    }

    // Fields needing review require explicit user approval - do not auto-fill
    if (entry.status === 'Needs review') {
      needsReview++;
      continue;
    }

    // Confirmed fields: auto-fill with safety checks
    if (entry.status === 'Confirmed' && entry.descriptor && entry.value) {
      const success = writeValue(entry.descriptor, entry.value);
      if (success) {
        filled++;
      }
    }
  }

  return { filled, skipped, needsReview };
}