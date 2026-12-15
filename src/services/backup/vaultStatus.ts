import type { SyncState } from '../sync/syncStatus';
import { describeSync } from '../sync/syncStatus';
import { describeBackupTime } from './backupCopy';

/**
 * How safe the vault is, in plain words, for the card at the top of Settings and the small mark on Home.
 * No React or network in here, so it is tested directly.
 *
 *   safe   signed in, auto sync on and working
 *   busy   a sync is running or about to start
 *   warn   signed in, but sync is off, offline or failing
 *   local  not signed in: the records exist on this phone only
 */
export type VaultTone = 'safe' | 'busy' | 'warn' | 'local';

export interface VaultStatusInput {
  signedIn: boolean;
  autoSync: boolean;
  sync: SyncState;
  /** Epoch ms of the last backup. null when there is none, undefined while that is still being checked. */
  lastBackupAt: number | null | undefined;
  /** Why the last-backup check failed, when it did. */
  backupProblem: string | null;
  itemCount: number;
  now: number;
}

export interface VaultStatus {
  tone: VaultTone;
  headline: string;
  /** The automatic part: what auto sync is doing. */
  syncLine: string;
  /** The saved copy: when the last backup was made. */
  backupLine: string;
  /** Two or three words for the small mark on Home. */
  badge: string;
}

function backupLineFor(input: VaultStatusInput): string {
  if (input.backupProblem) return input.backupProblem;
  if (input.lastBackupAt === undefined) return 'Checking your last backup…';
  if (input.lastBackupAt === null) return 'No backup copy yet. Tap Back up now to save one.';
  return describeBackupTime(input.lastBackupAt, input.now);
}

/** The one summary of where the vault is kept and whether it is being looked after. */
export function describeVaultStatus(input: VaultStatusInput): VaultStatus {
  if (!input.signedIn) {
    return {
      tone: 'local',
      headline: 'Stored on this phone only',
      syncLine: 'Auto sync is off until you have a free account.',
      backupLine:
        input.itemCount > 0
          ? 'No backup. If this phone is lost or reset, your records go with it.'
          : 'No backup yet.',
      badge: 'On this phone',
    };
  }

  const backupLine = backupLineFor(input);

  if (!input.autoSync) {
    return {
      tone: 'warn',
      headline: 'Auto sync is off',
      syncLine: 'Changes stay on this phone until you turn auto sync on or tap Sync now.',
      backupLine,
      badge: 'Sync off',
    };
  }

  const syncLine = describeSync(input.sync, input.now);
  switch (input.sync.phase) {
    case 'syncing':
      return { tone: 'busy', headline: 'Syncing your vault…', syncLine, backupLine, badge: 'Syncing' };
    case 'offline':
      return { tone: 'warn', headline: 'You are offline', syncLine, backupLine, badge: 'Offline' };
    case 'error':
      return { tone: 'warn', headline: 'Sync needs attention', syncLine, backupLine, badge: 'Needs attention' };
    default:
      if (input.sync.lastSyncedAt === null) {
        return { tone: 'busy', headline: 'Getting ready to sync', syncLine, backupLine, badge: 'Syncing' };
      }
      return { tone: 'safe', headline: 'Your vault is backed up', syncLine, backupLine, badge: 'Backed up' };
  }
}
