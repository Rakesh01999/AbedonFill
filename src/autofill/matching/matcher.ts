import { aliasDictionary, normalizeLabel, lookupAllMatches } from './alias-dictionary';

export interface MatchCandidate {
  canonical: string;
  alias: string;
  confidence: number;
  source: 'label' | 'name' | 'unknown';
}

export interface MatchResult {
  fieldDescriptor: import('@/autofill/detection/inspector').FieldDescriptor;
  candidates: ReadonlyArray<MatchCandidate>;
  ambiguous: boolean;
}

export function matchField(
  field: import('@/autofill/detection/inspector').FieldDescriptor,
): MatchResult {
  const label = normalizeLabel(field.label);

  const allMatches = lookupAllMatches(label);
  const aliasCandidates = allMatches
    .map((c) => {
      const entry = aliasDictionary.entries.find((e) => normalizeLabel(e.alias) === normalizeLabel(label) && e.canonical === c);
      if (!entry) return null;
      return {
        canonical: c,
        alias: entry.alias,
        confidence: entry.alias === label ? 1.0 : 0.8,
        source: 'label',
      };
    })
    .filter(Boolean) as MatchCandidate[];

  const uniqueCandidates = aliasCandidates.filter(
    (c, idx, arr) => arr.findIndex((x) => x.canonical === c.canonical) === idx,
  );

  const isAmbiguous = uniqueCandidates.length > 1;

  return {
    fieldDescriptor: field,
    candidates: isAmbiguous ? uniqueCandidates : (uniqueCandidates.length > 0 ? uniqueCandidates : []),
    ambiguous: isAmbiguous,
  };
}

export function matchAllFields(
  descriptors: ReadonlyArray<import('@/autofill/detection/inspector').FieldDescriptor>,
): ReadonlyArray<MatchResult> {
  return descriptors.map((d) => matchField(d));
}