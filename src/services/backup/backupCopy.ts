const SAVED = 'Photos, receipts and warranties';

/** "Today at 2:25 PM" */
export function describeBackupTime(lastBackupAt: number, now: number = Date.now()): string {
  const date = new Date(lastBackupAt);
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const days = Math.round((today.getTime() - day.getTime()) / 86_400_000);
  if (days === 0) return `Today at ${time}`;
  if (days === 1) return `Yesterday at ${time}`;
  const when = date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${when} at ${time}`;
}

export const SIGN_IN_FOR_BACKUP = 'Sign in to save a cloud backup';

/** How long a backup that just finished still reads as "just now" rather than a clock time. */
export const BACKUP_JUST_NOW_MS = 60_000;

export const BACKED_UP_JUST_NOW = `${SAVED} · Last backup: just now`;

/**
 * The one line under "Back up now". A backup either exists or it does not, so exactly one of these is ever shown:
 * never "backed up" beside "no backup yet".
 */
export function describeBackupLine(input: {
  signedIn: boolean;
  /** Epoch ms of the last backup. null when there is none, undefined while that is still being checked. */
  lastBackupAt: number | null | undefined;
  /** Why the last-backup check failed, when it did. */
  problem: string | null;
  now?: number;
}): string {
  if (!input.signedIn) return SIGN_IN_FOR_BACKUP;
  if (input.problem) return input.problem;
  if (input.lastBackupAt === undefined) return 'Checking last backup…';
  if (input.lastBackupAt === null) return `${SAVED} · Not backed up yet`;
  const now = input.now ?? Date.now();
  const age = now - input.lastBackupAt;
  if (age >= 0 && age < BACKUP_JUST_NOW_MS) return BACKED_UP_JUST_NOW;
  return `${SAVED} · Last backup: ${describeBackupTime(input.lastBackupAt, now)}`;
}

/** The same clock time, for the restore confirmation. */
export function describeBackupMoment(at: number, now: number = Date.now()): string {
  return describeBackupTime(at, now);
}

/** What a finished backup tells the owner. Counts are of photos, receipts, warranties and other files. */
export interface BackupSummary {
  items: number;
  /** Files now safe in the backup: uploaded this time plus those already there. */
  filesSaved: number;
  /** Files recorded on items but no longer on this phone, so they cannot be backed up. */
  filesMissing: number;
  filesFailed: number;
  fileError: string | null;
}

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** Plain words for the "Backed up" alert: what is safe, then anything that is not and what to do about it. */
export function describeBackupResult(summary: BackupSummary): { title: string; message: string } {
  const lines = [`${count(summary.items, 'item', 'items')} saved.`];
  if (summary.filesSaved > 0) lines.push(`${count(summary.filesSaved, 'photo or document', 'photos and documents')} saved.`);

  const problems: string[] = [];
  if (summary.filesMissing > 0) {
    const they = summary.filesMissing === 1 ? 'it' : 'they';
    problems.push(
      `${count(summary.filesMissing, 'file is', 'files are')} recorded but no longer on this phone, so ${they} could not be saved. Open the item and attach ${
        summary.filesMissing === 1 ? 'the file' : 'the files'
      } again.`
    );
  }
  if (summary.filesFailed > 0) {
    const reason = summary.fileError ? ` (${summary.fileError})` : '';
    problems.push(`${count(summary.filesFailed, 'file', 'files')} could not be uploaded${reason}. Back up again to retry.`);
  }

  return {
    title: problems.length === 0 ? 'Backed up' : 'Backed up, with gaps',
    message: [lines.join('\n'), ...problems].join('\n\n'),
  };
}
