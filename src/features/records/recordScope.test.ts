import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  RECORD_SCOPES,
  WHOLE_COLLECTION,
  exportFileName,
  parseScope,
  scopeAssets,
  scopeFileTag,
  scopeLabel,
  type ScopeFilter,
} from './recordScope';

const items = [
  { id: 'w1', recordClass: 'work' as const, taxClaimable: true },
  { id: 'w2', recordClass: 'work' as const },
  { id: 's1', recordClass: 'school' as const, taxClaimable: true },
  { id: 's2', recordClass: 'school' as const },
  { id: 's3', recordClass: 'school' as const, taxClaimable: false },
  { id: 'p1', recordClass: 'personal' as const, taxClaimable: true },
  { id: 'c1', recordClass: 'collectible' as const },
  { id: 'u1' },
];

const ids = (filter: ScopeFilter) => scopeAssets(items, filter).map((item) => item.id);

describe('export scope', () => {
  it('offers All, Work / Business and School / Kids', () => {
    assert.deepEqual(
      RECORD_SCOPES.map((scope) => [scope.value, scope.label]),
      [
        ['all', 'All'],
        ['work', 'Work / Business'],
        ['school', 'School / Kids'],
      ]
    );
  });

  it('covers every item, filed or not, under All', () => {
    assert.deepEqual(ids(WHOLE_COLLECTION), ['w1', 'w2', 's1', 's2', 's3', 'p1', 'c1', 'u1']);
    assert.deepEqual(scopeAssets(items), items, 'the whole collection is the default');
  });

  it('covers only the Work / Business items under Work, and only the School / Kids items under School', () => {
    assert.deepEqual(ids({ scope: 'work', claimableOnly: false }), ['w1', 'w2']);
    assert.deepEqual(ids({ scope: 'school', claimableOnly: false }), ['s1', 's2', 's3']);
  });

  it('keeps the items marked claimable when asked, in every scope', () => {
    assert.deepEqual(ids({ scope: 'work', claimableOnly: true }), ['w1']);
    assert.deepEqual(ids({ scope: 'school', claimableOnly: true }), ['s1']);
    assert.deepEqual(ids({ scope: 'all', claimableOnly: true }), ['w1', 's1', 'p1'], 'a claimable personal item counts under All');
  });

  it('gives an empty list, not an error, when nothing is filed there', () => {
    assert.deepEqual(scopeAssets([{ recordClass: 'work' as const }], { scope: 'school', claimableOnly: false }), []);
    assert.deepEqual(scopeAssets([], { scope: 'school', claimableOnly: true }), []);
  });

  it('does not change the list it is given', () => {
    const copy = [...items];
    scopeAssets(items, { scope: 'school', claimableOnly: true });
    assert.deepEqual(items, copy);
  });

  it('reads a route value as a scope and falls back to All', () => {
    assert.equal(parseScope('school'), 'school');
    assert.equal(parseScope('work'), 'work');
    for (const other of ['all', 'personal', '', undefined, null, ['school'], 3]) assert.equal(parseScope(other), 'all', String(other));
  });

  it('labels the choice for the owner', () => {
    assert.equal(scopeLabel(WHOLE_COLLECTION), 'All items');
    assert.equal(scopeLabel({ scope: 'work', claimableOnly: false }), 'Work / Business');
    assert.equal(scopeLabel({ scope: 'school', claimableOnly: false }), 'School / Kids');
    assert.equal(scopeLabel({ scope: 'school', claimableOnly: true }), 'School / Kids · claimable only');
    assert.equal(scopeLabel({ scope: 'all', claimableOnly: true }), 'All items · claimable only');
  });

  it('puts the scope in the file name so a forwarded file says what it holds', () => {
    assert.equal(scopeFileTag(WHOLE_COLLECTION), '');
    assert.equal(scopeFileTag({ scope: 'school', claimableOnly: true }), 'school-claimable');
    assert.equal(scopeFileTag({ scope: 'all', claimableOnly: true }), 'claimable');

    assert.equal(exportFileName('regista-collection', WHOLE_COLLECTION, '2026-12-13'), 'regista-collection-2026-12-13.csv');
    assert.equal(
      exportFileName('regista-collection', { scope: 'school', claimableOnly: false }, '2026-12-13'),
      'regista-collection-school-2026-12-13.csv'
    );
    assert.equal(
      exportFileName('regista-collection', { scope: 'school', claimableOnly: true }, '2026-12-13'),
      'regista-collection-school-claimable-2026-12-13.csv'
    );
    assert.equal(
      exportFileName('regista-accountant-schedule', { scope: 'work', claimableOnly: false }, '2026-12-13'),
      'regista-accountant-schedule-work-2026-12-13.csv'
    );
    assert.equal(exportFileName('regista-report', WHOLE_COLLECTION, '2026-12-13', 'pdf'), 'regista-report-2026-12-13.pdf');
  });
});
