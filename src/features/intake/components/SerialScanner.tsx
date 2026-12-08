import { CameraView, useCameraPermissions, type BarcodeScanningResult, type BarcodeType } from 'expo-camera';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { ScanSweep } from '@/components/ScanSweep';
import { ViewfinderCorners } from '@/components/ViewfinderCorners';
import { LABEL_FONT, Spacing } from '@/core/theme';
import { ocrLabelIsUseful } from '@/features/catalog/online/qrPayload';
import { deviceRecognizer } from '@/features/capture/extract/extractFromImage';
import { labelImage } from '@/features/capture/vision/labelImage';
import { suggestItemName } from '@/features/capture/vision/suggestCategory';

const LINEAR_TYPES: BarcodeType[] = ['codabar', 'code128', 'code39', 'code93', 'ean13', 'ean8', 'itf14', 'upc_a', 'upc_e'];
const QR_TYPES: BarcodeType[] = ['qr'];
const MASK = 'rgba(0,0,0,0.46)';
const PILL = 'rgba(28,28,30,0.88)';
const ON_CAMERA = '#FFFFFF';
const RED = '#FF3B3F';
/** A thin glowing line, as a share of the frame height. */
const SCAN_BEAM = 0.07;

export type ScanMode = 'barcode' | 'qr' | 'label';

type Reader = 'barcode' | 'ocr';

const READERS: readonly { id: Reader; label: string; ios: 'barcode' | 'text.viewfinder'; android: 'barcode' | 'text_fields' }[] = [
  { id: 'barcode', label: 'Barcode', ios: 'barcode', android: 'barcode' },
  { id: 'ocr', label: 'OCR', ios: 'text.viewfinder', android: 'text_fields' },
];

function readerFor(mode?: ScanMode): Reader {
  return mode === 'label' ? 'ocr' : 'barcode';
}

function typesFor(reader: Reader): BarcodeType[] {
  if (reader === 'ocr') return [...LINEAR_TYPES, ...QR_TYPES, 'aztec', 'datamatrix', 'pdf417'];
  return [...LINEAR_TYPES, ...QR_TYPES];
}

interface SerialScannerProps {
  /** Called once with the trimmed barcode text. */
  onScan: (serialNumber: string) => void;
  /** Opens the item form so the details can be typed. A name already read from the camera is passed through. */
  onManual: (suggestedName?: string) => void;
  /** Closes the scanner. Drawn over the camera so it stays readable on a bright feed. */
  onCancel: () => void;
  /** Kept for callers. The viewfinder does not print an aiming or searching line. */
  hint?: string;
  /** True while product details are being fetched. The beam pauses; no status line is shown. */
  busy?: boolean;
  /** Which reader opens first. `label` opens on OCR. Anything else opens on Barcode, which also reads QR. */
  mode?: ScanMode;
}

/** Live camera with a thin viewfinder. A code is read in the background, and a recognised item is named under it. */
export function SerialScanner({ onScan, onManual, onCancel, mode: initialMode = 'barcode', busy = false }: SerialScannerProps) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const cameraRef = useRef<CameraView>(null);
  const recognize = useRef(deviceRecognizer());
  const onScanRef = useRef(onScan);
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);
  const [permission, requestPermission] = useCameraPermissions();
  const [reader, setReader] = useState<Reader>(readerFor(initialMode));
  const [torch, setTorch] = useState(false);
  const [itemName, setItemName] = useState<string | null>(null);
  const hasScanned = useRef(false);
  const [locked, setLocked] = useState(false);
  const torchAvailable = Platform.OS === 'ios' || Platform.OS === 'android';
  const frame = Math.round(Math.min(screenWidth * 0.72, 320));

  useEffect(() => {
    if (!permission?.granted || locked || busy) return;
    let stopped = false;
    let running = false;
    const look = async () => {
      if (stopped || running) return;
      running = true;
      try {
        // A quiet, small frame. Failure here must leave the barcode reader running.
        const shot = await cameraRef.current?.takePictureAsync({ quality: 0.2, shutterSound: false, skipProcessing: true });
        if (stopped || !shot?.uri || hasScanned.current) return;
        if (reader === 'ocr' && recognize.current) {
          try {
            const text = (await recognize.current(shot.uri)).trim();
            if (!stopped && !hasScanned.current && ocrLabelIsUseful(text)) {
              hasScanned.current = true;
              setLocked(true);
              onScanRef.current(text);
              return;
            }
          } catch {
            // A frame the reader cannot parse still leaves the barcode path running.
          }
        }
        if (stopped || hasScanned.current) return;
        const name = suggestItemName(await labelImage(shot.uri));
        if (!stopped && name) setItemName(name);
      } catch {
        // The preview can refuse a still while it is scanning. The next pass tries again.
      } finally {
        running = false;
      }
    };
    const kick = setTimeout(() => void look(), 1200);
    const timer = setInterval(() => void look(), 4000);
    return () => {
      stopped = true;
      clearTimeout(kick);
      clearInterval(timer);
    };
  }, [permission?.granted, locked, busy, reader]);

  const handleScan = ({ data }: BarcodeScanningResult) => {
    const serialNumber = data.trim();
    // The camera repeats the same code across frames. The ref stops the second call
    // before React re-renders; clearing the callback then stops the camera itself.
    if (hasScanned.current || serialNumber === '') return;
    hasScanned.current = true;
    setLocked(true);
    onScanRef.current(serialNumber);
  };

  return (
    <View style={styles.fill}>
      {permission?.granted ? (
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing="back"
          animateShutter={false}
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: typesFor(reader) }}
          onBarcodeScanned={locked ? undefined : handleScan}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#000000' }]} />
      )}

      {permission?.granted ? (
        <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
          <View pointerEvents="none" style={styles.maskFlex} />
          <View pointerEvents="none" style={[styles.frameRow, { height: frame }]}>
            <View style={styles.maskSide} />
            <View style={[styles.window, { width: frame, height: frame }]}>
              <View style={styles.windowClip}>
                <ScanSweep active={!locked && !busy} color={RED} bandFraction={SCAN_BEAM} />
              </View>
              <ViewfinderCorners color={RED} arm={22} thickness={2} />
              <ViewfinderCorners color={ON_CAMERA} inset={7} arm={13} thickness={1} />
              <EdgeMarks />
            </View>
            <View style={styles.maskSide} />
          </View>
          <View pointerEvents="box-none" style={[styles.maskFlex, styles.dock, { paddingBottom: Math.max(insets.bottom, Spacing.three) }]}>
            <View accessibilityRole="tablist" style={styles.modes}>
              {READERS.map((option, index) => {
                const selected = option.id === reader;
                return (
                  <View key={option.id} style={styles.modeSlot}>
                    {index > 0 ? <View style={styles.modeRule} /> : null}
                    <Pressable
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                      accessibilityLabel={option.id === 'ocr' ? 'Read the item' : 'Barcode'}
                      onPress={() => setReader(option.id)}
                      style={styles.mode}>
                      <SymbolView
                        name={{ ios: option.ios, android: option.android }}
                        tintColor={ON_CAMERA}
                        size={15}
                        style={{ opacity: selected ? 1 : 0.55 }}
                      />
                      <Text style={[styles.modeLabel, { opacity: selected ? 1 : 0.55 }]}>{option.label}</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
            <View style={styles.dockGap} />
            {itemName ? (
              <View accessibilityLiveRegion="polite" style={styles.namePill}>
                <Text numberOfLines={1} style={styles.nameText}>
                  {itemName}
                </Text>
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Enter manually"
              hitSlop={12}
              onPress={() => onManual(itemName ?? undefined)}
              style={styles.manual}>
              <Text style={styles.manualLabel}>Enter manually</Text>
            </Pressable>
          </View>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <ViewfinderCorners color={RED} inset={14} arm={20} thickness={2} />
          </View>
        </View>
      ) : null}

      <SafeAreaView
        edges={['top']}
        pointerEvents="box-none"
        style={permission?.granted ? styles.topChrome : styles.fill}>
        <View style={styles.topBar} pointerEvents="box-none">
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel" hitSlop={10} onPress={onCancel} style={styles.chromeButton}>
            <Text style={styles.chromeLabel}>Cancel</Text>
          </Pressable>
          {torchAvailable && permission?.granted ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={torch ? 'Turn flash off' : 'Turn flash on'}
              accessibilityState={{ selected: torch }}
              hitSlop={10}
              onPress={() => setTorch((on) => !on)}
              style={styles.chromeButton}>
              <SymbolView
                name={{ ios: torch ? 'bolt.fill' : 'bolt.slash.fill', android: torch ? 'flash_on' : 'flash_off' }}
                tintColor={ON_CAMERA}
                size={18}
              />
            </Pressable>
          ) : (
            <View style={styles.torchSpacer} />
          )}
        </View>

        {!permission ? (
          <View style={styles.centered}>
            <ActivityIndicator color={RED} />
          </View>
        ) : !permission.granted ? (
          <View style={[styles.centered, styles.permission]}>
            <Text style={styles.permissionText}>Regista needs the camera to read barcodes and QR codes.</Text>
            <PrimaryButton
              label={permission.canAskAgain ? 'Allow camera' : 'Open Settings'}
              onPress={permission.canAskAgain ? () => void requestPermission() : () => void Linking.openSettings()}
            />
            <Pressable accessibilityRole="button" accessibilityLabel="Enter manually" onPress={() => onManual()} style={styles.manualOutline}>
              <Text style={styles.chromeLabel}>Enter manually</Text>
            </Pressable>
          </View>
        ) : null}
      </SafeAreaView>
    </View>
  );
}

/** Small white crosses on the middle of each side of the scan window. */
function EdgeMarks() {
  return (
    <>
      {(['markTop', 'markRight', 'markBottom', 'markLeft'] as const).map((edge) => (
        <View key={edge} pointerEvents="none" style={[styles.mark, styles[edge]]}>
          <View style={styles.markAcross} />
          <View style={styles.markDown} />
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 40,
    paddingTop: Spacing.one,
  },
  chromeButton: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chromeLabel: {
    color: ON_CAMERA,
    fontSize: 16,
    fontWeight: '600',
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  topChrome: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2 },
  torchSpacer: { width: 44 },
  maskFlex: { flex: 1, backgroundColor: MASK },
  frameRow: { flexDirection: 'row' },
  maskSide: { flex: 1, backgroundColor: MASK },
  window: { backgroundColor: 'transparent' },
  windowClip: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  mark: { position: 'absolute', width: 12, height: 12, alignItems: 'center', justifyContent: 'center' },
  markTop: { top: -6, left: '50%', marginLeft: -6 },
  markBottom: { bottom: -6, left: '50%', marginLeft: -6 },
  markLeft: { left: -6, top: '50%', marginTop: -6 },
  markRight: { right: -6, top: '50%', marginTop: -6 },
  markAcross: { position: 'absolute', width: 12, height: 1, backgroundColor: ON_CAMERA },
  markDown: { position: 'absolute', width: 1, height: 12, backgroundColor: ON_CAMERA },
  dock: { alignItems: 'center', paddingTop: Spacing.four },
  modes: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PILL,
    borderRadius: 24,
    paddingHorizontal: Spacing.one,
  },
  modeSlot: { flexDirection: 'row', alignItems: 'center' },
  modeRule: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', marginVertical: 10, backgroundColor: 'rgba(255,255,255,0.35)' },
  mode: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: Spacing.three,
  },
  modeLabel: { color: ON_CAMERA, fontSize: 15, fontWeight: '600' },
  dockGap: { flex: 1 },
  namePill: {
    maxWidth: '86%',
    backgroundColor: PILL,
    borderRadius: 22,
    paddingHorizontal: Spacing.four,
    paddingVertical: 10,
    marginBottom: Spacing.two,
  },
  nameText: {
    color: ON_CAMERA,
    fontFamily: LABEL_FONT,
    fontSize: 13,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  manual: { minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.three },
  manualLabel: {
    color: ON_CAMERA,
    fontSize: 15,
    fontWeight: '600',
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  permission: { padding: Spacing.four, gap: Spacing.three },
  permissionText: { color: ON_CAMERA, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  manualOutline: {
    minHeight: 52,
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: ON_CAMERA,
  },
});
