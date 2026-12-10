/** What support needs to reproduce a problem. Nothing here is secret: no password, token or collection data. */
export interface SupportDiagnostics {
  appVersion: string;
  platform: string;
  osVersion: string;
  /** The signed-in account's id, or undefined when signed out. */
  userId?: string;
}

export const SUPPORT_MESSAGE_MIN = 10;
export const SUPPORT_MESSAGE_MAX = 4000;

/** The details sent with a message, so support can find the problem without asking for them. */
export function formatDiagnostics(info: SupportDiagnostics): string {
  return [
    `App version: ${info.appVersion}`,
    `Platform: ${info.platform}`,
    `OS version: ${info.osVersion}`,
    `User ID: ${info.userId ?? 'not signed in'}`,
  ].join('\n');
}

/** The reference people quote when they write again: RG-1042. The server returns the number. */
export function ticketRef(ticketNo: number): string {
  return `RG-${ticketNo}`;
}

/** "ios" becomes "iOS", "android" becomes "Android"; anything else is shown as it is. */
export function platformLabel(os: string): string {
  if (os === 'ios') return 'iOS';
  if (os === 'android') return 'Android';
  return os;
}

export function isPlausibleEmail(value: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.trim()) && value.trim().length <= 254;
}

export interface SupportFormErrors {
  message?: string;
  email?: string;
}

/** What is wrong with the form, field by field. Empty when it can be sent. */
export function validateSupportForm(message: string, replyEmail: string): SupportFormErrors {
  const errors: SupportFormErrors = {};
  const length = message.trim().length;
  if (length < SUPPORT_MESSAGE_MIN) errors.message = 'Write a little more so we can help.';
  else if (length > SUPPORT_MESSAGE_MAX) errors.message = 'That is too long. Please keep it under 4,000 characters.';
  if (!isPlausibleEmail(replyEmail)) errors.email = 'Enter an email address we can reply to.';
  return errors;
}
