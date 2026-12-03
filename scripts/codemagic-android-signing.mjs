import { readFileSync, writeFileSync } from 'node:fs';

const file = 'android/app/build.gradle';
for (const name of ['CM_KEYSTORE_PATH', 'CM_KEYSTORE_PASSWORD', 'CM_KEY_ALIAS', 'CM_KEY_PASSWORD']) {
  if (!process.env[name]) {
    throw new Error(`${name} is not set. Codemagic did not provide the upload keystore.`);
  }
}

let text = readFileSync(file, 'utf8');
const debugKey = "keyPassword 'android'";
const keyAt = text.indexOf(debugKey);
if (keyAt < 0) throw new Error('The generated debug signing block was not found.');
const debugClose = text.indexOf('}', keyAt);
if (debugClose < 0) throw new Error('The debug signing block does not close.');

const releaseConfig = `
        release {
            storeFile file(System.getenv("CM_KEYSTORE_PATH"))
            storePassword System.getenv("CM_KEYSTORE_PASSWORD")
            keyAlias System.getenv("CM_KEY_ALIAS")
            keyPassword System.getenv("CM_KEY_PASSWORD")
        }`;
text = `${text.slice(0, debugClose + 1)}${releaseConfig}${text.slice(debugClose + 1)}`;

const buildTypes = text.indexOf('buildTypes {');
if (buildTypes < 0) throw new Error('buildTypes was not found.');
const releaseType = text.indexOf('release {', buildTypes);
if (releaseType < 0) throw new Error('The release build type was not found.');
const debugSigning = 'signingConfig signingConfigs.debug';
const signingAt = text.indexOf(debugSigning, releaseType);
if (signingAt < 0) throw new Error('The release build type is not signed with the debug keystore.');
text = `${text.slice(0, signingAt)}signingConfig signingConfigs.release${text.slice(signingAt + debugSigning.length)}`;

if (text.indexOf(debugSigning) !== text.lastIndexOf(debugSigning)) {
  throw new Error('More than one debug signing line remains. Refusing to guess.');
}
if (!text.includes('signingConfig signingConfigs.debug')) {
  throw new Error('The debug build type lost its signing config.');
}

writeFileSync(file, text);
console.log('Release builds will use the Codemagic upload keystore.');
