const { withAppBuildGradle, withMainActivity, createRunOncePlugin } = require('expo/config-plugins');

const ABI_FILTERS = '"armeabi-v7a", "arm64-v8a", "x86", "x86_64"';
const NDK_BLOCK = `        ndk {\n            abiFilters ${ABI_FILTERS}\n        }`;

/**
 * Expo prebuild does not always set `defaultConfig.ndk.abiFilters`. Without it, some local
 * emulator installs still miss x86_64 even when gradle.properties lists every architecture.
 * This plugin keeps abiFilters in sync with the emulator-friendly set.
 */
function withAbiFilters(config) {
  return withAppBuildGradle(config, (gradle) => {
    if (gradle.modResults.language !== 'groovy') {
      return gradle;
    }

    let contents = gradle.modResults.contents;
    if (/abiFilters\s+/.test(contents)) {
      contents = contents.replace(/abiFilters\s+[^\n]+/, `abiFilters ${ABI_FILTERS}`);
    } else if (/defaultConfig\s*\{/.test(contents)) {
      contents = contents.replace(/defaultConfig\s*\{/, (match) => `${match}\n${NDK_BLOCK}`);
    }

    gradle.modResults.contents = contents;
    return gradle;
  });
}

/**
 * react-native-screens can crash on Android process death when fragments are restored from a
 * non-null savedInstanceState. Expo's template usually passes null already; this keeps it that way
 * across prebuild regenerations.
 */
function withScreensProcessDeathSafety(config) {
  return withMainActivity(config, (mod) => {
    let contents = mod.modResults.contents;
    if (/super\.onCreate\(\s*null\s*\)/.test(contents)) {
      return mod;
    }
    if (/super\.onCreate\([^)]*\)/.test(contents)) {
      contents = contents.replace(/super\.onCreate\([^)]*\)/, 'super.onCreate(null)');
      mod.modResults.contents = contents;
    }
    return mod;
  });
}

function withAndroidNativeStability(config) {
  return withScreensProcessDeathSafety(withAbiFilters(config));
}

module.exports = createRunOncePlugin(withAndroidNativeStability, 'withAndroidNativeStability', '1.1.0');
