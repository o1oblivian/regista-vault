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

/** New invites are 12 digits. A 6-digit code already shared still joins until that invite expires. */
export const INVITE_CODE_LENGTH = 12;
export const LEGACY_INVITE_CODE_LENGTH = 6;

/** Digits typed so far, capped at a full new invite code. */
export function inviteCodeDraft(value: string | null | undefined): string {
  return (value ?? '').replace(/\D/g, '').slice(0, INVITE_CODE_LENGTH);
}

/** The invite code inside a link or a typed field, or an empty string when it is not a 6- or 12-digit code. */
export function inviteCode(value: string | null | undefined): string {
  const digits = (value ?? '').replace(/\D/g, '');
  return digits.length === INVITE_CODE_LENGTH || digits.length === LEGACY_INVITE_CODE_LENGTH ? digits : '';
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

/** What this role can do, in the words under their name. A role label alone does not say that. */
export function roleCapability(role: string): string {
  if (role === 'owner') return 'Pays for the plan. Can invite while a seat is open.';
  if (role === 'technician') return "Can use this crew's records. Cannot buy or invite.";
  return "Can use this household's items. Cannot buy or invite.";
}

/** The words the screen adds for the signed-in phone. They are never stored on the member. */
const THIS_DEVICE = 'this device';

/**
 * A device name worth keeping. The placeholder "This device" is not one: the screen adds that itself for the
 * signed-in account, so saving it would show the same words on every phone.
 */
export function savedDeviceName(value: string | null | undefined): string {
  const trimmed = (value ?? '').trim();
  if (trimmed === '' || trimmed.toLowerCase() === THIS_DEVICE) return '';
  return trimmed.slice(0, 80);
}

export interface MemberLine {
  userId: string;
  role: string;
  displayName: string;
  deviceName: string;
  email: string;
}

/**
 * How one member is named in Settings. A saved name is the title and the role sits underneath. With no name,
 * the title is the role and the account email, such as "Owner · path102@yahoo.com". "This device" is added
 * only on the row for the account that is signed in on this phone.
 */
export function memberLine(member: MemberLine, currentUserId: string): { title: string; subtitle?: string } {
  const role = memberRoleLabel(member.role);
  const name = member.displayName.trim();
  const email = member.email.trim();
  const device = savedDeviceName(member.deviceName);
  const here = member.userId === currentUserId ? 'This device' : '';
  const capability = roleCapability(member.role);
  if (name === '') {
    const where = [device, here].filter((part) => part !== '').join(' · ');
    return { title: email ? `${role} · ${email}` : role, subtitle: [where, capability].filter((part) => part !== '').join('\n') };
  }
  const where = [role, device, here].filter((part) => part !== '').join(' · ');
  return { title: name, subtitle: `${where}\n${capability}` };
}
