/**
 * Pure filtering/sorting for the Application Tracker.
 * Extracted so combined filters, defaults and "clear all" can be unit-tested
 * without a browser, and so the UI never keeps a second copy of the rules.
 */

import type { JobApplicationRecord } from '@/core/vault/canonical-schema';

export interface ApplicationFilterState {
  query: string;
  /** Application status or 'all'. */
  status: string;
  /** Sort key used by the tracker table. */
  sort: string;
}

export const DEFAULT_APPLICATION_FILTERS: ApplicationFilterState = {
  query: '',
  status: 'all',
  sort: 'updated-desc',
};

/** True when any filter or sort differs from its default. */
export function hasActiveApplicationFilters(filters: ApplicationFilterState): boolean {
  return (
    filters.query.trim() !== '' ||
    filters.status !== DEFAULT_APPLICATION_FILTERS.status ||
    filters.sort !== DEFAULT_APPLICATION_FILTERS.sort
  );
}

/** Returns a fresh default state (never mutate the shared default object). */
export function clearedApplicationFilters(): ApplicationFilterState {
  return { ...DEFAULT_APPLICATION_FILTERS };
}

const emptyLast = (a?: string, b?: string, direction: 1 | -1 = 1): number => {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return a.localeCompare(b) * direction;
};

/** Applies search + status together, then sorts. */
export function filterApplications(
  applications: JobApplicationRecord[],
  filters: ApplicationFilterState,
): JobApplicationRecord[] {
  const query = filters.query.trim().toLowerCase();
  const filtered = applications.filter((application) => {
    if (filters.status !== 'all' && application.status !== filters.status) return false;
    if (!query) return true;
    return [
      application.company,
      application.role,
      application.location,
      application.source,
      application.department,
      application.notes,
      application.contact,
      application.contactPerson,
      application.contactEmail,
      application.contactPhone,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(query);
  });

  return [...filtered].sort((a, b) => {
    switch (filters.sort) {
      case 'applied-desc':
        return emptyLast(b.appliedAt, a.appliedAt);
      case 'deadline-asc':
        return emptyLast(a.deadline, b.deadline);
      case 'company-asc':
        return emptyLast(a.company.toLowerCase(), b.company.toLowerCase());
      default:
        return emptyLast(b.updatedAt, a.updatedAt);
    }
  });
}
