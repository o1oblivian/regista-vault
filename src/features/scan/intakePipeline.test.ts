import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { keptLocalPhoto, standInFor } from '@/features/add/itemPhoto';
import { parsePageFacts } from '@/features/catalog/online/pageFacts';
import { cleanPageDetails, fieldsFromPage } from '@/features/catalog/online/pageImage';

import { looksLikeStreetAddress } from './label/address';
import { parseLabelText } from './label/labelText';
import { withQrDisplayName } from './qrDisplay';
import { barcodeSearchQuery, exactHttpUrl, webCaptureForScan, type ScanWebInput } from './scanWebFallback';
import { bestCode, isOpaqueToken, readScan } from './scannedCode';

/** Fixed seed so a failure names the same input every run. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = mulberry32(20261212);
const pick = <T,>(items: readonly T[]): T => items[Math.floor(rng() * items.length)] ?? items[0];

function digits(length: number): string {
  let out = '';
  for (let i = 0; i < length; i += 1) out += String(Math.floor(rng() * 10));
  return out.startsWith('0') ? `1${out.slice(1)}` : out;
}

function slug(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz0123456789';
  const length = 4 + Math.floor(rng() * 4);
  let out = 'a';
  for (let i = 0; i < length; i += 1) out += alphabet[Math.floor(rng() * alphabet.length)] ?? 'x';
  return `${out}K${Math.floor(rng() * 9)}`;
}

const EMPTY: ScanWebInput = {};
const PHOTO = 'https://images.example.com/product.jpg';
const FILE = 'file:///cache/cropped-photo.jpg';
const STREETS = ['Clarence', 'George', 'Collins', 'King', 'Elizabeth'];
const CITIES = ['Sydney', 'Melbourne', 'Brisbane', 'Perth', 'Adelaide'];

interface Case {
  index: number;
  title: string;
  run: () => void;
}

function linearCase(index: number): Case {
  const code = digits(index % 2 === 0 ? 13 : 12);
  const kind = index % 5;
  const name = pick(['Saucony Omni 9', 'Ninja BlendBoss', 'Breville Barista Express']);
  const model = pick(['S101835-1003', 'DB351SDANZ', 'BES870']);
  const titled: ScanWebInput = { name, brand: name.split(' ')[0], modelNumber: model };
  return {
    index,
    title: `1D ${code} kind ${kind}`,
    run: () => {
      if (kind === 0) {
        assert.equal(webCaptureForScan({ ...titled, photo: PHOTO, lookup: { code, status: 'found' } }, code, 'linear'), null);
        return;
      }
      const scan: ScanWebInput =
        kind === 3
          ? { name: `${10 + (index % 80)} ${pick(STREETS)} St, ${pick(CITIES)} NSW ${1000 + (index % 8000)}`, lookup: { code, status: 'not-found' } }
          : { ...titled, photo: kind === 2 ? PHOTO : undefined, lookup: { code, status: kind === 2 ? 'not-found' : 'found' } };
      const spaced = kind === 4 ? code.replace(/(\d{1})(\d{6})(\d+)/, '$1 $2 $3') : code;
      const capture = webCaptureForScan(scan, spaced, 'linear');
      assert.ok(capture, `case ${index} should open Find it online`);
      const expected = barcodeSearchQuery(code, kind === 3 ? '' : name, kind === 3 ? '' : model);
      assert.equal(capture.address, expected);
      assert.equal(capture.address.includes(code), true);
      assert.equal(/\b(?:st|street|nsw)\b/i.test(capture.address), false);
      assert.equal(capture.query.includes(code) && capture.query !== '', false);
    },
  };
}

function dualCase(index: number): Case {
  const code = digits(13);
  const home = 'https://www.saucony.com/';
  const page = `https://www.saucony.com/en/omni-${(index % 9) + 1}`;
  const mode = index % 3;
  return {
    index,
    title: `1D over QR ${code} mode ${mode}`,
    run: () => {
      assert.equal(bestCode([home, code, page]), code);
      if (mode === 0) {
        assert.equal(
          webCaptureForScan({ name: 'Saucony Omni 9', brand: 'Saucony', photo: PHOTO, lookup: { code, status: 'found' } }, code, 'linear', home),
          null
        );
        return;
      }
      if (mode === 1) {
        const capture = webCaptureForScan(
          { name: 'Saucony Omni 9', brand: 'Saucony', lookup: { code, status: 'found' } },
          code,
          'linear',
          page
        );
        assert.equal(capture?.address, page);
        return;
      }
      const missed = webCaptureForScan({ lookup: { code, status: 'not-found' } }, code, 'linear', home);
      assert.equal(missed?.address, home);
      const foundHome = webCaptureForScan(
        { name: 'Saucony Omni 9', brand: 'Saucony', lookup: { code, status: 'found' } },
        code,
        'linear',
        home
      );
      assert.equal(foundHome?.address, barcodeSearchQuery(code, 'Saucony Omni 9'));
      assert.notEqual(foundHome?.address, home);
    },
  };
}

function urlCase(index: number): Case {
  const known = ['Vmdmx', 'a8Kp2', 'xyz'];
  const token = index < 43 ? known[index - 40] ?? 'Vmdmx' : slug();
  const deep = index % 7 === 0;
  const url = deep
    ? `https://www.saucony.com/en/omni-${(index % 8) + 1}?utm_source=ig&utm_campaign=${token}`
    : `https://saucony.com.au/${token}?utm_source=ig&utm_campaign=${token}`;
  return {
    index,
    title: `QR URL ${token}`,
    run: () => {
      assert.equal(isOpaqueToken(token), true);
      const fields = withQrDisplayName(url, EMPTY);
      const blob = `${fields.name ?? ''} ${fields.brand ?? ''} ${fields.modelNumber ?? ''}`;
      assert.equal(blob.toLowerCase().includes(token.toLowerCase()), false, blob);
      assert.equal(fields.name, undefined);
      const capture = webCaptureForScan(fields, url, 'qr');
      assert.equal(capture?.address, url);
      assert.equal(exactHttpUrl(url), url);
      const reading = readScan(url);
      if (reading.kind === 'item' && reading.model) assert.equal(isOpaqueToken(reading.model), false);
    },
  };
}

function structuredCase(index: number): Case {
  const model = `DB351${String(index).padStart(4, '0')}`;
  const serial = `R13X359F3A${index % 10}`;
  const keyed = index % 2 === 0;
  const payload = keyed ? `Model: ${model}\nS/N: ${serial}\nBrand: Ninja` : `Ninja ${model}`;
  const withPhoto = index % 5 === 0;
  return {
    index,
    title: `structured QR ${model}`,
    run: () => {
      const fields: { name?: string; brand?: string; modelNumber?: string; serialNumber?: string } = withQrDisplayName(payload, {
        name: undefined,
        brand: undefined,
        modelNumber: undefined,
        serialNumber: undefined,
      });
      assert.ok(fields.name && fields.name.length > 0);
      assert.equal(/^https?:\/\//i.test(fields.name), false);
      assert.equal(fields.name.includes('\n'), false);
      if (keyed) {
        assert.equal(fields.brand, 'Ninja');
        assert.equal(fields.modelNumber, model);
        assert.equal(fields.serialNumber, serial);
        assert.equal(fields.name, `Ninja ${model}`);
      } else {
        assert.equal(fields.name, `Ninja ${model}`);
      }
      const capture = webCaptureForScan({ ...fields, photo: withPhoto ? FILE : undefined }, payload, 'qr');
      if (withPhoto) {
        assert.equal(capture, null);
        return;
      }
      assert.ok(capture);
      assert.equal(capture.address.includes('\n'), false);
      assert.equal(/model\s*:|s\/n\s*:/i.test(capture.address), false);
      if (keyed) assert.notEqual(capture.address, payload);
      assert.equal(capture.address, fields.name);
    },
  };
}

function labelCase(index: number): Case {
  const number = 10 + (index % 80);
  const street = STREETS[index % STREETS.length] ?? 'Clarence';
  const city = CITIES[index % CITIES.length] ?? 'Sydney';
  const postcode = 2000 + (index % 7000);
  const address = `${number} ${street} St, ${city} NSW ${postcode}`;
  const label =
    index % 2 === 0
      ? ['Ninja BlendBoss', 'Model DB351SDANZ', 'S/N R13X3099F3A4', address].join('\n')
      : [`Ninja BlendBoss ${address}`, 'DB351SDANZ'].join('\n');
  return {
    index,
    title: `label skips ${address}`,
    run: () => {
      assert.equal(looksLikeStreetAddress(address), true);
      const reading = parseLabelText(label);
      assert.equal(reading.name, 'Ninja BlendBoss');
      assert.equal(reading.modelNumber, 'DB351SDANZ');
      assert.equal((reading.name ?? '').includes(String(number)), false);
      assert.equal((reading.name ?? '').toLowerCase().includes(street.toLowerCase()), false);
      assert.equal((reading.name ?? '').includes(String(postcode)), false);
    },
  };
}

function handoffCase(index: number): Case {
  return {
    index,
    title: index === 99 ? 'page metadata and cropped photo' : `cropped photo ${index}`,
    run: () => {
      const file = `file:///cache/cropped-${index}.jpg`;
      assert.equal(keptLocalPhoto(file), file);
      assert.equal(keptLocalPhoto('https://cdn.example.com/stand-in.jpg'), undefined);
      assert.equal(standInFor(file, 'asset:/stand-in/appliance.png'), undefined);
      assert.equal(standInFor('', 'asset:/stand-in/appliance.png'), 'asset:/stand-in/appliance.png');

      const html =
        '<meta property="og:title" content="Ninja BlendBoss [DB351SDANZ] | Ninja">' +
        '<meta property="og:site_name" content="Ninja Kitchen">' +
        '<h1>Ninja BlendBoss [DB351SDANZ]</h1>' +
        '<script type="application/ld+json">{"@type":"Product","name":"Ninja BlendBoss","brand":{"@type":"Brand","name":"Ninja"},"sku":"DB351SDANZ"}</script>';
      const facts = parsePageFacts(html);
      assert.equal(facts.name, 'Ninja BlendBoss');
      assert.equal(facts.brand, 'Ninja');
      assert.equal(facts.model, 'DB351SDANZ');
      assert.equal(facts.name?.includes('['), false);
      assert.equal(facts.name?.includes('&#39;'), false);

      const titled = cleanPageDetails({
        name: 'Saucony Men&#39;s Progrid Omni 9 [S70832-6] | Saucony',
        url: 'https://www.saucony.com/en/product',
      });
      assert.equal(titled.name, "Saucony Men's Progrid Omni 9");
      assert.equal(titled.model, 'S70832-6');
      assert.equal(titled.brand, 'Saucony');

      const handed = fieldsFromPage(
        { name: '', brand: '', modelNumber: '', sourceUrl: '' },
        { name: facts.name ?? '', brand: facts.brand ?? '', model: facts.model ?? '', url: 'https://www.ninjakitchen.com/blendboss' },
        file
      );
      assert.equal(handed.photo, file);
      assert.equal(handed.name, 'Ninja BlendBoss');
      assert.equal(handed.modelNumber, 'DB351SDANZ');
      assert.equal(handed.sourceUrl, 'https://www.ninjakitchen.com/blendboss');
      assert.equal(standInFor(handed.photo ?? '', 'asset:/stand-in/appliance.png'), undefined);
    },
  };
}

const cases: Case[] = [];
for (let index = 0; index < 100; index += 1) {
  if (index < 25) cases.push(linearCase(index));
  else if (index < 40) cases.push(dualCase(index));
  else if (index < 65) cases.push(urlCase(index));
  else if (index < 85) cases.push(structuredCase(index));
  else if (index < 95) cases.push(labelCase(index));
  else cases.push(handoffCase(index));
}

describe('intake pipeline, 100 randomized cases', () => {
  assert.equal(cases.length, 100);
  for (const item of cases) {
    it(`case ${item.index}: ${item.title}`, item.run);
  }
});
