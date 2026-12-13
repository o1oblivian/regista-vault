import type { InviteRole } from '@/features/household/inviteMessage';

/** Arguments for `create_household_invite`. The workspace is the one this phone is syncing, not the oldest one. */
export function inviteRpcArgs(code: string, role: InviteRole, workspaceId: string) {
  return { p_code: code, p_role: role, p_workspace_id: workspaceId };
}
