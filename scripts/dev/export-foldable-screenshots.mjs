// Requires sharp. From the repo root: npm install --prefix scripts/dev sharp
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const MIN_SIDE = 960;
const MAX_SIDE = 3840;
const MAX_BYTES = 8 * 1024 * 1024;

const SPECS = [
  { id: '1x1', label: '1:1', width: 2048, height: 2048 },
  { id: '4x3', label: '4:3', width: 2048, height: 1536 },
  { id: '10x16', label: '10:16', width: 1200, height: 1920 },
];

const outputDir = path.resolve('output/foldable_screenshots');

function fail(message) {
  console.error(message);
  process.exit(1);
}

function exactRatio(width, height, label) {
  const [w, h] = label.split(':').map(Number);
  if (width * h !== height * w) {
    fail(`${width}x${height} is not exactly ${label}.`);
  }
}

for (const spec of SPECS) {
  exactRatio(spec.width, spec.height, spec.label);
  for (const side of [spec.width, spec.height]) {
    if (side < MIN_SIDE || side > MAX_SIDE) {
      fail(`${spec.label} side ${side} is outside ${MIN_SIDE}-${MAX_SIDE}.`);
    }
  }
}

const args = process.argv.slice(2);
let name;
const sources = [];
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--name') {
    name = args[i + 1];
    i += 1;
  } else {
    sources.push(args[i]);
  }
}
if (sources.length === 0) {
  fail('Pass one or more source images. Example: node scripts/dev/export-foldable-screenshots.mjs --name regista logo.jpg');
}

await mkdir(outputDir, { recursive: true });

for (const source of sources) {
  const base = name ?? path.basename(source, path.extname(source));
  const input = sharp(source).rotate();
  const meta = await input.metadata();
  if (!meta.width || !meta.height) fail(`Could not read ${source}.`);

  for (const spec of SPECS) {
    const file = path.join(outputDir, `${base}-${spec.id}.jpg`);
    await sharp(source)
      .rotate()
      .flatten({ background: { r: 0, g: 0, b: 0 } })
      .resize(spec.width, spec.height, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0 },
      })
      .jpeg({ quality: 92, mozjpeg: true, chromaSubsampling: '4:4:4' })
      .toFile(file);

    const out = await sharp(file).metadata();
    const info = await stat(file);
    if (out.format !== 'jpeg') fail(`${file} is ${out.format}, not JPEG.`);
    if (out.hasAlpha || out.channels !== 3) fail(`${file} still has transparency.`);
    if (out.width !== spec.width || out.height !== spec.height) {
      fail(`${file} is ${out.width}x${out.height}, expected ${spec.width}x${spec.height}.`);
    }
    exactRatio(out.width, out.height, spec.label);
    if (info.size >= MAX_BYTES) fail(`${file} is ${info.size} bytes, over 8 MB.`);
    console.log(`${spec.label}  ${out.width}x${out.height}  ${info.size} bytes  ${file}`);
  }
}
