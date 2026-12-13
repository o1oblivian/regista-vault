import { useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';

import { deviceRecognizer } from '@/features/capture/extract/extractFromImage';

import type { ScanRouteKind } from '../scannedCode';
import { PlateReader, recognizePlate, type PlateReaderStatus } from './PlateReader';
import { SerialScanner } from './SerialScanner';

interface SerialScanModalProps {
  visible: boolean;
  /**
   * A code was read. With `readLabel`, `label` is the text read from the printed label in the same scan, when
   * the device can read text, and `labelProblem` says in plain words why a label gave nothing usable. A caller
   * that ignores both gets the same code it always did.
   */
  onScan: (code: string, label?: string, labelProblem?: string, symbol?: ScanRouteKind, companionUrl?: string) => void;
  /** Dismisses the camera and stays on the current screen. */
  onClose: () => void;
  /** Types the item instead of scanning. Defaults to closing the camera. */
  onManual?: (suggestedName?: string) => void;
  hint?: string;
  /** True while the lookup after a scan is still running. */
  busy?: boolean;
  /**
   * Reads the printed label in the same scan as the code, for callers that fill an item from it. Where the
   * device cannot read text, or nothing readable is on the label, the code alone is returned at once.
   */
  readLabel?: boolean;
  /**
   * Reads the printed number in the frame. On a phone with no built-in text reader, a page on the phone does the
   * reading. The scanner that starts an item does not set this.
   */
  readPlate?: boolean;
  /**
   * For a scan after one particular number (a pin on Model or Serial). A code or label without it does not end the
   * scan; the camera keeps looking and says what it still needs.
   */
  isWanted?: (code: string, label: string) => boolean;
  /** What `isWanted` is after, in the words shown to the person: `serial number`. */
  wantedName?: string;
}

/** Full-screen scanner that returns the code, and optionally the label text, without leaving that screen. */
export function SerialScanModal({
  visible,
  onScan,
  onClose,
  onManual,
  hint,
  busy = false,
  readLabel = false,
  readPlate = false,
  isWanted,
  wantedName,
}: SerialScanModalProps) {
  const [nativeReader] = useState(() => deviceRecognizer());
  const [plateStatus, setPlateStatus] = useState<PlateReaderStatus>('starting');
  const webReader = readPlate && nativeReader === null;
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={styles.fill}>
        {/* Mounted only while visible so the camera is released as soon as the modal closes. */}
        {visible && webReader ? <PlateReader onStatus={setPlateStatus} /> : null}
        {visible ? (
          <SerialScanner
            onScan={onScan}
            onManual={onManual ?? onClose}
            onCancel={onClose}
            hint={hint}
            busy={busy}
            withLabel={readLabel || readPlate}
            readPlate={readPlate}
            isWanted={isWanted}
            wantedName={wantedName}
            recognizeText={webReader ? recognizePlate : null}
            plateStatus={webReader ? plateStatus : undefined}
          />
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000000' },
});
