import { describe, expect, it } from 'vitest';
import {
  DEFAULT_APPLICATION_FILTERS,
  clearedApplicationFilters,
  filterApplications,
  hasActiveApplicationFilters,
} from '@/options/application-filters';
import type { JobApplicationRecord } from '@/core/vault/canonical-schema';

const application = (overrides: Partial<JobApplicationRecord>): JobApplicationRecord => ({
  id: overrides.id || 'id',
  company: 'Example Co',
  role: 'Engineer',
  status: 'applied',
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  ...overrides,
});

const apps: JobApplicationRecord[] = [
  application({ id: '1', company: 'Alpha Ltd', role: 'Developer', status: 'applied', appliedAt: '2026-02-01', updatedAt: '2026-02-02' }),
  application({ id: '2', company: 'Beta Corp', role: 'Accountant', status: 'interview', appliedAt: '2026-03-01', updatedAt: '2026-03-02' }),
  application({ id: '3', company: 'Gamma Inc', role: 'Developer', status: 'rejected', appliedAt: '2026-01-15', updatedAt: '2026-04-02', notes: 'portfolio review' }),
];

describe('Application Tracker filters', () => {
  it('combines search and status', () => {
    const result = filterApplications(apps, { query: 'developer', status: 'applied', sort: 'updated-desc' });
    expect(result.map((a) => a.id)).toEqual(['1']);
  });

  it('searches notes and contact fields', () => {
    expect(filterApplications(apps, { query: 'portfolio', status: 'all', sort: 'updated-desc' }).map((a) => a.id)).toEqual(['3']);
  });

  it('keeps existing sort behavior', () => {
    expect(filterApplications(apps, { ...DEFAULT_APPLICATION_FILTERS, sort: 'company-asc' }).map((a) => a.company)).toEqual([
      'Alpha Ltd', 'Beta Corp', 'Gamma Inc',
    ]);
    expect(filterApplications(apps, { ...DEFAULT_APPLICATION_FILTERS, sort: 'applied-desc' }).map((a) => a.id)).toEqual(['2', '1', '3']);
  });

  it('detects active filters and clears every one of them', () => {
    const active = { query: 'alpha', status: 'interview', sort: 'company-asc' };
    expect(hasActiveApplicationFilters(active)).toBe(true);
    const cleared = clearedApplicationFilters();
    expect(cleared).toEqual(DEFAULT_APPLICATION_FILTERS);
    expect(hasActiveApplicationFilters(cleared)).toBe(false);
    expect(filterApplications(apps, cleared)).toHaveLength(3);
  });

  it('returns an empty list when nothing matches', () => {
    expect(filterApplications(apps, { query: 'nothing here', status: 'all', sort: 'updated-desc' })).toEqual([]);
  });
});
