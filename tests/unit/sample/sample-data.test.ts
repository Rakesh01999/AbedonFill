import { describe, expect, it } from 'vitest';
import {
  SAMPLE_LABEL_PREFIX,
  SAMPLE_MARKER_KEY,
  SAMPLE_MARKER_VALUE,
  SAMPLE_PROFILES,
  isSampleProfileData,
} from '@/core/sample-data';

describe('sample profile data', () => {
  it('is clearly marked and identifiable', () => {
    expect(SAMPLE_PROFILES.length).toBeGreaterThan(0);
    for (const sample of SAMPLE_PROFILES) {
      expect(sample.data.customFields[SAMPLE_MARKER_KEY]).toBe(SAMPLE_MARKER_VALUE);
      expect(sample.data.customFields.sampleId).toBe(sample.id);
      expect(isSampleProfileData(sample.data)).toBe(true);
      // Labels are prefixed at creation time; the prefix itself is stable.
      expect(SAMPLE_LABEL_PREFIX).toBe('[Sample] ');
    }
  });

  it('does not mark ordinary profile data as a sample', () => {
    expect(isSampleProfileData(undefined)).toBe(false);
    expect(isSampleProfileData({ customFields: {} })).toBe(false);
    expect(isSampleProfileData({ customFields: { [SAMPLE_MARKER_KEY]: 'other' } })).toBe(false);
  });

  it('contains no real-looking contact data', () => {
    for (const sample of SAMPLE_PROFILES) {
      expect(sample.data.personal.email || '').toMatch(/@example\.com$/);
      expect(sample.data.personal.phone || '').toMatch(/^01[3-9]0{8}$/);
    }
  });
});
