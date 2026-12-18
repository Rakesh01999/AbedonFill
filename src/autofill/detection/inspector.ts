/**
 * Generic form-field detection for AbedonFill.
 *
 * Finds ordinary inputs, textareas, selects, radios, checkboxes, file inputs
 * and contenteditable fields across the document and open shadow roots.
 * Detection deliberately does NOT rely on a website allowlist: labels,
 * accessible names, placeholders, name/id/autocomplete attributes and input
 * types are all collected so the matcher can make a context-aware decision.
 *
 * The same module also owns element re-location: `inspectPage()` remembers the
 * elements it saw, and the writer asks for them again so a field without an
 * id/name (common in React apps) can still be filled reliably.
 */

export interface FieldDescriptor {
  id: string;
  /** Position in the collected element list, used to re-locate the element. */
  order?: number;
  /** Frame the field was found in (0 = top frame). */
  frameId?: number;
  label: string;
  name: string | null;
  domId: string | null;
  placeholder: string | null;
  type: string;
  tag?: string;
  autocomplete?: string | null;
  maxLength?: number | null;
  /** Ordinal of the repeated record this field belongs to (education/experience). */
  recordIndex?: number;
  recordKind?: 'education' | 'experience';
  required: boolean;
  disabled: boolean;
  readonly: boolean;
  options: ReadonlyArray<{ value: string; label: string }> | null;
}

export type FillableElement =
  | HTMLInputElement
  | HTMLTextAreaElement
  | HTMLSelectElement
  | HTMLElement;

/* Remembered between INSPECT_PAGE and EXECUTE_FILL in the same content script. */
let lastCollected: FillableElement[] = [];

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
    result.push({ value: opt.value, label: (opt.label || opt.text || '').trim() });
  }
  return result;
}

function textOf(node: Element | null | undefined): string {
  return (node?.textContent || '').replace(/\s+/g, ' ').trim();
}

/**
 * Text of a label that wraps a control, excluding the control itself (a
 * <select>'s option text would otherwise become part of its own label).
 */
function labelTextWithoutControl(label: Element, control: Element): string {
  let text = '';
  const walk = (node: Node) => {
    if (node === control) return;
    if (node.nodeType === Node.TEXT_NODE) {
      text += ` ${node.textContent || ''}`;
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const element = node as Element;
    if (/^(input|select|textarea|button)$/i.test(element.tagName)) return;
    element.childNodes.forEach(walk);
  };
  walk(label);
  return text.replace(/\s+/g, ' ').trim();
}

/** Resolve the best accessible/visible label for an element. */
function resolveLabel(el: Element): string {
  const id = el.getAttribute('id');
  if (id) {
    const label = Array.from(el.ownerDocument.querySelectorAll('label[for]')).find(
      (candidate) => (candidate as HTMLLabelElement).htmlFor === id,
    );
    if (label) return textOf(label);
  }

  const parentLabel = el.closest('label');
  if (parentLabel) {
    // Don't let the control's own option text dominate the label.
    const text = labelTextWithoutControl(parentLabel, el);
    if (text) return text;
  }

  const labelledBy = getAttribute(el, 'aria-labelledby');
  if (labelledBy) {
    const text = labelledBy
      .split(/\s+/)
      .map((ref) => textOf(el.ownerDocument.getElementById(ref)))
      .filter(Boolean)
      .join(' ');
    if (text) return text;
  }

  const aria = getAttribute(el, 'aria-label');
  if (aria) return aria;

  const legend = el.closest('fieldset')?.querySelector('legend');
  if (legend) return textOf(legend);

  // A <label> element immediately before a control without a `for` attribute
  // is a common pattern. Only trust it when it contains no other control.
  const prevElement = el.previousElementSibling;
  if (prevElement && prevElement.tagName === 'LABEL' && !prevElement.querySelector('input, select, textarea')) {
    const text = textOf(prevElement);
    if (text) return text;
  }

  // A direct text node immediately before the control (e.g. "Email <input>").
  const prev = el.previousSibling;
  if (prev && prev.nodeType === Node.TEXT_NODE) {
    const text = (prev as Text).textContent?.trim();
    if (text) return text;
  }

  return '';
}

function isVisible(el: Element): boolean {
  if (el.hasAttribute('hidden') || el.closest('[hidden]')) return false;
  if (el.closest('[aria-hidden="true"]')) return false;
  const view = el.ownerDocument.defaultView;
  let node: Element | null = el;
  while (node) {
    if (node.hasAttribute('hidden')) return false;
    if (view) {
      const style = view.getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') {
        return false;
      }
    }
    const root = node.getRootNode();
    node = node.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  }
  return true;
}

function shouldSkip(el: Element): boolean {
  if (!isVisible(el)) return true;
  if (getBooleanAttribute(el, 'disabled')) return true;
  if (el.tagName === 'INPUT') {
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    if (type === 'hidden' || type === 'submit' || type === 'button' || type === 'reset' || type === 'image') {
      return true;
    }
  }
  return false;
}

/** Collect fillable elements in document order, descending into open shadow roots. */
export function collectFieldElements(root: ParentNode = document): FillableElement[] {
  const out: FillableElement[] = [];
  const seen = new Set<Element>();
  const visit = (scope: ParentNode) => {
    const selector = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
    for (const el of Array.from(scope.querySelectorAll(selector))) {
      if (!seen.has(el)) {
        seen.add(el);
        out.push(el as FillableElement);
      }
    }
    for (const el of Array.from(scope.querySelectorAll('*'))) {
      const shadow = (el as HTMLElement).shadowRoot;
      if (shadow) visit(shadow);
    }
  };
  visit(root);
  return out;
}

function simpleHash(value: string): string {
  let hash = 5381;
  for (let i = 0; i < value.length; i++) {
    hash = ((hash << 5) + hash) ^ value.charCodeAt(i);
  }
  return (hash >>> 0).toString(36);
}

function generateStableId(parts: Array<string | null | undefined>, order: number): string {
  const source = parts.filter((part) => part !== null && part !== undefined && part !== '').join('|');
  return `f_${simpleHash(source)}_${order}`;
}

function inputType(el: FillableElement): string {
  const tag = el.tagName.toLowerCase();
  if (tag === 'textarea') return 'textarea';
  if (tag === 'select') return 'select';
  if (tag === 'input') {
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    return type || 'text';
  }
  return 'contenteditable';
}

function normalizeText(value: string): string {
  return (value || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Detects whether a field is part of a repeated education/experience record
 * and which ordinal it belongs to. Uses explicit name indexes
 * (`education[1][...]`) first, then the position of the record container.
 */
function detectRecordContext(el: Element): { recordIndex?: number; recordKind?: 'education' | 'experience' } {
  const identity = `${el.getAttribute('name') || ''} ${el.getAttribute('id') || ''}`;
  const container = el.closest(
    'tr, fieldset, section, [class*="education"], [class*="experience"], [class*="entry"], [class*="record"], [class*="qualification"]',
  );
  const hint = container
    ? [
        container.className || '',
        container.id || '',
        container.querySelector('legend, caption, .section-title, h2, h3, th')?.textContent || '',
      ].join(' ')
    : '';
  const haystack = normalizeText(`${identity} ${hint}`);
  const recordKind: 'education' | 'experience' | undefined =
    /education|academic|qualification|ssc|hsc|graduation|masters|university|board/.test(haystack)
      ? 'education'
      : /experience|employment|work history|company|employer|job/.test(haystack)
        ? 'experience'
        : undefined;
  if (!recordKind) return {};

  let recordIndex: number | undefined;
  const bracket = identity.match(/\[(\d+)\]/);
  if (bracket) {
    recordIndex = Number(bracket[1]);
  } else if (container?.parentElement) {
    const siblings = Array.from(container.parentElement.children).filter(
      (sibling) => sibling.tagName === container.tagName && sibling.className === container.className,
    );
    const position = siblings.indexOf(container);
    if (position >= 0) recordIndex = position;
  }
  return { recordIndex: recordIndex ?? 0, recordKind };
}

function descriptorFor(el: FillableElement, order: number): FieldDescriptor {
  const type = inputType(el);
  const name = getAttribute(el, 'name');
  const domId = getAttribute(el, 'id');
  const placeholder = getAttribute(el, 'placeholder');
  const autocomplete = getAttribute(el, 'autocomplete');
  const label = resolveLabel(el);
  const maxLength = 'maxLength' in el && typeof (el as HTMLInputElement).maxLength === 'number'
    ? (el as HTMLInputElement).maxLength
    : null;
  const options = el instanceof HTMLSelectElement ? extractSelectOptions(el) : null;
  const record = detectRecordContext(el);
  return {
    id: generateStableId([type, name, domId, placeholder, label, autocomplete], order),
    order,
    label,
    name: name || null,
    domId: domId || null,
    placeholder: placeholder || null,
    type,
    tag: el.tagName.toLowerCase(),
    autocomplete,
    maxLength: maxLength && maxLength > 0 ? maxLength : null,
    recordIndex: record.recordIndex,
    recordKind: record.recordKind,
    required: getBooleanAttribute(el, 'required') || getAttribute(el, 'aria-required') === 'true',
    disabled: getBooleanAttribute(el, 'disabled') || getAttribute(el, 'aria-disabled') === 'true',
    readonly: getBooleanAttribute(el, 'readonly') || getAttribute(el, 'aria-readonly') === 'true',
    options,
  };
}

/** Text just before a radio group, commonly a <p>/<div> group heading. */
function nearbyGroupLabel(first: HTMLInputElement): string {
  const container = first.closest('fieldset, [role="radiogroup"], div, p, section');
  if (!container) return '';
  const legend = container.querySelector('legend');
  if (legend) return textOf(legend);
  const aria = container.getAttribute('aria-label') || container.getAttribute('aria-labelledby');
  if (aria) {
    if (container.hasAttribute('aria-label')) return aria;
    return aria.split(/\s+/).map((id) => textOf(first.ownerDocument.getElementById(id))).filter(Boolean).join(' ');
  }
  let node: Node | null = container.firstChild;
  while (node) {
    if (node === first || (node as Element).contains?.(first)) break;
    const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
    if (text && text.length <= 80) return text;
    node = node.nextSibling;
  }
  return '';
}

export function inspectPage(): FieldDescriptor[] {
  const elements = collectFieldElements(document);
  lastCollected = elements;
  const fields: FieldDescriptor[] = [];
  const radioGroups = new Map<string, { radios: HTMLInputElement[]; order: number }>();

  elements.forEach((el, order) => {
    if (shouldSkip(el)) return;
    const tag = el.tagName.toLowerCase();
    const type = inputType(el);

    if (tag === 'input' && type === 'radio') {
      const key = getAttribute(el, 'name') || `__anonymous_${order}`;
      const group = radioGroups.get(key);
      if (group) group.radios.push(el as HTMLInputElement);
      else radioGroups.set(key, { radios: [el as HTMLInputElement], order });
      return;
    }

    fields.push(descriptorFor(el, order));
  });

  for (const [name, group] of radioGroups) {
    const first = group.radios[0];
    const record = detectRecordContext(first);
    const options = group.radios.map((radio) => ({
      value: radio.getAttribute('value') || '',
      label: textOf(radio.closest('label')) || radio.getAttribute('aria-label') || '',
    })).filter((option) => option.value || option.label);
    fields.push({
      id: generateStableId(['radio', name, getAttribute(first, 'id'), nearbyGroupLabel(first)], group.order),
      order: group.order,
      label: nearbyGroupLabel(first) || resolveLabel(first),
      name: getAttribute(first, 'name') || null,
      domId: getAttribute(first, 'id') || null,
      placeholder: getAttribute(first, 'placeholder'),
      type: 'radio',
      tag: 'input',
      autocomplete: getAttribute(first, 'autocomplete'),
      maxLength: null,
      recordIndex: record.recordIndex,
      recordKind: record.recordKind,
      required: getBooleanAttribute(first, 'required'),
      disabled: false,
      readonly: getBooleanAttribute(first, 'readonly'),
      options,
    });
  }

  return fields;
}

/* ==========================================================================
 * Element re-location for the writer (same collected ordering as inspect)
 * ========================================================================== */

function matchesDescriptor(el: FillableElement, descriptor: FieldDescriptor): boolean {
  if (descriptor.tag && el.tagName.toLowerCase() !== descriptor.tag) return false;
  if (descriptor.type && inputType(el) !== descriptor.type) {
    // A radio group descriptor points at its first radio.
    if (!(descriptor.type === 'radio' && el instanceof HTMLInputElement && el.type === 'radio')) return false;
  }
  return true;
}

function normalized(value: string | null | undefined): string {
  return (value || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Finds the element a descriptor refers to.
 * Tries the remembered element first (works for fields with no id/name and
 * inside shadow roots), then a fresh scan by id/name/label/placeholder.
 */
export function findFieldElement(descriptor: FieldDescriptor): FillableElement | null {
  if (typeof descriptor.order === 'number') {
    const remembered = lastCollected[descriptor.order];
    if (remembered && remembered.isConnected && matchesDescriptor(remembered, descriptor)) {
      return remembered;
    }
  }

  const fresh = collectFieldElements(document);
  lastCollected = fresh;

  if (descriptor.domId) {
    const byId = fresh.find((el) => el.getAttribute('id') === descriptor.domId);
    if (byId && matchesDescriptor(byId, descriptor)) return byId;
  }
  if (descriptor.name) {
    const byName = fresh.find(
      (el) => el.getAttribute('name') === descriptor.name && matchesDescriptor(el, descriptor),
    );
    if (byName) return byName;
  }
  const wantedLabel = normalized(descriptor.label);
  if (wantedLabel) {
    const byLabel = fresh.find(
      (el) => matchesDescriptor(el, descriptor) && normalized(resolveLabel(el)) === wantedLabel,
    );
    if (byLabel) return byLabel;
  }
  if (descriptor.placeholder) {
    const wanted = normalized(descriptor.placeholder);
    const byPlaceholder = fresh.find(
      (el) => matchesDescriptor(el, descriptor) && normalized(el.getAttribute('placeholder')) === wanted,
    );
    if (byPlaceholder) return byPlaceholder;
  }
  return null;
}

/** Radio buttons belonging to the same group as a located radio. */
export function radioGroupElements(first: HTMLInputElement): HTMLInputElement[] {
  const name = first.getAttribute('name');
  if (name) {
    return Array.from(document.querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${CSS.escape(name)}"]`));
  }
  const container = first.closest('fieldset, form, [role="radiogroup"], div, p');
  return Array.from(container?.querySelectorAll<HTMLInputElement>('input[type="radio"]') || [first]).filter(
    (radio) => (radio.getAttribute('name') || '') === '',
  );
}

/* ==========================================================================
 * Optional dynamic-section helpers (kept for future UI wiring)
 * ========================================================================== */

function waitForDom(stableMs = 300): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, stableMs));
}

async function triggerChangeAndWait(el: HTMLElement, stableMs = 300): Promise<void> {
  el.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
  await waitForDom(stableMs);
}

/**
 * Mentions dependent selects and marks them for the UI. It intentionally does
 * not mutate the page during inspection; the UI decides when to trigger a
 * parent change.
 */
export async function handleDynamicDropdowns(
  fields: FieldDescriptor[],
  maxIterations = 3,
): Promise<FieldDescriptor[]> {
  let currentFields = fields;
  let iteration = 0;
  while (iteration < maxIterations) {
    iteration++;
    const selects = currentFields.filter((f) => f.type === 'select');
    if (selects.length === 0) break;
    const parents = new Set<FieldDescriptor>();
    for (const field of selects) {
      const label = normalized(field.label);
      for (const other of selects) {
        if (other === field) continue;
        const otherLabel = normalized(other.label);
        if (
          (label.includes('division') && otherLabel.includes('district')) ||
          (label.includes('district') && otherLabel.includes('upazila')) ||
          (label.includes('country') && otherLabel.includes('province')) ||
          (label.includes('state') && otherLabel.includes('city'))
        ) {
          parents.add(other);
        }
      }
    }
    if (parents.size === 0) break;
    for (const parent of parents) {
      const el = parent.domId ? document.getElementById(parent.domId) : null;
      if (el) await triggerChangeAndWait(el);
    }
    const refreshed = inspectPage();
    const changed = currentFields.some((field) => {
      if (field.type !== 'select') return false;
      const next = refreshed.find((f) => f.id === field.id);
      return next && next.options?.length !== field.options?.length;
    });
    if (!changed) break;
    currentFields = refreshed;
  }
  return currentFields;
}

/** Group fields by repeated education/experience section markers. */
export function handleRepeatedSections(fields: FieldDescriptor[]): Map<string, FieldDescriptor[]> {
  const sections = new Map<string, FieldDescriptor[]>();
  for (const field of fields) {
    const haystack = `${field.name || ''} ${field.label || ''}`.toLowerCase();
    const key = /education|ssc|hsc|graduation|masters/.test(haystack)
      ? 'education'
      : /experience|employer|company|job title/.test(haystack)
        ? 'experience'
        : '';
    if (!key) continue;
    const list = sections.get(key) || [];
    list.push(field);
    sections.set(key, list);
  }
  return sections;
}

export interface RepeatedCounts {
  education: number;
  experience: number;
}

function countRecordBlocks(): RepeatedCounts {
  const elements = collectFieldElements(document);
  const education = new Set<number>();
  const experience = new Set<number>();
  for (const el of elements) {
    if (shouldSkip(el)) continue;
    const context = detectRecordContext(el);
    if (!context.recordKind || typeof context.recordIndex !== 'number') continue;
    (context.recordKind === 'education' ? education : experience).add(context.recordIndex);
  }
  return { education: education.size, experience: experience.size };
}

function findAddButton(kind: 'education' | 'experience'): HTMLElement | null {
  const words = kind === 'experience' ? /experience|employment|job/i : /education|academic|qualification/i;
  const controls = Array.from(document.querySelectorAll<HTMLElement>('button, input[type="button"], a'));
  for (const control of controls) {
    const text = `${control.textContent || ''} ${(control as HTMLInputElement).value || ''}`;
    if (!/\badd\b/i.test(text)) continue;
    if (!isVisible(control)) continue;
    if ((control as HTMLButtonElement).disabled) continue;
    const container = control.closest('fieldset, section, .row, .card, form, div');
    const contextText = (container?.textContent || '').slice(0, 600);
    if (words.test(contextText)) return control;
  }
  return null;
}

/**
 * Clicks the page's own “Add more” control until the requested number of
 * repeated education/experience blocks exists. Bounded and non-destructive:
 * it never removes rows and never clicks a control that does not add a block.
 */
export async function expandRepeatedSections(targets: {
  education?: number;
  experience?: number;
}): Promise<RepeatedCounts> {
  for (const kind of ['experience', 'education'] as const) {
    const target = Math.min(targets[kind] ?? 0, 5);
    let current = countRecordBlocks()[kind];
    for (let attempt = 0; attempt < 5 && current < target; attempt++) {
      const button = findAddButton(kind);
      if (!button) break;
      button.click();
      await new Promise((resolve) => setTimeout(resolve, 350));
      const next = countRecordBlocks()[kind];
      if (next <= current) break;
      current = next;
    }
  }
  return countRecordBlocks();
}
