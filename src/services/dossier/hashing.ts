import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';

import { withTimeout } from '@/lib/with-timeout';

import { toHex } from './format';

export async function sha256OfText(text: string): Promise<string> {
  const digest = await withTimeout(
    () => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text, { encoding: Crypto.CryptoEncoding.HEX }),
    'dossier.hash'
  );
  return digest.toUpperCase();
}

/** SHA-256 of a stored file's bytes, or null when it cannot be read (the dossier then flags it). */
export async function fingerprintFile(uri: string): Promise<string | null> {
  try {
    const bytes = await withTimeout(() => new File(uri).bytes(), 'dossier.readFile');
    return toHex(await withTimeout(() => Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes), 'dossier.hashFile'));
  } catch (error) {
    console.warn('Could not fingerprint a Vault file for the dossier', uri, error);
    return null;
  }
}
