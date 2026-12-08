import { Modal, StyleSheet, View } from 'react-native';

import { SerialScanner, type ScanMode } from './SerialScanner';

interface SerialScanModalProps {
  visible: boolean;
  onScan: (serialNumber: string) => void;
  /** Dismisses the camera and stays on the current screen. */
  onClose: () => void;
  /** Types the item instead of scanning. Defaults to closing the camera. */
  onManual?: (suggestedName?: string) => void;
  hint?: string;
  /** True while the lookup after a scan is still running. */
  busy?: boolean;
  /** Which reader opens first. Omitted, it reads a serial label (barcodes and QR together). */
  mode?: ScanMode;
}

/** Full-screen serial scanner that returns the code to the caller without leaving that screen. */
export function SerialScanModal({ visible, onScan, onClose, onManual, hint, busy = false, mode }: SerialScanModalProps) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={styles.fill}>
        {/* Mounted only while visible so the camera is released as soon as the modal closes. */}
        {visible ? (
          <SerialScanner onScan={onScan} onManual={onManual ?? onClose} onCancel={onClose} hint={hint} busy={busy} mode={mode} />
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000000' },
});
