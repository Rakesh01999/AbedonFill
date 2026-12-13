export interface FieldDescriptor {
  id: string;
  label: string;
  name: string | null;
  domId: string | null;
  placeholder: string | null;
  type: string;
  required: boolean;
  disabled: boolean;
  readonly: boolean;
  options: ReadonlyArray<{ value: string; label: string }> | null;
}

function getAttribute(el: Element, attr: string): string | null {
  const value = el.getAttribute(attr);
  return value === null ? null : value.trim();
}

function getBooleanAttribute(el: Element, attr: string): boolean {
  return el.hasAttribute(attr);
}

function extractSelectOptions(el: HTMLSelectElement): ReadonlyArray<{ value: string; label: string }> {
  const result: Array<{ value: string; label: string }> = [];
  for (const opt of el.options) {
    result.push({ value: opt.value, label: opt.label || opt.text || '' });
  }
  return result;
}

function resolveLabel(el: Element): string {
  const id = el.getAttribute('id');
  if (id) {
    const label = document.querySelector(`label[for="${id}"]`);
    if (label) {
      return label.textContent.trim();
    }
  }
  const parentLabel = el.closest('label');
  if (parentLabel) {
    return parentLabel.textContent.trim();
  }
  const aria = getAttribute(el, 'aria-label');
  if (aria) {
    return aria;
  }
  const labelledBy = getAttribute(el, 'aria-labelledby');
  if (labelledBy) {
    const labelledEl = document.getElementById(labelledBy);
    if (labelledEl) {
      return labelledEl.textContent.trim();
    }
  }
  const prev = el.previousSibling;
  if (prev && prev.nodeType === Node.TEXT_NODE) {
    const text = (prev as Text).textContent.trim();
    if (text) {
      return text;
    }
  }
  const legend = el.closest('fieldset')?.querySelector('legend');
  if (legend) {
    return legend.textContent.trim();
  }
  return '';
}

function shouldSkip(el: Element): boolean {
  if (el.tagName === 'INPUT' && el.getAttribute('type')?.toLowerCase() === 'hidden') {
    return true;
  }
  if (getBooleanAttribute(el, 'disabled')) {
    return true;
  }
  if (el.hasAttribute('hidden')) {
    return true;
  }
  return false;
}

function safeBtoa(str: string): string {
  const ascii = str.replace(/[^\x00-\x7F]/g, c => {
    return escape(c).replace(/%/g, '');
  });
  return btoa(ascii).replace(/=/g, '');
}

function generateStableId(first: string, ...rest: (string | null)[]): string {
  const hashSource = [first, ...rest].filter(p => p !== null && p !== '').join('|');
  return hashSource ? safeBtoa(hashSource) : crypto.randomUUID();
}

export function inspectPage(): FieldDescriptor[] {
  const fields: FieldDescriptor[] = [];
  const elements = document.querySelectorAll<
    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
  >('input, textarea, select');

  // Collect radio inputs by name for group processing
  const radioGroups = new Map<string, HTMLInputElement[]>();
  const radioElements: HTMLInputElement[] = [];

  for (const el of Array.from(elements)) {
    if (shouldSkip(el)) {
      continue;
    }

    const tag = el.tagName.toLowerCase();
    let type = el.getAttribute('type')?.toLowerCase() || '';
    if (tag === 'textarea') {
      type = 'textarea';
    } else if (tag === 'select') {
      type = 'select';
    } else if (tag === 'input' && !type) {
      type = 'text';
    }

    const name = getAttribute(el, 'name');
    const domId = getAttribute(el, 'id');
    const placeholder = getAttribute(el, 'placeholder');
    const required = getBooleanAttribute(el, 'required');
    const disabled = getBooleanAttribute(el, 'disabled');
    const readonly = getBooleanAttribute(el, 'readonly');

    if (tag === 'input' && type === 'radio') {
      radioElements.push(el as HTMLInputElement);
      if (name) {
        if (!radioGroups.has(name)) {
          radioGroups.set(name, []);
        }
        radioGroups.get(name)!.push(el as HTMLInputElement);
      }
      continue;
    }

    let options: ReadonlyArray<{ value: string; label: string }> | null = null;

    if (tag === 'select') {
      options = extractSelectOptions(el as HTMLSelectElement);
    }

    const label = resolveLabel(el);
    const stableId = generateStableId(tag, name, domId, placeholder);

    fields.push({
      id: stableId,
      label: label || '',
      name: name || null,
      domId: domId || null,
      placeholder: placeholder || null,
      type: type || 'text',
      required,
      disabled,
      readonly,
      options,
    });
  }

  // Process radio groups: one field per same-name group
  for (const [name, radios] of radioGroups) {
    const options: Array<{ value: string; label: string }> = [];
    for (const el of radios) {
      const labelEl = el.closest('label')?.textContent?.trim() || el.getAttribute('aria-label') || el.textContent?.trim() || '';
      const value = el.getAttribute('value') || '';
      options.push({ value, label: labelEl });
    }

    // Use the first radio's id/placeholder for the group stable ID
    const first = radios[0];
    const domId = getAttribute(first, 'id');
    const placeholder = getAttribute(first, 'placeholder');
    const stableId = generateStableId('input', name, domId, placeholder);

    fields.push({
      id: stableId,
      label: resolveLabel(first),
      name: name || null,
      domId: domId || null,
      placeholder: placeholder || null,
      type: 'radio',
      required: getBooleanAttribute(first, 'required'),
      disabled: false, // individual radios already filtered by :not([disabled])
      readonly: getBooleanAttribute(first, 'readonly'),
      options: options.length > 0 ? options as ReadonlyArray<{ value: string; label: string }> : null,
    });
  }

  // Process individual checkbox inputs (not part of a consolidated group)
  const checkboxes = document.querySelectorAll('input[type="checkbox"]:not([disabled])');
  for (const el of Array.from(checkboxes)) {
    if (shouldSkip(el)) continue;

    const name = getAttribute(el, 'name');
    const domId = getAttribute(el, 'id');
    const placeholder = getAttribute(el, 'placeholder');
    const required = getBooleanAttribute(el, 'required');
    const readonly = getBooleanAttribute(el, 'readonly');

    // capture label from following sibling text or associated label
    let labelText = '';
    const next = el.nextSibling;
    if (next && next.nodeType === Node.TEXT_NODE) {
      labelText = (next as Text).textContent.trim();
    }
    if (!labelText) {
      const labelEl = el.closest('label');
      if (labelEl) {
        labelText = labelEl.textContent.trim();
      }
    }
    const optionValue = el.getAttribute('value') || 'on';

    const stableId = generateStableId('input', name, domId, placeholder);

    fields.push({
      id: stableId,
      label: resolveLabel(el) || labelText,
      name: name || null,
      domId: domId || null,
      placeholder: placeholder || null,
      type: 'checkbox',
      required,
      disabled: false,
      readonly,
      options: optionValue ? [{ value: optionValue, label: labelText }] : null,
    });
  }

  // File inputs
  const fileInputs = document.querySelectorAll('input[type="file"]:not([disabled])');
  for (const el of Array.from(fileInputs)) {
    if (shouldSkip(el)) continue;

    const name = getAttribute(el, 'name');
    const domId = getAttribute(el, 'id');
    const placeholder = getAttribute(el, 'placeholder');
    const required = getBooleanAttribute(el, 'required');
    const readonly = getBooleanAttribute(el, 'readonly');

    const stableId = generateStableId('input', name, domId, placeholder);

    fields.push({
      id: stableId,
      label: resolveLabel(el),
      name: name || null,
      domId: domId || null,
      placeholder: placeholder || null,
      type: 'file',
      required,
      disabled: false,
      readonly,
      options: null,
    });
  }

  return fields;
}