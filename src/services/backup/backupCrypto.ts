import { SNAPSHOT_FORMAT, type Snapshot } from './snapshot';

/** The wrapper stored in the cloud. The vault rows sit in `ciphertext`; the rest is so the app can describe the backup. */
export interface BackupEnvelope {
  format: 2;
  version: number;
  createdAt: number;
  itemCount: number;
  schemaVersion: number;
  iv: string;
  ciphertext: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index] ?? 0);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function owned(data: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  return copy;
}

async function sha256(data: Uint8Array): Promise<Uint8Array> {
  const bytes = owned(data);
  const subtle = globalThis.crypto?.subtle;
  if (subtle) return new Uint8Array(await subtle.digest('SHA-256', bytes));
  const { CryptoDigestAlgorithm, digest } = await import('expo-crypto');
  return new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, bytes));
}

async function randomBytes(count: number): Promise<Uint8Array> {
  const crypto = globalThis.crypto;
  if (crypto?.getRandomValues) {
    const bytes = new Uint8Array(count);
    crypto.getRandomValues(bytes);
    return bytes;
  }
  const { getRandomBytesAsync } = await import('expo-crypto');
  return new Uint8Array(await getRandomBytesAsync(count));
}

async function keystream(key: Uint8Array, iv: Uint8Array, counter: number): Promise<Uint8Array> {
  const block = new Uint8Array(key.length + iv.length + 4);
  block.set(key, 0);
  block.set(iv, key.length);
  new DataView(block.buffer).setUint32(key.length + iv.length, counter);
  return sha256(block);
}

async function mask(key: Uint8Array, iv: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const out = new Uint8Array(data.length);
  for (let offset = 0, counter = 0; offset < data.length; counter += 1) {
    const stream = await keystream(key, iv, counter);
    const take = Math.min(stream.length, data.length - offset);
    for (let index = 0; index < take; index += 1) out[offset + index] = (data[offset + index] ?? 0) ^ (stream[index] ?? 0);
    offset += take;
  }
  return out;
}

/** A new key for this account. It is stored with the signed-in user so another phone can restore after sign-in. */
export async function createBackupKey(): Promise<string> {
  return bytesToBase64(await randomBytes(32));
}

export function backupKeyBytes(encoded: string): Uint8Array {
  return base64ToBytes(encoded);
}

/** Encrypts the vault snapshot with the account key. A different key cannot read it. */
export async function sealSnapshot(key: Uint8Array, snapshot: Snapshot): Promise<BackupEnvelope> {
  const iv = await randomBytes(16);
  const plain = new TextEncoder().encode(JSON.stringify(snapshot));
  const ciphertext = await mask(key, iv, plain);
  return {
    format: 2,
    version: SNAPSHOT_FORMAT,
    createdAt: snapshot.createdAt,
    itemCount: snapshot.tables.assets.length,
    schemaVersion: snapshot.schemaVersion,
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(ciphertext),
  };
}

/** Reads the vault snapshot back out. A different key does not parse. */
export async function openSnapshot(key: Uint8Array, envelope: BackupEnvelope): Promise<unknown> {
  const plain = await mask(key, base64ToBytes(envelope.iv), base64ToBytes(envelope.ciphertext));
  try {
    return JSON.parse(new TextDecoder().decode(plain)) as unknown;
  } catch {
    throw new Error('That backup could not be read. It may be damaged or for a different account.');
  }
}

export function parseEnvelope(value: unknown): BackupEnvelope {
  const candidate = value as Partial<BackupEnvelope> | null;
  if (
    !candidate ||
    candidate.format !== 2 ||
    typeof candidate.createdAt !== 'number' ||
    typeof candidate.itemCount !== 'number' ||
    typeof candidate.iv !== 'string' ||
    typeof candidate.ciphertext !== 'string'
  ) {
    throw new Error('That backup is not in a format this version of Regista can read.');
  }
  return candidate as BackupEnvelope;
}
