import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { textByRows, type PositionedBlock } from './textByRows';

const line = (text: string, left: number, top: number, width = 120, height = 20) => ({ text, frame: { left, top, width, height } });
const block = (...lines: ReturnType<typeof line>[]): PositionedBlock => ({ lines });

describe('textByRows', () => {
  it('joins a keyword cell and its value cell, however the reader ordered them', () => {
    const text = textByRows([block(line('F2LXK1V9QH', 220, 100)), block(line('SERIAL NO.', 20, 102)), block(line('MODEL', 20, 140), line('A3295', 220, 141))]);
    assert.equal(text, 'SERIAL NO. F2LXK1V9QH\nMODEL A3295');
  });

  it('keeps a plain single column as it is, top to bottom', () => {
    const text = textByRows([block(line('Saucony', 20, 10), line('Progrid Omni 9', 20, 40), line('S101835-1003', 20, 70))]);
    assert.equal(text, 'Saucony\nProgrid Omni 9\nS101835-1003');
  });

  it('does not join stacked lines of tilted text that overlap sideways', () => {
    const text = textByRows([block(line('First tilted line', 20, 10, 200, 30), line('Second tilted line', 40, 14, 200, 30))]);
    assert.equal(text, 'First tilted line\nSecond tilted line');
  });

  it('does not join lines that only touch at an edge', () => {
    const text = textByRows([block(line('Top', 20, 10, 100, 20), line('Bottom', 140, 30, 100, 20))]);
    assert.equal(text, 'Top\nBottom');
  });

  it('is undefined when the reader gave no positions, so its own text is used', () => {
    assert.equal(textByRows([]), undefined);
    assert.equal(textByRows(undefined), undefined);
    assert.equal(textByRows([{ lines: [{ text: 'A' }, { text: 'B' }] }]), undefined);
  });

  it('ignores blank lines and lines with an unusable frame', () => {
    const text = textByRows([
      block(line('Kept', 20, 10), line('   ', 20, 40), { text: 'Bad', frame: { left: 20, top: 70, width: 0, height: 20 } }),
      block(line('Also kept', 20, 100)),
    ]);
    // Three readable lines, two usable: under 80% usable means the positions cannot be trusted.
    assert.equal(text, undefined);
  });

  it('reads three columns left to right', () => {
    const text = textByRows([block(line('C', 300, 10, 60), line('A', 20, 11, 60), line('B', 160, 9, 60))]);
    assert.equal(text, 'A B C');
  });
});
