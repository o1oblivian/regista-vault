import { readFileSync, writeFileSync } from 'node:fs';

const file = 'android/app/build.gradle';
const code = process.env.UPDATED_BUILD_NUMBER;
const name = process.env.UPDATED_VERSION_NAME;
if (!code || !/^\d+$/.test(code)) {
  throw new Error('UPDATED_BUILD_NUMBER must be a whole number.');
}

let text = readFileSync(file, 'utf8');
if (!/versionCode\s+\d+/.test(text)) throw new Error('versionCode was not found in android/app/build.gradle.');
text = text.replace(/versionCode\s+\d+/, `versionCode ${code}`);
if (name) {
  if (!/versionName\s+"[^"]+"/.test(text)) throw new Error('versionName was not found in android/app/build.gradle.');
  text = text.replace(/versionName\s+"[^"]+"/, `versionName "${name}"`);
}
writeFileSync(file, text);
console.log(`Android version ${name ?? '(unchanged)'} (${code})`);
