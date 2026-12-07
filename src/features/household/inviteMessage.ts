/** Google Play listing for this app. */
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.regista.vault';

/** Used when a numeric App Store id has not been configured. */
export const APP_STORE_SEARCH_URL = 'https://apps.apple.com/search?term=Regista';

/**
 * Public page that messaging apps can open. Override with `EXPO_PUBLIC_INVITE_ORIGIN` when this file is hosted
 * somewhere else. The page is `public/invite.html`.
 */
export const DEFAULT_INVITE_ORIGIN = 'https://regista.app';

export type InviteRole = 'partner' | 'technician';

/** Seats still open on a plan. The owner already counts as one. */
export function seatsOpen(maxLinked: number, seatsUsed: number): number {
  return Math.max(0, maxLinked - seatsUsed);
}

/** App Store page for a numeric Apple id, otherwise the Regista search on the App Store. */
export function appStoreUrl(appleId?: string): string {
  return appleId && /^\d+$/.test(appleId) ? `https://apps.apple.com/app/id${appleId}` : APP_STORE_SEARCH_URL;
}

/** The 6-digit code inside a link or a typed field, or an empty string when there are not 6 digits. */
export function inviteCode(value: string | null | undefined): string {
  const digits = (value ?? '').replace(/\D/g, '').slice(0, 6);
  return digits.length === 6 ? digits : '';
}

/** Opens Regista on a phone that already has it, with the code filled in. */
export function joinAppUrl(code: string, role: InviteRole): string {
  return `regista://join?code=${code}&role=${role}`;
}

/** An https origin, or the public Regista host when nothing usable was configured. */
export function resolveInviteOrigin(explicit?: string): string {
  const trimmed = explicit?.trim().replace(/\/$/, '');
  if (trimmed && /^https:\/\//i.test(trimmed)) return trimmed;
  return DEFAULT_INVITE_ORIGIN;
}

/**
 * The link that goes in a message. Messaging apps turn an https URL into a tap target; a `regista://` scheme
 * on its own often stays plain text.
 */
export function inviteWebUrl(code: string, role: InviteRole, origin?: string): string {
  const params = new URLSearchParams({ code, role });
  return `${resolveInviteOrigin(origin)}/invite.html?${params.toString()}`;
}

/** Pulls a crew or household invite out of an https page link or a `regista://` open. */
export function parseInviteLink(url: string): { code: string; role: InviteRole } | null {
  const normalized = url.trim().replace(/^regista:\/\//i, 'https://regista.app/');
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return null;
  }
  const path = parsed.pathname.replace(/\.html$/i, '').replace(/\/$/, '');
  if (!path.endsWith('/invite') && !path.endsWith('/join')) return null;
  const code = inviteCode(parsed.searchParams.get('code'));
  if (!code) return null;
  const role = parsed.searchParams.get('role') === 'technician' ? 'technician' : 'partner';
  return { code, role };
}

/** True when the server has no invite redeem function yet. A real refusal (full, unknown code) is not this. */
export function redemptionIsInactive(message: string): boolean {
  return /could not find the function/i.test(message) || /schema cache/i.test(message);
}

/**
 * The text handed to the share sheet. The https link is on its own line so a chat app can open it.
 * The store lines are the fallback when Regista is not installed.
 */
export function inviteShareMessage(
  code: string,
  role: InviteRole,
  options?: { origin?: string; appleId?: string },
): string {
  const intro = role === 'technician' ? 'Join my crew on Regista.' : 'Join my Regista household.';
  return [
    intro,
    `Code: ${code}`,
    '',
    inviteWebUrl(code, role, options?.origin),
    '',
    'If the app is not installed:',
    `App Store: ${appStoreUrl(options?.appleId)}`,
    `Google Play: ${PLAY_STORE_URL}`,
  ].join('\n');
}

export function memberRoleLabel(role: string): string {
  if (role === 'owner') return 'Owner';
  if (role === 'technician') return 'Technician';
  return 'Partner';
}
