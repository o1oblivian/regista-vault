import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { SyncState } from '../sync/syncStatus';
import { describeVaultStatus, type VaultStatusInput } from './vaultStatus';

const NOW = Date.parse('2026-12-13T12:00:00');
const synced: SyncState = { phase: 'synced', lastSyncedAt: NOW - 5 * 60_000, message: null };

function input(overrides: Partial<VaultStatusInput> = {}): VaultStatusInput {
  return {
    signedIn: true,
    autoSync: true,
    sync: synced,
    lastBackupAt: NOW - 60_000,
    backupProblem: null,
    itemCount: 4,
    now: NOW,
    ...overrides,
  };
}

describe('vault status', () => {
  it('says plainly that a signed-out vault lives on this phone only', () => {
    const status = describeVaultStatus(input({ signedIn: false, lastBackupAt: null }));
    assert.equal(status.tone, 'local');
    assert.equal(status.headline, 'Stored on this phone only');
    assert.match(status.backupLine, /lost or reset/);
    assert.equal(status.badge, 'On this phone');
  });

  it('does not talk about losing records when there are none yet', () => {
    const status = describeVaultStatus(input({ signedIn: false, itemCount: 0 }));
    assert.equal(status.backupLine, 'No backup yet.');
  });

  it('is safe when signed in, syncing automatically and synced', () => {
    const status = describeVaultStatus(input());
    assert.equal(status.tone, 'safe');
    assert.equal(status.badge, 'Backed up');
    assert.equal(status.syncLine, 'Synced 5 minutes ago.');
    assert.match(status.backupLine, /^Last backup: Today at /);
  });

  it('stays safe, and asks for a backup copy, when sync works but no copy has been saved', () => {
    const status = describeVaultStatus(input({ lastBackupAt: null }));
    assert.equal(status.tone, 'safe');
    assert.match(status.backupLine, /Back up now/);
  });

  it('shows a failed backup check without calling the vault unsafe', () => {
    const status = describeVaultStatus(input({ lastBackupAt: null, backupProblem: 'You are offline.' }));
    assert.equal(status.tone, 'safe');
    assert.equal(status.backupLine, 'You are offline.');
  });

  it('says the check is still running while the last backup is unknown', () => {
    assert.equal(describeVaultStatus(input({ lastBackupAt: undefined })).backupLine, 'Checking your last backup…');
  });

  it('warns when auto sync is switched off, whatever the loop last did', () => {
    const status = describeVaultStatus(input({ autoSync: false }));
    assert.equal(status.tone, 'warn');
    assert.equal(status.headline, 'Auto sync is off');
    assert.equal(status.badge, 'Sync off');
  });

  it('is busy while syncing and while the first sync of the session is still to come', () => {
    const syncing = describeVaultStatus(input({ sync: { phase: 'syncing', lastSyncedAt: null, message: null } }));
    assert.equal(syncing.tone, 'busy');
    assert.equal(syncing.badge, 'Syncing');
    const waiting = describeVaultStatus(input({ sync: { phase: 'idle', lastSyncedAt: null, message: null } }));
    assert.equal(waiting.tone, 'busy');
    const starting = describeVaultStatus(input({ sync: { phase: 'disabled', lastSyncedAt: null, message: null } }));
    assert.equal(starting.tone, 'busy');
  });

  it('warns when offline or when sync fails, and names the problem', () => {
    const offline = describeVaultStatus(input({ sync: { phase: 'offline', lastSyncedAt: null, message: null } }));
    assert.equal(offline.tone, 'warn');
    assert.equal(offline.badge, 'Offline');
    const failed = describeVaultStatus(input({ sync: { phase: 'error', lastSyncedAt: null, message: 'boom' } }));
    assert.equal(failed.tone, 'warn');
    assert.match(failed.syncLine, /boom/);
  });
});
