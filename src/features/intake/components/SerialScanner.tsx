import { CameraView, useCameraPermissions, type BarcodeScanningResult, type BarcodeType } from 'expo-camera';
import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { Radius, Spacing, useTheme } from '@/core/theme';

const LINEAR_TYPES: BarcodeType[] = ['codabar', 'code128', 'code39', 'code93', 'ean13', 'ean8', 'itf14', 'upc_a', 'upc_e'];
const QR_TYPES: BarcodeType[] = ['qr'];

export type ScanMode = 'barcode' | 'qr';

function typesFor(mode?: ScanMode): BarcodeType[] {
  if (mode === 'qr') return QR_TYPES;
  if (mode === 'barcode') return LINEAR_TYPES;
  return [...LINEAR_TYPES, ...QR_TYPES, 'aztec', 'datamatrix', 'pdf417'];
}

interface SerialScannerProps {
  /** Called once with the trimmed barcode text. */
  onScan: (serialNumber: string) => void;
  /** Called when the person prefers to type the serial. */
  onManual: () => void;
  /** What to tell the person to point at. */
  hint?: string;
  /** True while product details are being fetched, so the camera shows a spinner. */
  busy?: boolean;
  /** Limits the camera to barcodes or to QR codes. Omitted, it reads both. */
  mode?: ScanMode;
}

/** Live camera that reads a barcode or a QR code. */
export function SerialScanner({ onScan, onManual, hint = 'Point at the barcode or QR code', mode, busy = false }: SerialScannerProps) {
  const colors = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const hasScanned = useRef(false);
  const [locked, setLocked] = useState(false);

  const handleScan = ({ data }: BarcodeScanningResult) => {
    const serialNumber = data.trim();
    // The camera repeats the same code across frames. The ref stops the second call
    // before React re-renders; clearing the callback then stops the camera itself.
    if (hasScanned.current || serialNumber === '') return;
    hasScanned.current = true;
    setLocked(true);
    onScan(serialNumber);
  };

  if (!permission) {
    return <ActivityIndicator style={styles.fill} color={colors.accent} />;
  }

  if (!permission.granted) {
    return (
      <View style={[styles.fill, styles.centered, { backgroundColor: colors.background }]}>
        <Text style={[styles.message, { color: colors.text }]}>
          Regista needs the camera to read barcodes and QR codes.
        </Text>
        <PrimaryButton
          label={permission.canAskAgain ? 'Allow camera' : 'Open Settings'}
          onPress={permission.canAskAgain ? () => void requestPermission() : () => void Linking.openSettings()}
        />
        <PrimaryButton label="Enter manually" variant="secondary" onPress={onManual} />
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      <CameraView
        style={styles.fill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: typesFor(mode) }}
        onBarcodeScanned={locked ? undefined : handleScan}
      />
      <View style={styles.overlay} pointerEvents="box-none">
        <View style={[mode === 'qr' ? styles.qrFrame : styles.frame, { borderColor: colors.accent }]} />
        {busy ? <ActivityIndicator color={colors.onMedia} /> : null}
        <Text style={[styles.hint, { color: colors.onMedia }]}>{hint}</Text>
        <PrimaryButton
          label="Enter manually"
          variant="secondary"
          onPress={onManual}
          style={[styles.manual, { backgroundColor: colors.mediaOverlay }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center', padding: Spacing.four, gap: Spacing.three },
  message: { fontSize: 16, textAlign: 'center' },
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  frame: { width: '78%', height: 140, borderRadius: Radius.card, borderWidth: 2 },
  qrFrame: { width: '72%', aspectRatio: 1, borderRadius: Radius.card, borderWidth: 2 },
  hint: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
  manual: { position: 'absolute', bottom: Spacing.five },
});
