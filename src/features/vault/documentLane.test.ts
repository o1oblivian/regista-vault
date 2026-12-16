import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { swipeLane } from './documentLane';

const papers = [
  { id: 'r1', kind: 'receipt' },
  { id: 'w1', kind: 'warranty' },
  { id: 'r2', kind: 'receipt' },
  { id: 'r3', kind: 'receipt' },
];

describe('swipe lane', () => {
  it('keeps the vault order and stays with the same kind', () => {
    assert.deepEqual(
      swipeLane(papers, papers[2]).map((document) => document.id),
      ['r1', 'r2', 'r3']
    );
    assert.deepEqual(
      swipeLane(papers, papers[1]).map((document) => document.id),
      ['w1']
    );
  });

  it('is only the open paper when that paper is not in the list', () => {
    assert.deepEqual(
      swipeLane(papers, { id: 'gone', kind: 'receipt' }).map((document) => document.id),
      ['gone']
    );
  });
});