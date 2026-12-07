import * as Linking from 'expo-linking';
import { router, usePathname, useRootNavigationState } from 'expo-router';
import { useEffect, useRef } from 'react';

import { parseInviteLink } from '@/features/household/inviteMessage';

/**
 * Sends an invite link that opened the app to the join screen. https page links and `regista://join` both
 * land here. A link that is already the join screen is left alone.
 */
export function InviteLinkListener() {
  const url = Linking.useURL();
  const path = usePathname();
  const navigation = useRootNavigationState();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!navigation?.key || !url || url === handled.current) return;
    const invite = parseInviteLink(url);
    if (!invite) return;
    handled.current = url;
    if (path === '/join') return;
    router.replace({ pathname: '/join', params: { code: invite.code, role: invite.role } });
  }, [navigation?.key, path, url]);

  return null;
}
