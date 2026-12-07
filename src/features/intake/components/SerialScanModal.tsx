import { Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/core/theme';

import { SerialScanner, type ScanMode } from './SerialScanner';

interface SerialScanModalProps {
  visible: boolean;
  onScan: (serialNumber: string) => void;
  onClose: () => void;
  hint?: string;
  /** True while the lookup after a scan is still running. */
  busy?: boolean;
  /** Limits the camera to barcodes or to QR codes. Omitted, it reads both. */
  mode?: ScanMode;
}

/** Full-screen serial scanner that returns the barcode to the form without leaving it. */
export function SerialScanModal({ visible, onScan, onClose, hint, busy = false, mode }: SerialScanModalProps) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <ThemedView style={styles.fill}>
        <SafeAreaView style={styles.fill} edges={['top']}>
          <View style={styles.header}>
            <HeaderTextButton label="Cancel" onPress={onClose} />
          </View>
          {/* Mounted only while visible so the camera is released as soon as the modal closes. */}
          {visible ? <SerialScanner onScan={onScan} onManual={onClose} hint={hint} busy={busy} mode={mode} /> : null}
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { padding: Spacing.three, alignItems: 'flex-start' },
});
