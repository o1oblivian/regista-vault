import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeAsset } from '@/test/factories';

import {
  NOT_A_PRODUCT_TITLE,
  routeScan,
  type OwnedMatch,
  type ScanRouteEnv,
  type ScanRouteInput,
} from './routeScanCore';
import type { LinkToConfirm } from './scanLinks';
import { LOCAL_SCAN_DEPS } from './scanResolution';
import { type ResolvedScan, type ScanDeps } from './scanTypes';

const HASH = 'b'.repeat(64);

interface Calls {
  opened: string[];
  verified: { id: string; hash: string }[];
  newItems: Record<string, string>[];
  online: Record<string, string>[];
  links: LinkToConfirm[];
  owned: OwnedMatch[];
  notices: { title: string; message: string }[];
  resolved: { raw: string; deps: ScanDeps; label?: string }[];
}

interface Options {
  allowLinks?: boolean;
  owned?: 'open' | 'add' | 'cancel';
  result?: ResolvedScan;
  fail?: boolean;
  ocr?: boolean;
}

function setup(options: Options = {}): { env: ScanRouteEnv; calls: Calls } {
  const calls: Calls = { opened: [], verified: [], newItems: [], online: [], links: [], owned: [], notices: [], resolved: [] };
  const env: ScanRouteEnv = {
    nav: {
      openAsset: (id) => calls.opened.push(id),
      openVerify: (link) => calls.verified.push(link),
      openNewItem: (params) => calls.newItems.push(params),
      openFindOnline: (params) => calls.online.push(params),
    },
    prompts: {
      confirmLink: async (link) => {
        calls.links.push(link);
        return options.allowLinks ?? true;
      },
      chooseOwned: async (owned) => {
        calls.owned.push(owned);
        return options.owned ?? 'cancel';
      },
      notify: (title, message) => calls.notices.push({ title, message }),
    },
    ocrAvailable: () => options.ocr ?? true,
    resolve: async (raw, deps, label) => {
      calls.resolved.push({ raw, deps, label });
      if (options.fail) throw new Error('offline');
      return options.result ?? { specs: [] };
    },
  };
  return { env, calls };
}

const run = (input: Partial<ScanRouteInput> & { code: string }, env: ScanRouteEnv) => routeScan({ assets: [], ...input }, env);

describe('routeScan: nothing to do', () => {
  it('ignores an empty scan', async () => {
    const { env, calls } = setup();
    assert.equal(await run({ code: '  ' }, env), 'ignored');
    assert.deepEqual(calls.resolved, []);
  });

  it('ignores a scan whose screen has moved on', async () => {
    const { env, calls } = setup();
    assert.equal(await run({ code: '036000291452', stillCurrent: () => false }, env), 'ignored');
    assert.deepEqual(calls.resolved, []);
  });

  it('ignores the answer to a lookup that finished after the person had moved on', async () => {
    const { env, calls } = setup({ result: { name: 'Kettle', specs: [] } });
    let current = true;
    const outcome = await run({ code: '036000291452', stillCurrent: () => current }, {
      ...env,
      resolve: async (...args) => {
        current = false;
        return env.resolve!(...args);
      },
    });
    assert.equal(outcome, 'ignored');
    assert.deepEqual(calls.newItems, []);
    assert.deepEqual(calls.online, []);
  });
});

describe('routeScan: a Regista dossier QR', () => {
  it('opens the verify screen and looks nothing up', async () => {
    const { env, calls } = setup();
    assert.equal(await run({ code: `regista://verify?d=doc-7&h=${HASH}`, symbol: 'qr' }, env), 'verify');
    assert.deepEqual(calls.verified, [{ id: 'doc-7', hash: HASH }]);
    assert.deepEqual(calls.resolved, []);
    assert.deepEqual(calls.links, []);
    assert.deepEqual(calls.newItems, []);
  });

  it('opens the verify screen even when its parts are missing, so the screen can say so', async () => {
    const { env, calls } = setup();
    assert.equal(await run({ code: 'regista://verify', symbol: 'qr' }, env), 'verify');
    assert.deepEqual(calls.verified, [{ id: '', hash: '' }]);
  });
});

describe('routeScan: codes that are not a product', () => {
  const SET_ASIDE = [
    'WIFI:S:home;T:WPA;P:hunter2;;',
    'otpauth://totp/Acme:me@example.com?secret=JBSWY3DPEHPK3PXP',
    'BEGIN:VCARD\nFN:Ada\nEND:VCARD',
    'mailto:support@example.com',
    'geo:37.78,-122.41',
    '{"model":"DB351',
  ];

  it('sets each one aside with a sentence, and neither fetches, saves nor navigates', async () => {
    for (const code of SET_ASIDE) {
      const { env, calls } = setup();
      assert.equal(await run({ code, symbol: 'qr' }, env), 'rejected', code);
      assert.equal(calls.notices.length, 1, code);
      assert.equal(calls.notices[0]?.title, NOT_A_PRODUCT_TITLE);
      assert.deepEqual(calls.resolved, [], code);
      assert.deepEqual(calls.links, [], code);
      assert.deepEqual(calls.newItems, [], code);
      assert.deepEqual(calls.online, [], code);
    }
  });

  it('uses the label read in the same frame when it names the item, and never the code', async () => {
    const { env, calls } = setup({ result: { modelNumber: 'AX6000', serialNumber: 'R13X3099F3A4', specs: [] } });
    const label = 'Model: AX6000\nS/N: R13X3099F3A4';
    const outcome = await run({ code: 'WIFI:S:home;T:WPA;P:hunter2;;', symbol: 'qr', label }, env);
    assert.notEqual(outcome, 'rejected');
    assert.deepEqual(calls.notices, []);
    assert.equal(calls.resolved[0]?.raw, '');
    assert.equal(calls.resolved[0]?.label, label);
    const params = calls.online[0] ?? calls.newItems[0];
    assert.ok(params);
    assert.equal(params.modelNumber, 'AX6000');
    assert.equal(params.scanSource, undefined);
    assert.ok(!JSON.stringify(params).includes('hunter2'));
  });

  it('still sets the code aside when the label names nothing', async () => {
    const { env, calls } = setup();
    assert.equal(await run({ code: 'WIFI:S:home;T:WPA;P:hunter2;;', symbol: 'qr', label: 'MADE IN CHINA' }, env), 'rejected');
    assert.equal(calls.notices.length, 1);
  });
});

describe('routeScan: what the person already owns', () => {
  const kettle = makeAsset({ id: 'kettle', name: 'Kettle', modelNumber: 'KT100', serialNumber: 'SER-0001', specs: { Barcode: '036000291452' } });
  const second = makeAsset({ id: 'kettle-2', name: 'Kettle 2', modelNumber: 'KT100', serialNumber: 'SER-0002', specs: { Barcode: '0036000291452' } });

  it('opens the item whose serial was scanned, without asking', async () => {
    const { env, calls } = setup();
    assert.equal(await run({ code: 'SER-0001', symbol: 'identifier', assets: [kettle, second] }, env), 'opened-asset');
    assert.deepEqual(calls.opened, ['kettle']);
    assert.deepEqual(calls.owned, []);
    assert.deepEqual(calls.resolved, []);
  });

  it('asks before treating a barcode already on file as a new item, and says how many others match', async () => {
    const { env, calls } = setup({ owned: 'open' });
    assert.equal(await run({ code: '036000291452', symbol: 'linear', assets: [kettle, second] }, env), 'opened-asset');
    assert.equal(calls.owned.length, 1);
    assert.equal(calls.owned[0]?.others, 1);
    assert.deepEqual(calls.opened, [calls.owned[0]?.asset.id]);
  });

  it('leaves the scan alone when the person cancels', async () => {
    const { env, calls } = setup({ owned: 'cancel' });
    assert.equal(await run({ code: '036000291452', symbol: 'linear', assets: [kettle] }, env), 'declined');
    assert.deepEqual(calls.resolved, []);
    assert.deepEqual(calls.newItems, []);
    assert.deepEqual(calls.opened, []);
  });

  it('adds another when the person says so', async () => {
    const { env, calls } = setup({
      owned: 'add',
      result: { name: 'Kettle', modelNumber: 'KT100', photo: 'https://img.example/k.jpg', lookup: { code: '036000291452', status: 'found' }, specs: [] },
    });
    assert.equal(await run({ code: '036000291452', symbol: 'linear', assets: [kettle] }, env), 'new-item');
    assert.equal(calls.newItems[0]?.name, 'Kettle');
    assert.equal(calls.newItems[0]?.scanSource, '036000291452');
  });
});

describe('routeScan: links', () => {
  const PAGE = 'https://shop.example.com/products/kettle';

  it('asks once before fetching or opening an address, and fetches nothing when the person says no', async () => {
    const { env, calls } = setup({ allowLinks: false });
    const deps: ScanDeps = { ...LOCAL_SCAN_DEPS, fetchPage: async () => '<html>real page</html>' };
    assert.equal(await run({ code: PAGE, symbol: 'qr', deps }, env), 'new-item');
    assert.equal(calls.links.length, 1);
    assert.equal(calls.links[0]?.host, 'shop.example.com');
    assert.equal(calls.links[0]?.secure, true);
    // The lookup still runs, but the page it would have fetched is never asked for.
    assert.equal(await calls.resolved[0]?.deps.fetchPage?.(PAGE), null);
    assert.deepEqual(calls.online, []);
    assert.equal(calls.newItems[0]?.scanSource, PAGE);
  });

  it('fetches and opens the address when the person allows it', async () => {
    const { env, calls } = setup({ allowLinks: true });
    const deps: ScanDeps = { ...LOCAL_SCAN_DEPS, fetchPage: async () => '<html>real page</html>' };
    assert.equal(await run({ code: PAGE, symbol: 'qr', deps }, env), 'find-online');
    assert.equal(calls.links.length, 1);
    assert.equal(await calls.resolved[0]?.deps.fetchPage?.(PAGE), '<html>real page</html>');
    assert.equal(calls.online[0]?.q, PAGE);
  });

  it('warns about a plain http address', async () => {
    const { env, calls } = setup();
    await run({ code: 'http://shop.example.com/p/1', symbol: 'qr' }, env);
    assert.equal(calls.links[0]?.secure, false);
  });

  it('does not ask about a maker registration host it already knows', async () => {
    const { env, calls } = setup();
    await run({ code: 'https://www.registryourninja.com/?m=DB351SDANZ&s=R13X3099F3A4', symbol: 'qr' }, env);
    assert.deepEqual(calls.links, []);
  });

  it('asks about the address on the same pack beside a barcode, before opening it', async () => {
    const missed: ResolvedScan = { specs: [], lookup: { code: '4006381333931', status: 'not-found' } };

    const declined = setup({ allowLinks: false, result: missed });
    const outcome = await run({ code: '4006381333931', symbol: 'linear', companionUrl: PAGE }, declined.env);
    assert.equal(declined.calls.links[0]?.host, 'shop.example.com');
    assert.equal(declined.calls.links.length, 1);
    // The pack's link is not opened, and the barcode is still searched for.
    assert.equal(declined.calls.online.some((params) => params.q === PAGE), false);
    assert.equal(outcome, 'find-online');
    assert.match(declined.calls.online[0]?.q ?? '', /4006381333931/);

    const allowed = setup({ allowLinks: true, result: missed });
    assert.equal(await run({ code: '4006381333931', symbol: 'linear', companionUrl: PAGE }, allowed.env), 'find-online');
    assert.equal(allowed.calls.online[0]?.q, PAGE);
    assert.equal(allowed.calls.links.length, 1);
  });

  it('never asks about a barcode', async () => {
    const { env, calls } = setup();
    await run({ code: '4006381333931', symbol: 'linear' }, env);
    assert.deepEqual(calls.links, []);
  });
});

describe('routeScan: a serial printed as bars', () => {
  it('is kept as a label code, not a serial, and is never looked up as a product', async () => {
    const { env, calls } = setup();
    assert.equal(await run({ code: 'R13X3099F3A4', symbol: 'identifier' }, env), 'new-item');
    assert.equal(calls.resolved[0]?.raw, '');
    assert.equal(calls.newItems[0]?.serialNumber, undefined);
    assert.match(calls.newItems[0]?.specsJson ?? '', /Label code.*R13X3099F3A4/);
    // The form is not told to look the serial up again as a barcode or a model.
    assert.equal(calls.newItems[0]?.scanSource, undefined);
  });

  it('does not take the serial for the model', async () => {
    const { env, calls } = setup({ result: { modelNumber: 'DB351SDANZ', specs: [] } });
    await run({ code: 'R13X3099F3A4', symbol: 'identifier', label: 'Model: DB351SDANZ' }, env);
    const params = calls.online[0] ?? calls.newItems[0];
    assert.equal(params?.modelNumber, 'DB351SDANZ');
    assert.equal(params?.serialNumber, undefined);
    assert.match(params?.specsJson ?? '', /Label code.*R13X3099F3A4/);
  });

  it('keeps it as a label code when the label already has a different serial', async () => {
    const { env, calls } = setup({ result: { serialNumber: 'AAA11111', specs: [] } });
    await run({ code: 'R13X3099F3A4', symbol: 'identifier', label: 'S/N: AAA11111' }, env);
    const params = calls.online[0] ?? calls.newItems[0];
    assert.equal(params?.serialNumber, 'AAA11111');
    assert.match(params?.specsJson ?? '', /Label code/);
  });
});

describe('routeScan: failures', () => {
  it('still opens the form with what the code said when the lookup fails', async () => {
    const { env, calls } = setup({ fail: true });
    const outcome = await run({ code: '036000291452', symbol: 'linear' }, env);
    assert.ok(outcome === 'new-item' || outcome === 'find-online');
    assert.equal((calls.newItems[0] ?? calls.online[0])?.scanSource, '036000291452');
  });

  it('passes a label problem on to the form', async () => {
    const { env, calls } = setup({ result: { name: 'Kettle', modelNumber: 'KT100', photo: 'https://img.example/k.jpg', specs: [] } });
    await run({ code: '036000291452', symbol: 'linear', labelProblem: 'The label was too blurry to read.' }, env);
    assert.equal((calls.newItems[0] ?? calls.online[0])?.labelProblem, 'The label was too blurry to read.');
  });
});
