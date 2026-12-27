import { useSQLiteContext } from 'expo-sqlite';
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Modal, StyleSheet, View } from 'react-native';

import { useTheme } from '@/core/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { errorMessage } from '@/lib/errorMessage';
import { paywallErrorMessage } from '@/services/purchases/paywallCopy';
import { hostedPaywallAvailable, hostedPaywallUi } from '@/services/purchases/paywallService';
import {
  fetchCurrentOffering,
  refreshCustomerInfo,
  syncSubscription,
  type CurrentOffering,
  type CustomerInfo,
} from '@/services/purchases/purchasesService';

interface RevenueCatPaywallModalProps {
  visible: boolean;
  /** Called when the paywall closes, by its own close button or the system back gesture. */
  onDismiss: () => void;
  /**
   * Called when the hosted paywall cannot be presented (module missing, no current/default offering, or a load
   * failure) so the caller can show its own plan screen instead. Falls back to `onDismiss` when not supplied.
   */
  onUnavailable?: () => void;
}

interface PaywallBoundaryProps {
  onError: () => void;
  children: ReactNode;
}

/** Turns a render failure inside the hosted paywall into the caller's fallback instead of a blank screen. */
class PaywallBoundary extends Component<PaywallBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('Could not show the hosted paywall', error);
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * RevenueCat's hosted paywall for the current/default (`Untitled Flow`) offering. Copy, layout and offers live in
 * the RevenueCat dashboard, so this component holds none of its own. A purchase or restore refreshes customer info,
 * syncs the non-destructive local bridge, and only then closes the paywall. If the hosted paywall cannot be shown,
 * `onUnavailable` lets the caller open its own plan screen/restore fallback instead of stranding the person.
 */
export function RevenueCatPaywallModal({ visible, onDismiss, onUnavailable }: RevenueCatPaywallModalProps) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { status, user } = useAuth();
  const ownerId = status === 'signedIn' && user ? user.id : '';
  const available = visible && hostedPaywallAvailable();
  const ui = available ? hostedPaywallUi() : null;
  // Undefined while the current/default offering is read; null is never rendered, it sends the caller to fallback.
  const [offering, setOffering] = useState<CurrentOffering | null | undefined>(undefined);
  const [syncing, setSyncing] = useState(false);
  const reported = useRef(false);
  const finishing = useRef(false);

  const reportUnavailable = useCallback(() => {
    if (reported.current) return;
    reported.current = true;
    if (onUnavailable) onUnavailable();
    else onDismiss();
  }, [onUnavailable, onDismiss]);

  useEffect(() => {
    if (!available) return;
    let cancelled = false;
    void fetchCurrentOffering().then((next) => {
      if (cancelled) return;
      if (next === null || next.availablePackages.length === 0) {
        reportUnavailable();
        return;
      }
      setOffering(next);
    });
    return () => {
      cancelled = true;
    };
  }, [available, reportUnavailable]);

  if (!visible || !ui) return null;
  const Paywall = ui.default.Paywall;

  const dismiss = () => {
    setOffering(undefined);
    reported.current = false;
    finishing.current = false;
    setSyncing(false);
    onDismiss();
  };

  const complete = async (callbackInfo: CustomerInfo) => {
    if (finishing.current) return;
    finishing.current = true;
    setSyncing(true);
    try {
      const fresh = await refreshCustomerInfo();
      if (ownerId !== '') await syncSubscription(db, ownerId, fresh ?? callbackInfo);
      dismiss();
    } catch (error) {
      finishing.current = false;
      setSyncing(false);
      Alert.alert('Could not save your plan', errorMessage(error));
    }
  };

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={dismiss}>
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        {offering === undefined ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.text} />
          </View>
        ) : (
          <PaywallBoundary onError={reportUnavailable}>
            <Paywall
              style={styles.paywall}
              options={{ offering, displayCloseButton: true }}
              onPurchaseCompleted={({ customerInfo }) => void complete(customerInfo)}
              onRestoreCompleted={({ customerInfo }) => void complete(customerInfo)}
              onPurchaseError={({ error }) => Alert.alert('Could not complete the purchase', paywallErrorMessage(error))}
              onRestoreError={({ error }) => Alert.alert('Could not restore purchases', paywallErrorMessage(error))}
              onDismiss={dismiss}
            />
          </PaywallBoundary>
        )}
        {syncing ? (
          <View style={styles.syncing} pointerEvents="auto">
            <ActivityIndicator color={colors.text} />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  paywall: { flex: 1 },
  syncing: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
});
