import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { inviteCode } from '@/features/household/inviteMessage';

/** `https://…/invite?code=&role=` opens the same screen as a code typed in Settings. */
export default function InviteLinkScreen() {
  const params = useLocalSearchParams<{ code?: string; role?: string }>();
  const code = inviteCode(Array.isArray(params.code) ? params.code[0] : params.code);
  const role = (Array.isArray(params.role) ? params.role[0] : params.role) === 'technician' ? 'technician' : 'partner';

  useEffect(() => {
    router.replace({ pathname: '/join', params: { code, role } });
  }, [code, role]);

  return null;
}
