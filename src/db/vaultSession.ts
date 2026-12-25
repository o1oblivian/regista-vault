import { shouldRelock } from '@/domain/vault/relock';

/**
 * The two Vaults and whether each is open, for the whole app. They share nothing: opening one leaves the other as it
 * was, and each counts its own time in the background. It all lives in memory, so every launch starts locked. The
 * data layer reads it too, which is why it is here and not beside the Vault screens.
 */

/** `documents` is the Vault tab. `luxury` holds the Collectible / Luxury items, and everything filed with them. */
export type VaultName = 'documents' | 'luxury';

interface Lock {
  unlocked: boolean;
  /** When the app left the screen with this Vault open. */
  leftAt: number | null;
}

const locks: Record<VaultName, Lock> = {
  documents: { unlocked: false, leftAt: null },
  luxury: { unlocked: false, leftAt: null },
};
/** True only once the phone has said it has no screen lock, so there is nothing to authenticate against. */
let withoutDeviceLock = false;
/** The one Luxury item that was opened from inside the Luxury Vault, and so may be changed. */
let editingId: string | null = null;
const listeners = new Set<() => void>();

function changed(): void {
  listeners.forEach((listener) => listener());
}

export function isVaultLocked(vault: VaultName = 'luxury'): boolean {
  return !locks[vault].unlocked && !withoutDeviceLock;
}

/** Call only after the owner has authenticated for this Vault. */
export function unlockVault(vault: VaultName): void {
  locks[vault] = { unlocked: true, leftAt: null };
  changed();
}

export function lockVault(vault: VaultName): void {
  locks[vault] = { unlocked: false, leftAt: null };
  changed();
}

export function setDeviceHasNoLock(none: boolean): void {
  if (withoutDeviceLock === none) return;
  withoutDeviceLock = none;
  changed();
}

/** The app has left the screen. Each open Vault starts its own clock. */
export function vaultsLeft(now: number): void {
  for (const lock of Object.values(locks)) {
    if (lock.unlocked) lock.leftAt ??= now;
  }
}

/** The app is back. Each Vault that was away too long locks; the other is not touched. */
export function vaultsReturned(now: number): void {
  for (const vault of Object.keys(locks) as VaultName[]) {
    if (shouldRelock(locks[vault].leftAt, now)) lockVault(vault);
    else locks[vault].leftAt = null;
  }
}

/** Call when an item is opened from the unlocked Luxury Vault, or has just been added. */
export function beginVaultEditing(assetId: string): void {
  editingId = assetId;
  changed();
}

/** Call when the item is left. From then on it is view only again, even with the Vault unlocked. */
export function endVaultEditing(): void {
  if (editingId === null) return;
  editingId = null;
  changed();
}

/** The Luxury item that may be changed now, or null. Being unlocked is not enough: it has to be opened from inside. */
export function vaultEditingId(): string | null {
  return isVaultLocked('luxury') ? null : editingId;
}

export function subscribeToVault(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
