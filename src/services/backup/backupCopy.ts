/** "Last backup: Today at 2:25 PM" */
export function describeBackupTime(lastBackupAt: number, now: number = Date.now()): string {
  const date = new Date(lastBackupAt);
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const days = Math.round((today.getTime() - day.getTime()) / 86_400_000);
  if (days === 0) return `Last backup: Today at ${time}`;
  if (days === 1) return `Last backup: Yesterday at ${time}`;
  const when = date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
  return `Last backup: ${when} at ${time}`;
}

/** The same clock time, for the restore confirmation. */
export function describeBackupMoment(at: number, now: number = Date.now()): string {
  return describeBackupTime(at, now).replace('Last backup: ', '');
}
