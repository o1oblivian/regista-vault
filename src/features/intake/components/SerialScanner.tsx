import { CameraView, scanFromURLAsync, useCameraPermissions, type BarcodeScanningResult, type BarcodeType } from 'expo-camera';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { ScanSweep } from '@/components/ScanSweep';
import { ViewfinderCorners } from '@/components/ViewfinderCorners';
import { LABEL_FONT, Spacing } from '@/core/theme';
import { labelHasIdentity, parseLabelText, trimLabelText } from '@/features/catalog/online/labelText';
import { isProductNumber, scanRouteKind, type ScanRouteKind } from '@/features/catalog/online/scannedCode';
import { findGtinInText } from '@/lib/identifiers';
import { deviceRecognizer, type RecognizeText } from '@/features/capture/extract/extractFromImage';
import { deviceLabeler, labelImage } from '@/features/capture/vision/labelImage';
import { suggestItemName } from '@/features/capture/vision/suggestCategory';
import {
  describeLabelRead,
  LABEL_UNAVAILABLE_NOTE,
  labelScanProblem,
  OCR_LIMIT_MS,
  readLabelWithRetry,
} from '@/features/intake/readLabel';
import { nextZoomStep, STALL_MS, stallHint, ZOOM_STEPS } from '@/features/intake/scannerHelp';
import { viewfinderCrop } from '@/features/intake/viewfinderCrop';
import { cropCapturedImage } from '@/features/media/capture';
import { withTimeout } from '@/lib/with-timeout';

const LINEAR_TYPES: BarcodeType[] = ['codabar', 'code128', 'code39', 'code93', 'ean13', 'ean8', 'itf14', 'upc_a', 'upc_e'];
const QR_TYPES: BarcodeType[] = ['qr'];
/** Dense 2D marks on serial plates and shipping labels. Read where the scan also reads the label. */
const PLATE_TYPES: BarcodeType[] = ['aztec', 'datamatrix', 'pdf417'];
const MASK = 'rgba(0,0,0,0.46)';
const PILL = 'rgba(28,28,30,0.88)';
const ON_CAMERA = '#FFFFFF';
const RED = '#FF3B3F';
/** A thin glowing line, as a share of the frame height. */
const SCAN_BEAM = 0.07;
/** Text on a label is small and fine. A heavily compressed still smears it, so this stays well above a thumbnail. */
const LABEL_STILL = { quality: 0.7, shutterSound: false } as const;
/** Gap between photo attempts while no code has been read. A photo interrupts the camera's focus, so it is rare. */
const LOOK_EVERY_MS = 4000;
/** How long the live preview gets to itself before full-size photos are tried as well. */
const STILL_AFTER_MS = 4000;
/** The code kinds a still is read for. Matches the live preview. */
const stillTypes = (withLabel: boolean): BarcodeType[] =>
  withLabel ? [...LINEAR_TYPES, ...QR_TYPES, ...PLATE_TYPES] : [...LINEAR_TYPES, ...QR_TYPES];

/** How long a QR that is only a web address waits for a barcode on the same pack. Short enough not to be felt. */
const LINK_GRACE_MS = 900;

/** True for a QR code whose content is a plain web address with no product number in it. */
function isWebLinkQr(type: string, code: string): boolean {
  return String(type).toLowerCase().includes('qr') && /^https?:\/\//i.test(code) && !isProductNumber(code);
}

/**
 * The scan window cut out of a still, for the text reader. The barcode reader keeps the whole photo: a code
 * can sit on the edge of the window. A crop that cannot be made returns the original.
 */
async function cropLabelStill(
  shot: { uri: string; width: number; height: number },
  screen: { width: number; height: number },
  frame: number
): Promise<string> {
  const crop = viewfinderCrop(shot, screen, frame);
  if (!crop) return shot.uri;
  try {
    const saved = await cropCapturedImage({ uri: shot.uri, width: shot.width, height: shot.height }, crop, LABEL_STILL.quality);
    return saved.uri;
  } catch (error) {
    console.log('[scan] label crop failed', error instanceof Error ? error.message : String(error));
    return shot.uri;
  }
}

/** The codes in one full-size photo, or none. The reader can fail or refuse; that is never an error for the scan. */
async function readCodesFromStill(uri: string, withLabel: boolean): Promise<{ data: string; type: string }[]> {
  try {
    const found = await withTimeout(() => scanFromURLAsync(uri, stillTypes(withLabel)), 'scan.still.codes', 4000);
    return found
      .map((item) => ({ data: item.data.trim(), type: String(item.type) }))
      .filter((item) => item.data !== '');
  } catch (error) {
    console.log('[scan] still code read failed', error instanceof Error ? error.message : String(error));
    return [];
  }
}

/** A 1D barcode on the same photo wins over a QR code, the same way the live preview prefers the bars. */
function pickStillCode(codes: readonly { data: string; type: string }[]): { data: string; type: string } | undefined {
  return (
    codes.find((item) => scanRouteKind(item.type, item.data) === 'linear' && isProductNumber(item.data)) ??
    codes.find((item) => isProductNumber(item.data)) ??
    codes[0]
  );
}

/** A web address on the same photo as the barcode. Used only when that barcode does not already finish the item. */
function companionUrl(codes: readonly { data: string }[], chosen: string): string | undefined {
  return codes.map((item) => item.data.trim()).find((data) => data !== chosen && /^https?:\/\//i.test(data));
}

interface SerialScannerProps {
  /**
   * Called once. `code` is the trimmed barcode or QR text, or empty when only the printed label could be read.
   * `label` is the text read from the label in the same scan, when `withLabel` is set and the device can read text.
   * `labelProblem` is a plain sentence for the person when `withLabel` is set and the label gave nothing usable:
   * why, and what to try. It is absent when the label was read.
   */
  onScan: (code: string, label?: string, labelProblem?: string, symbol?: ScanRouteKind, companionUrl?: string) => void;
  /** Opens the item form so the details can be typed. A name already read from the camera is passed through. */
  onManual: (suggestedName?: string) => void;
  /** Closes the scanner. Drawn over the camera so it stays readable on a bright feed. */
  onCancel: () => void;
  /** Shown at once when `readPlate` is set. Otherwise the viewfinder waits and then offers holding advice. */
  hint?: string;
  /** True while product details are being fetched. The beam pauses; no status line is shown. */
  busy?: boolean;
  /**
   * The scan is for one printed number. A phone with no built-in text reader uses `recognizeText`
   * and photographs the frame until that number is read. The barcode scanner that starts an item does not set this.
   */
  readPlate?: boolean;
  /** Text reader for `readPlate` when this phone has none of its own. */
  recognizeText?: RecognizeText | null;
  /** Whether the plate reader page is still downloading, ready, or could not start. */
  plateStatus?: 'starting' | 'ready' | 'failed';
  /**
   * Reads the printed label together with the code. The moment a code is read, the same frame is photographed
   * and its text read, so one scan returns both. A phone that cannot read text, or a label with no readable text,
   * returns the code alone with no delay worth noticing.
   */
  withLabel?: boolean;
}

/**
 * Live camera with a thin viewfinder, a zoom step for small codes and a plain hint if nothing is read for a
 * while. With `withLabel`, a code read also reads the label around it, and a label that carries a model, serial
 * or batch number is returned even when the code itself never reads.
 */
export function SerialScanner({
  onScan,
  onManual,
  onCancel,
  hint,
  busy = false,
  withLabel = false,
  readPlate = false,
  recognizeText = null,
  plateStatus,
}: SerialScannerProps) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const cameraRef = useRef<CameraView>(null);
  const [nativeReader] = useState(() => deviceRecognizer());
  const recognize = readPlate ? (recognizeText ?? nativeReader) : nativeReader;
  const [labeler] = useState(() => deviceLabeler());
  const onScanRef = useRef(onScan);
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);
  /** False once the scanner is closed or abandoned, so a label that finishes reading late changes nothing. */
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [zoomStep, setZoomStep] = useState(0);
  const [itemName, setItemName] = useState<string | null>(null);
  /** True once nothing has been read for `STALL_MS`. */
  const [stalled, setStalled] = useState(false);
  /** True once nothing has been read for `STILL_AFTER_MS`, when full-size photos start being tried. */
  const [struggling, setStruggling] = useState(false);
  const hasScanned = useRef(false);
  const [locked, setLocked] = useState(false);
  /** A code is in hand and its label is being read. */
  const [reading, setReading] = useState(false);
  const torchAvailable = Platform.OS === 'ios' || Platform.OS === 'android';
  const frame = Math.round(Math.min(screenWidth * 0.72, 320));
  const readsLabel = withLabel && recognize !== null;
  const showHelp = (readPlate || stalled) && !locked && !busy && !reading;
  const screen = { width: screenWidth, height: screenHeight };
  const help = readPlate && hint ? hint : stallHint(readsLabel);
  const plateOcrMs = 20_000;

  /** Closes out the scan exactly once: stops the camera callback and tells the caller. */
  const symbolRef = useRef<ScanRouteKind>('linear');
  const pendingUrl = useRef<string | undefined>(undefined);
  const finish = useCallback((code: string, label: string, labelProblem?: string, symbol?: ScanRouteKind, companion?: string) => {
    if (hasScanned.current) return;
    hasScanned.current = true;
    setLocked(true);
    onScanRef.current(code, label === '' ? undefined : label, labelProblem, symbol ?? symbolRef.current, companion ?? pendingUrl.current);
  }, []);

  // A person who has held a code in view for a while without a read is told how to hold it. Changing the zoom
  // starts the wait again.
  useEffect(() => {
    if (!permission?.granted || locked || busy) return;
    const timer = setTimeout(() => setStalled(true), STALL_MS);
    return () => clearTimeout(timer);
  }, [permission?.granted, locked, busy, zoomStep]);

  // The live preview reads codes from small, moving frames. A code that is small, dense, a little out of focus or
  // under glare can fail there and still read cleanly from one full-size photo. So once the preview has gone quiet
  // for a few seconds, a photo is taken and read for codes, and, where this device can read text, for the label. The
  // camera gets the frames to itself before that, since a photo interrupts focus.
  useEffect(() => {
    if (!permission?.granted || locked || busy) return;
    // The plate reader downloads once. Stills wait until it can actually read, so the first photo is not thrown away.
    if (readPlate && recognizeText && plateStatus !== 'ready') return;
    const timer = setTimeout(() => setStruggling(true), readPlate ? 800 : STILL_AFTER_MS);
    return () => clearTimeout(timer);
  }, [permission?.granted, locked, busy, zoomStep, readPlate, recognizeText, plateStatus]);

  useEffect(() => {
    if (!struggling || !permission?.granted || locked || busy) return;
    let stopped = false;
    let running = false;
    const look = async () => {
      if (stopped || running || hasScanned.current) return;
      running = true;
      try {
        const shot = await cameraRef.current?.takePictureAsync(LABEL_STILL);
        if (stopped || !shot?.uri || hasScanned.current) return;
        const uri = shot.uri;
        const codes = await readCodesFromStill(uri, withLabel);
        if (stopped || hasScanned.current) return;
        const labelUri = await cropLabelStill(shot, { width: screenWidth, height: screenHeight }, frame);
        let text = '';
        if (recognize && withLabel) {
          if (readPlate) setReading(true);
          try {
            text = await withTimeout(() => recognize(labelUri), 'scan.stall.ocr', readPlate ? plateOcrMs : OCR_LIMIT_MS)
              .then(trimLabelText)
              .catch((error: unknown) => {
                console.log('[scan] label stall read failed', error instanceof Error ? error.message : String(error));
                return '';
              });
          } finally {
            if (readPlate && !hasScanned.current) setReading(false);
          }
          if (stopped || hasScanned.current) return;
        }
        const chosen = pickStillCode(codes);
        if (chosen) {
          // The preview missed it and the photo did not. The same photo's text goes with it.
          console.log(`[scan] code read from a still: ${chosen.data.length} chars`);
          finish(
            chosen.data,
            text,
            text === '' && withLabel && !recognize ? LABEL_UNAVAILABLE_NOTE : undefined,
            scanRouteKind(chosen.type, chosen.data),
            companionUrl(codes, chosen.data)
          );
          return;
        }
        // The bars would not read, but the number printed under them did, and its check digit is right.
        const printed = text !== '' ? findGtinInText(text) : undefined;
        if (printed) {
          console.log('[scan] barcode number read from the label text');
          finish(printed, text, undefined, 'linear', companionUrl(codes, printed));
          return;
        }
        // A label that states a model, serial or batch number is a result on its own, so a code that will not read
        // does not cost the item its details. A photo with no such number only names the item for Enter manually.
        if (text !== '' && labelHasIdentity(parseLabelText(text))) {
          finish('', text);
          return;
        }
        if (withLabel && (recognize !== null || labeler !== null)) {
          const name = suggestItemName(await labelImage(labelUri, labeler));
          if (!stopped && !hasScanned.current && name) setItemName(name);
        }
      } catch (error) {
        // The preview can refuse a still while it is scanning. The next pass tries again.
        console.log('[scan] still read failed', error instanceof Error ? error.message : String(error));
      } finally {
        running = false;
      }
    };
    const kick = setTimeout(() => void look(), 300);
    const timer = setInterval(() => void look(), LOOK_EVERY_MS);
    return () => {
      stopped = true;
      clearTimeout(kick);
      clearInterval(timer);
    };
    }, [struggling, permission?.granted, locked, busy, recognize, labeler, withLabel, readPlate, finish, screenWidth, screenHeight, frame]);

  /** Waiting for a barcode to turn up beside a QR that is only a web address. */
  const linkWait = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (linkWait.current !== null) clearTimeout(linkWait.current);
    },
    []
  );

  const accept = (code: string, type?: string) => {
    if (hasScanned.current) return;
    symbolRef.current = scanRouteKind(type, code);
    if (!withLabel) {
      finish(code, '', undefined, symbolRef.current);
      return;
    }
    if (!recognize) {
      // No text reader in this build (Expo Go). Say so, so a blank name is not a mystery.
      console.log('[scan] label skipped: no on-device text reader in this build');
      finish(code, '', LABEL_UNAVAILABLE_NOTE);
      return;
    }
    // The code is read. The frame in front of the camera is the label it belongs to, so read that too before
    // handing both over. The reading is bounded, and a failed one still delivers the code.
    hasScanned.current = true;
    setLocked(true);
    setReading(true);
    void readLabelWithRetry(
      async () => {
        const shot = await cameraRef.current?.takePictureAsync(LABEL_STILL);
        if (!shot?.uri) return shot ?? null;
        return { uri: await cropLabelStill(shot, screen, frame) };
      },
      recognize,
      readPlate ? { ocrMs: plateOcrMs, budgetMs: 22_000, attempts: 1 } : undefined
    ).then((read) => {
      console.log(describeLabelRead(read));
      if (!open.current) return;
      setReading(false);
      onScanRef.current(code, read.text === '' ? undefined : read.text, labelScanProblem(read), symbolRef.current, pendingUrl.current);
    });
  };

  const handleScan = ({ data, type }: BarcodeScanningResult) => {
    const code = data.trim();
    // The camera repeats the same code across frames. The ref stops the second call
    // before React re-renders; clearing the callback then stops the camera itself.
    if (hasScanned.current || code === '') return;
    // A pack often carries a marketing or redirect QR beside its barcode. A link tells nothing about the product, so
    // the camera gets a moment to find the barcode before the link is settled for. A barcode ends the wait at once.
    if (isWebLinkQr(type, code)) {
      pendingUrl.current = code;
      linkWait.current ??= setTimeout(() => {
        if (open.current) accept(code, 'qr');
      }, LINK_GRACE_MS);
      return;
    }
    if (linkWait.current !== null) {
      clearTimeout(linkWait.current);
      linkWait.current = null;
    }
    accept(code, type);
  };

  const leave = (action: () => void) => {
    // A label still being read must not reopen the form after the person has walked away from the scanner.
    open.current = false;
    action();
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
          zoom={ZOOM_STEPS[zoomStep].value}
          barcodeScannerSettings={{ barcodeTypes: stillTypes(withLabel) }}
          // Dropping this callback turns barcode scanning off, and on Android that rebuilds the whole camera session.
          // A photo of the label taken at that moment is cancelled with it, so while a label is being read the
          // callback stays. `handleScan` ignores every code after the first.
          onBarcodeScanned={locked && !readsLabel ? undefined : handleScan}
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Zoom, now ${ZOOM_STEPS[zoomStep].label}. Tap to change.`}
              hitSlop={6}
              disabled={locked}
              onPress={() => {
                setZoomStep(nextZoomStep(zoomStep));
                setStalled(false);
                setStruggling(false);
              }}
              style={styles.zoom}>
              <Text style={styles.zoomLabel}>{ZOOM_STEPS[zoomStep].label}</Text>
            </Pressable>
            <View style={styles.dockGap} />
            {reading ? (
              <View accessibilityLiveRegion="polite" style={styles.helpPill}>
                <Text style={styles.helpText}>{readPlate ? 'Reading the plate…' : 'Reading label…'}</Text>
              </View>
            ) : readPlate && plateStatus === 'failed' ? (
              <View accessibilityLiveRegion="polite" style={styles.helpPill}>
                <Text style={styles.helpText}>The reader did not start. Check the connection and try the pin again.</Text>
              </View>
            ) : readPlate && recognizeText && plateStatus === 'starting' ? (
              <View accessibilityLiveRegion="polite" style={styles.helpPill}>
                <Text style={styles.helpText}>Getting the reader ready…</Text>
              </View>
            ) : itemName ? (
              <View accessibilityLiveRegion="polite" style={styles.namePill}>
                <Text numberOfLines={1} style={styles.nameText}>
                  {itemName}
                </Text>
              </View>
            ) : showHelp ? (
              <View accessibilityLiveRegion="polite" style={styles.helpPill}>
                <Text style={styles.helpText}>{help}</Text>
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Enter manually"
              hitSlop={12}
              onPress={() => leave(() => onManual(itemName ?? undefined))}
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
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel" hitSlop={10} onPress={() => leave(onCancel)} style={styles.chromeButton}>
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
            <Pressable accessibilityRole="button" accessibilityLabel="Enter manually" onPress={() => leave(() => onManual())} style={styles.manualOutline}>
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
  zoom: {
    minWidth: 48,
    height: 40,
    paddingHorizontal: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PILL,
    borderRadius: 24,
  },
  zoomLabel: { color: ON_CAMERA, fontSize: 15, fontWeight: '600' },
  helpPill: {
    maxWidth: '86%',
    backgroundColor: PILL,
    borderRadius: 22,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    marginBottom: Spacing.two,
    alignItems: 'center',
  },
  helpText: { color: ON_CAMERA, fontSize: 14, lineHeight: 19, textAlign: 'center' },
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
