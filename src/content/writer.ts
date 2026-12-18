import {
  findFieldElement,
  radioGroupElements,
  type FieldDescriptor,
  type FillableElement,
} from '@/autofill/detection/inspector';
import { findMatchingOption, isHardSkipField, normalizeDateForInput } from '@/autofill/field-policy';

/**
 * DOM writer for approved fill plans.
 *
 * Runs in the isolated content-script world. It never touches the vault, never
 * submits a form, and only writes entries the user approved. Values are set
 * through the native prototype setters so React/Vue/Angular-controlled inputs
 * observe the change, followed by input/change/blur events.
 */

export interface WriteResult {
  ok: boolean;
  reason?: string;
}

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const normalized = (value: string | null | undefined): string =>
  (value || '').toLowerCase().replace(/\s+/g, ' ').trim();

function labelOfRadio(radio: HTMLInputElement): string {
  return (radio.closest('label')?.textContent || radio.getAttribute('aria-label') || radio.value || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function dispatch(field: Element, type: 'input' | 'change' | 'blur' | 'focus'): void {
  if (type === 'input') {
    try {
      field.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, inputType: 'insertText' }));
      return;
    } catch {
      // InputEvent is unavailable in some test environments.
    }
  }
  field.dispatchEvent(new Event(type, { bubbles: type !== 'blur' && type !== 'focus', cancelable: true }));
}

function setNativeValue(field: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string): boolean {
  const prototype =
    field instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : field instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
  if (!setter) {
    field.value = value;
    return true;
  }
  setter.call(field, value);
  return true;
}

function setTextValue(field: HTMLInputElement | HTMLTextAreaElement, value: string): WriteResult {
  const current = field.value;
  if (current && current !== value) {
    return { ok: false, reason: 'already-filled' };
  }

  const previous = field.value;
  field.focus?.();
  setNativeValue(field, value);
  const validity = field.validity;
  if (validity) {
    const rejected =
      validity.typeMismatch || validity.patternMismatch || validity.badInput ||
      validity.rangeUnderflow || validity.rangeOverflow || validity.stepMismatch;
    if (rejected) {
      setNativeValue(field, previous);
      return { ok: false, reason: 'invalid-value' };
    }
  }
  dispatch(field, 'input');
  dispatch(field, 'change');
  field.blur?.();
  return { ok: true };
}

function setSelectValue(field: HTMLSelectElement, value: string): WriteResult {
  const options = Array.from(field.options)
    .filter((option) => !option.disabled)
    .map((option) => ({ value: option.value, label: (option.label || option.text || '').trim() }));
  const match = findMatchingOption(value, options);
  if (!match) return { ok: false, reason: 'no-matching-option' };

  // Don't overwrite a choice the user already made. A selected-by-default
  // option (placeholder or server default) may still be replaced.
  const selected = field.options[field.selectedIndex];
  if (field.value && field.value !== match.value && selected && !selected.defaultSelected) {
    return { ok: false, reason: 'already-filled' };
  }

  field.focus?.();
  setNativeValue(field, match.value);
  dispatch(field, 'input');
  dispatch(field, 'change');
  field.blur?.();
  // Verify the page kept the selection instead of resetting it.
  return field.value === match.value ? { ok: true } : { ok: false, reason: 'select-not-applied' };
}

function setRadioValue(field: HTMLInputElement, value: string): WriteResult {
  const radios = radioGroupElements(field);
  const wanted = normalized(value);
  const match =
    radios.find((radio) => normalized(radio.value) === wanted) ||
    radios.find((radio) => {
      const label = normalized(labelOfRadio(radio));
      return label === wanted || (wanted.length >= 3 && label.includes(wanted)) || (label.length >= 3 && wanted.includes(label));
    });
  if (!match) return { ok: false, reason: 'no-matching-radio' };

  const alreadyChecked = radios.find((radio) => radio.checked);
  if (alreadyChecked && alreadyChecked !== match) {
    return { ok: false, reason: 'already-filled' };
  }
  if (!match.checked) {
    match.click();
  } else {
    dispatch(match, 'change');
  }
  return { ok: true };
}

function setCheckboxValue(field: HTMLInputElement, value: string): WriteResult {
  const truthy = ['true', 'yes', 'on', '1', 'checked'].includes(value.toLowerCase()) || value === field.value;
  if (!truthy) {
    // Never un-check something the user may have chosen.
    return field.checked ? { ok: false, reason: 'already-filled' } : { ok: true };
  }
  if (!field.checked) {
    field.click();
  } else {
    dispatch(field, 'change');
  }
  return { ok: true };
}

function setContentEditableValue(field: HTMLElement, value: string): WriteResult {
  const current = (field.textContent || '').trim();
  if (current && current !== value) return { ok: false, reason: 'already-filled' };
  field.focus?.();
  field.textContent = value;
  dispatch(field, 'input');
  field.blur?.();
  return { ok: true };
}

/** Write a single approved value. Returns a detailed result (never throws). */
export function writeValue(descriptor: FieldDescriptor, value: string): WriteResult {
  try {
    if (isHardSkipField(descriptor)) return { ok: false, reason: 'unsupported-field' };
    const field: FillableElement | null = findFieldElement(descriptor);
    if (!field) return { ok: false, reason: 'field-not-found' };

    if ((field as HTMLInputElement).disabled || field.getAttribute('aria-disabled') === 'true') {
      return { ok: false, reason: 'disabled' };
    }
    if (field.hasAttribute('readonly') || field.getAttribute('aria-readonly') === 'true') {
      return { ok: false, reason: 'readonly' };
    }

    let finalValue = (value || '').trim();
    if (!finalValue) return { ok: false, reason: 'empty-value' };

    if (field instanceof HTMLInputElement && field.type === 'radio') {
      return setRadioValue(field, finalValue);
    }
    if (field instanceof HTMLInputElement && field.type === 'checkbox') {
      return setCheckboxValue(field, finalValue);
    }
    if (field instanceof HTMLSelectElement) {
      return setSelectValue(field, finalValue);
    }
    if (field instanceof HTMLInputElement && field.type === 'date') {
      finalValue = normalizeDateForInput(finalValue) || finalValue;
    }
    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
      return setTextValue(field, finalValue);
    }
    if (field.isContentEditable || descriptor.type === 'contenteditable') {
      return setContentEditableValue(field, finalValue);
    }
    return { ok: false, reason: 'unsupported-element' };
  } catch {
    return { ok: false, reason: 'write-error' };
  }
}

export interface FillPlanOutcome {
  filled: number;
  skipped: number;
  needsReview: number;
  failed: number;
  failures: Array<{ id: string; reason: string }>;
}

/**
 * Writes Confirmed entries only. Needs-review entries stay untouched until the
 * user approves them; skipped entries are never written. Never submits.
 */
export async function writeFillPlan(
  plan: ReadonlyArray<{
    status: 'Confirmed' | 'Needs review' | 'Skipped';
    descriptor?: FieldDescriptor;
    value?: string;
    canonical?: string;
  }>,
): Promise<FillPlanOutcome> {
  let filled = 0;
  let skipped = 0;
  let needsReview = 0;
  let failed = 0;
  const failures: Array<{ id: string; reason: string }> = [];

  for (const entry of plan) {
    if (entry.status === 'Skipped') {
      skipped++;
      continue;
    }
    if (entry.status === 'Needs review') {
      needsReview++;
      continue;
    }
    if (entry.status !== 'Confirmed' || !entry.descriptor || !entry.value) continue;

    let result = writeValue(entry.descriptor, entry.value);
    // Dependent dropdowns populate asynchronously after their parent changes.
    // Retry a bounded number of times; never choose an arbitrary option.
    if (!result.ok && entry.descriptor.type === 'select' && result.reason === 'no-matching-option') {
      for (let attempt = 0; attempt < 5 && !result.ok; attempt++) {
        await delay(400);
        result = writeValue(entry.descriptor, entry.value);
      }
    }

    if (result.ok) {
      filled++;
      if (entry.descriptor.type === 'select') await delay(80);
    } else {
      const reason = result.reason || 'write-failed';
      const policySkip = [
        'already-filled', 'no-matching-option', 'no-matching-radio',
        'unsupported-field', 'disabled', 'readonly', 'unsupported-element',
      ].includes(reason);
      if (policySkip) skipped++;
      else failed++;
      failures.push({ id: entry.descriptor.id, reason });
    }
  }

  return { filled, skipped, needsReview, failed, failures };
}
