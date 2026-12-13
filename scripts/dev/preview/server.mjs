// Live preview of the scan-to-portfolio flow. Run: node --import tsx scripts/dev/preview/server.mjs
// It uses the app's own code (barcode parsing, UPCitemdb parsing, warranty list, category rules), so what
// shows here is what the phone will do. Lookups are cached on disk because the free API allows ~100/day.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import qrcode from 'qrcode-generator';

import { findKnownWarranty } from '../../../src/features/catalog/online/knownWarranties.ts';
import { onlineProductToSpec } from '../../../src/features/catalog/online/onlineProductToSpec.ts';
import { productCodeFromScan } from '../../../src/features/scan/scannedCode.ts';
import { parseUpcItems } from '../../../src/features/catalog/online/upcItemDb.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const cacheFile = path.join(here, '.cache.json');
const cache = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, 'utf8')) : {};

const PRODUCTS = [
  { id: 'solar', label: 'Solar battery', code: '0194644177744' },
  { id: 'blender', label: 'Ninja BlendBoss', code: '622356714341' },
];

async function lookup(code) {
  if (cache[code]) return { body: cache[code], cached: true };
  const response = await fetch(`https://api.upcitemdb.com/prod/trial/lookup?upc=${encodeURIComponent(code)}`);
  if (response.status === 429) return { error: 'The free lookup is rate limited right now (HTTP 429). Try again in a minute.' };
  const body = await response.json();
  if (body?.items?.length) {
    cache[code] = body;
    fs.writeFileSync(cacheFile, JSON.stringify(cache));
  }
  return { body, cached: false };
}

// EAN-13 encoder (UPC-A is an EAN-13 with a leading zero).
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

function ean13Svg(code) {
  const digits = code.padStart(13, '0');
  const parity = PARITY[Number(digits[0])];
  let bits = '101';
  for (let i = 1; i <= 6; i++) bits += (parity[i - 1] === 'L' ? L : G)[Number(digits[i])];
  bits += '01010';
  for (let i = 7; i <= 12; i++) bits += R[Number(digits[i])];
  bits += '101';
  const unit = 3;
  const quiet = 10 * unit;
  let rects = '';
  for (let i = 0; i < bits.length; i++) if (bits[i] === '1') rects += `<rect x="${quiet + i * unit}" y="8" width="${unit}" height="86"/>`;
  const width = quiet * 2 + bits.length * unit;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 118" width="100%"><rect width="100%" height="100%" fill="#fff"/><g fill="#000">${rects}</g><text x="${width / 2}" y="112" font-family="monospace" font-size="16" text-anchor="middle">${digits}</text></svg>`;
}

function qrSvg(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 4 });
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const send = (status, type, body) => {
    response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    response.end(body);
  };

  if (url.pathname === '/api/products') {
    return send(
      200,
      'application/json',
      JSON.stringify(
        PRODUCTS.map((p) => ({
          ...p,
          barcodeSvg: ean13Svg(p.code),
          // The same product as a GS1 Digital Link QR code, which the app also understands.
          qrText: `https://id.regista.app/01/${p.code.padStart(14, '0')}`,
          qrSvg: qrSvg(`https://id.regista.app/01/${p.code.padStart(14, '0')}`),
        }))
      )
    );
  }

  if (url.pathname === '/api/lookup') {
    const scanned = url.searchParams.get('code') ?? '';
    const code = productCodeFromScan(scanned);
    if (!code) return send(200, 'application/json', JSON.stringify({ scanned, error: 'That code is not a product barcode.' }));
    const result = await lookup(code);
    if (result.error) return send(200, 'application/json', JSON.stringify({ scanned, code, error: result.error }));
    const product = parseUpcItems(result.body)[0];
    if (!product) return send(200, 'application/json', JSON.stringify({ scanned, code, error: `Nothing is listed for barcode ${code}.` }));
    const spec = onlineProductToSpec(product);
    const known = findKnownWarranty(product);
    return send(
      200,
      'application/json',
      JSON.stringify({
        scanned,
        code,
        cached: result.cached,
        product,
        spec: { category: spec.category, warrantyMonths: spec.warrantyMonths, model: spec.defaultRefNumber, serviceDays: spec.maintenanceSchedule.intervalDays, serviceTask: spec.maintenanceSchedule.taskName },
        known,
      })
    );
  }

  if (url.pathname === '/' || url.pathname === '/index.html') {
    return send(200, 'text/html; charset=utf-8', fs.readFileSync(path.join(here, 'index.html'), 'utf8'));
  }
  send(404, 'text/plain', 'not found');
});

server.listen(8099, () => console.log('Regista scan preview on http://localhost:8099'));
