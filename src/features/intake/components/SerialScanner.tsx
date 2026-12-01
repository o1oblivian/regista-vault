import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useRef } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { Radius, Spacing, useTheme } from '@/core/theme';

const BARCODE_TYPES = ['code128', 'code39', 'code93', 'qr', 'ean13', 'ean8', 'upc_a', 'upc_e', 'datamatrix', 'pdf417'] as const;

interface SerialScannerProps {
  /** Called once with the trimmed barcode text. */
  onScan: (serialNumber: string) => void;
  /** Called when the person prefers to type the serial. */
  onManual: () => void;
  /** What to tell the person to point at. */
  hint?: string;
}

/** Live camera that reads the barcode or QR code on a serial plate. */
export function SerialScanner({ onScan, onManual, hint = 'Point at the barcode or QR code on the plate' }: SerialScannerProps) {
  const colors = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const hasScanned = useRef(false);

  const handleScan = ({ data }: BarcodeScanningResult) => {
    const serialNumber = data.trim();
    if (hasScanned.current || serialNumber === '') return;
    hasScanned.current = true;
    onScan(serialNumber);
  };

  if (!permission) {
    return <ActivityIndicator style={styles.fill} color={colors.accent} />;
  }

  if (!permission.granted) {
    return (
      <View style={[styles.fill, styles.centered, { backgroundColor: colors.background }]}>
        <Text style={[styles.message, { color: colors.text }]}>
          Regista needs the camera to read serial barcodes.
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
        barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
        onBarcodeScanned={handleScan}
      />
      <View style={styles.overlay} pointerEvents="box-none">
        <View style={[styles.frame, { borderColor: colors.accent }]} />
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
  hint: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
  manual: { position: 'absolute', bottom: Spacing.five },
});
