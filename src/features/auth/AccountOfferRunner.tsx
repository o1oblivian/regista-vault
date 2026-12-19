import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { useAccountOfferSeen, useOwnAssets } from '@/db/hooks';
import { setAccountOfferSeen } from '@/db/repositories/preferences';

import { AccountOfferSheet } from './AccountOfferSheet';
import { useAuth } from './AuthContext';
import { shouldOfferAccount } from './accountOffer';

/** Watches the vault and shows the soft account sheet once after a guest's first real item is saved. */
export function AccountOfferRunner() {
  const db = useSQLiteContext();
  const { status } = useAuth();
  const { data: assets } = useOwnAssets();
  const { data: seen } = useAccountOfferSeen();
  const [open, setOpen] = useState(false);

  const shouldShow = shouldOfferAccount({
    authStatus: status,
    ownItemCount: assets?.length,
    alreadyOffered: seen,
  });

  useEffect(() => {
    if (!shouldShow || open) return;
    const timer = setTimeout(() => setOpen(true), 600);
    return () => clearTimeout(timer);
  }, [shouldShow, open]);

  const dismiss = () => {
    setOpen(false);
    void setAccountOfferSeen(db);
  };

  return <AccountOfferSheet visible={open} onDismiss={dismiss} />;
}
