import { aliasDictionary, normalizeLabel } from './src/autofill/matching/alias-dictionary.js';

const normalizedAliases = new Set();
let collisionCount = 0;
let collisionDetails = [];

for (const entry of aliasDictionary.entries) {
  const normalized = normalizeLabel(entry.alias);
  if (normalizedAliases.has(normalized)) {
    collisionCount++;
    collisionDetails.push({ alias: entry.alias, canonical: entry.canonical, normalized });
  }
  normalizedAliases.add(normalized);
}

console.log('Total entries:', aliasDictionary.entries.length);
console.log('Total collisions:', collisionCount);
if (collisionCount > 0) {
  console.log('Collision details:');
  for (const c of collisionDetails.slice(0, 20)) {
    console.log('  -', c.alias, '->', c.normalized, '(canonical:', c.canonical + ')');
  }
}