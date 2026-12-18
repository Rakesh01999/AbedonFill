/**
 * Stable, non-secret key for remembering a user's field mapping.
 * Prefers the site's name/id (stable across renders), then the label.
 */

import { normalizeLabel } from './alias-dictionary';
import type { FieldDescriptor } from '@/autofill/detection/inspector';

export function fieldSignature(field: FieldDescriptor): string {
  if (field.name) return `n:${normalizeLabel(field.name)}|${field.type}`;
  if (field.domId) return `i:${normalizeLabel(field.domId)}|${field.type}`;
  const label = normalizeLabel(field.label);
  const placeholder = normalizeLabel(field.placeholder || '');
  return `l:${label}|${placeholder}|${field.type}`;
}
