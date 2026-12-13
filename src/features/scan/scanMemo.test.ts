import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createScanMemo } from './scanMemo';
import { LOCAL_SCAN_DEPS } from './scanResolution';
import { type ResolvedScan } from './scanTypes';

const found: ResolvedScan = { name: 'Kettle', specs: [], lookup: { code: '036000291452', status: 'found' } };

function counting(result: (raw: string) => ResolvedScan | Promise<ResolvedScan>) {
  const asked: string[] = [];
  return {
    asked,
    resolver: async (raw: string) => {
      asked.push(raw);
      return result(raw);
    },
  };
}

describe('createScanMemo', () => {
  it('asks the catalogs once for the same scan, however many times it is resolved', async () => {
    const { asked, resolver } = counting(() => found);
    const memo = createScanMemo({ resolver });
    const [first, second] = await Promise.all([memo.resolve('036000291452', LOCAL_SCAN_DEPS), memo.resolve('036000291452', LOCAL_SCAN_DEPS)]);
    const third = await memo.resolve(' 036000291452 ', LOCAL_SCAN_DEPS);
    assert.deepEqual(asked, ['036000291452']);
    assert.equal(first, second);
    assert.equal(third, first);
  });

  it('treats the same code with a different label as a different scan', async () => {
    const { asked, resolver } = counting(() => found);
    const memo = createScanMemo({ resolver });
    await memo.resolve('036000291452', LOCAL_SCAN_DEPS, 'Model: KT100');
    await memo.resolve('036000291452', LOCAL_SCAN_DEPS, 'Model: KT200');
    await memo.resolve('036000291452', LOCAL_SCAN_DEPS, 'Model: KT100');
    assert.equal(asked.length, 2);
  });

  it('keeps an answer that said the code is not listed', async () => {
    const { asked, resolver } = counting(() => ({ specs: [], lookup: { code: '036000291452', status: 'not-found' } }));
    const memo = createScanMemo({ resolver });
    await memo.resolve('036000291452', LOCAL_SCAN_DEPS);
    await memo.resolve('036000291452', LOCAL_SCAN_DEPS);
    assert.equal(asked.length, 1);
  });

  it('does not keep an answer from a busy or unreachable catalog, so the form can try again', async () => {
    for (const status of ['busy', 'unreachable'] as const) {
      const { asked, resolver } = counting(() => ({ specs: [], lookup: { code: '036000291452', status } }));
      const memo = createScanMemo({ resolver });
      await memo.resolve('036000291452', LOCAL_SCAN_DEPS);
      await memo.resolve('036000291452', LOCAL_SCAN_DEPS);
      assert.equal(asked.length, 2, status);
    }
  });

  it('does not keep a lookup that threw', async () => {
    let calls = 0;
    const memo = createScanMemo({
      resolver: async () => {
        calls += 1;
        if (calls === 1) throw new Error('offline');
        return found;
      },
    });
    await assert.rejects(memo.resolve('036000291452', LOCAL_SCAN_DEPS));
    assert.equal(await memo.resolve('036000291452', LOCAL_SCAN_DEPS), found);
    assert.equal(calls, 2);
  });

  it('forgets an answer after the keep time', async () => {
    let clock = 0;
    const { asked, resolver } = counting(() => found);
    const memo = createScanMemo({ resolver, keepMs: 1000, now: () => clock });
    await memo.resolve('036000291452', LOCAL_SCAN_DEPS);
    clock = 999;
    await memo.resolve('036000291452', LOCAL_SCAN_DEPS);
    assert.equal(asked.length, 1);
    clock = 1000;
    await memo.resolve('036000291452', LOCAL_SCAN_DEPS);
    assert.equal(asked.length, 2);
  });

  it('keeps only the most recent few', async () => {
    const { asked, resolver } = counting(() => found);
    const memo = createScanMemo({ resolver, keepMax: 2 });
    await memo.resolve('1111111', LOCAL_SCAN_DEPS);
    await memo.resolve('2222222', LOCAL_SCAN_DEPS);
    await memo.resolve('3333333', LOCAL_SCAN_DEPS);
    await memo.resolve('1111111', LOCAL_SCAN_DEPS);
    assert.deepEqual(asked, ['1111111', '2222222', '3333333', '1111111']);
  });

  it('forgets everything on clear', async () => {
    const { asked, resolver } = counting(() => found);
    const memo = createScanMemo({ resolver });
    await memo.resolve('036000291452', LOCAL_SCAN_DEPS);
    memo.clear();
    await memo.resolve('036000291452', LOCAL_SCAN_DEPS);
    assert.equal(asked.length, 2);
  });
});
