import test from 'node:test';
import assert from 'node:assert/strict';
import {glossaryEntries} from '../site/front-glossary.js';
import {entries} from '../site/glossary.js';

test('the searchable glossary is sorted, uses unique terms and aliases, and includes every inline definition', () => {
  const names = glossaryEntries.map(entry => entry.name);
  assert.deepEqual(names, [...new Set(names)].sort((a, b) => a.localeCompare(b, 'en')));
  const lookup = new Map();
  for (const {name, description, aliases} of glossaryEntries) {
    assert.ok(name && description && aliases.length);
    for (const alias of aliases) {
      const key = alias.toLowerCase();
      assert.ok(alias && alias === alias.trim());
      assert.ok(!lookup.has(key), 'Duplicate definition for ' + alias);
      lookup.set(key, description);
    }
  }
  for (const [aliases, , definition] of entries)
    for (const term of aliases.split('|')) assert.equal(lookup.get(term.toLowerCase()), definition);
});

test('nontechnical readers can look up basic concepts and chart abbreviations', () => {
  const terms = new Set(glossaryEntries.flatMap(entry => entry.aliases.map(alias => alias.toLowerCase())));
  for (const term of ['AI', 'AGI', 'ASI', 'RSI', 'model', 'forecast', 'assumption', 'scenario', 'milestone',
    'measurement', 'reference year', 'task horizon', 'doubling time', 'METR', 'ECI', 'LEAP', 'ARC-AGI-3',
    'MAE', 'confidence interval', 'training compute', 'FLOP', 'benchmark', 'open weights', 'singularity']) {
    assert.ok(terms.has(term.toLowerCase()), 'Missing definition for ' + term);
  }
  assert.ok(!entries.some(([aliases]) => aliases.split('|').includes('AI')), 'Avoid repeated inline AI buttons');
});
