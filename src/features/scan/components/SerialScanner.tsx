import { CameraView, type BarcodeScanningResult } from 'expo-camera';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ViewfinderCorners } from '@/components/ViewfinderCorners';
import { Spacing } from '@/core/theme';
import { deviceRecognizer, type RecognizeText } from '@/features/capture/extract/extractFromImage';
import { deviceLabeler, labelImage } from '@/features/capture/vision/labelImage';
import { suggestItemName } from '@/features/capture/vision/suggestCategory';
import { discardTemp } from '@/lib/discardTemp';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import { findGtinInText } from '@/lib/identifiers';
import { withTimeout } from '@/lib/withTimeout';

import { labelHasIdentity, parseLabelText } from '../label/labelText';
import { trimLabelText } from '../label/lines';
import {
  describeLabelRead,
  LABEL_UNAVAILABLE_NOTE,
  labelScanProblem,
  OCR_LIMIT_MS,
  readLabelWithRetry,
} from '../readLabel';
import { decideScan } from '../scanVerdict';
import { type ScanRouteKind } from '../scannedCode';
import { nextZoomStep, STALL_MS, stallHint, ZOOM_STEPS } from '../scannerHelp';
import {
  LABEL_STILL,
  type StillCode,
  companionUrl,
  cropLabelStill,
  isWebLinkQr,
  pickStillCode,
  readCodesFromStill,
  stillTypes,
} from '../stills';
import { useCameraAccess } from '../useCameraAccess';
import { useScanNote } from '../useScanNote';
import { CameraPermissionNotice } from './CameraPermissionNotice';
import { ScanStatus } from './ScanStatus';
import { ScanWindow } from './ScanWindow';
import { ScannerTopBar } from './ScannerTopBar';
import { RED, styles } from './scannerStyles';

/** Gap between photo attempts while no code has been read. A photo interrupts the camera's focus, so it is rare. */
const LOOK_EVERY_MS = 4000;

/** How long the live preview gets to itself before full-size photos are tried as well. */
const STILL_AFTER_MS = 4000;

/** How long a QR that is only a web address waits for a barcode on the same pack. Short enough not to be felt. */
const LINK_GRACE_MS = 900;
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
  /**
   * For a scan that wants one particular number (a pin on the Model or Serial field). A code or label that does not
   * hold it does not end the scan: the camera keeps looking, and says what it is still after. Left out, any code or
   * any label that names the item ends the scan, as it always has.
   */
  isWanted?: (code: string, label: string) => boolean;
  /** What `isWanted` is after, in the words shown to the person: `serial number`. */
  wantedName?: string;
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
  isWanted,
  wantedName,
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
  const isWantedRef = useRef(isWanted);
  const wantedNameRef = useRef(wantedName);
  useEffect(() => {
    isWantedRef.current = isWanted;
    wantedNameRef.current = wantedName;
  }, [isWanted, wantedName]);
  /** False once the scanner is closed or abandoned, so a label that finishes reading late changes nothing. */
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  const { permission, requestPermission } = useCameraAccess();

  /** Codes already looked at and set aside, so a code held in view is not judged, or its label read, again. */
  const ignored = useRef(new Set<string>());
  const { note, say } = useScanNote();
  /** True when this code and label hold what the scan is after. With nothing particular wanted, anything does. */
  const wanted = useCallback((code: string, label: string): boolean => isWantedRef.current?.(code, label) ?? true, []);
  const missingNote = useCallback(() => {
    const what = wantedNameRef.current;
    return what ? `No ${what} in that scan yet. Keep the ${what} in the box.` : 'Nothing usable in that scan yet.';
  }, []);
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
    // The first thing a person feels is the phone saying "got it", before any lookup has begun.
    haptics.success();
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
      // Every photo this pass writes to the cache, removed when the pass ends however it ends.
      const written: string[] = [];
      try {
        const shot = await cameraRef.current?.takePictureAsync(LABEL_STILL);
        if (shot?.uri) written.push(shot.uri);
        if (stopped || !shot?.uri || hasScanned.current) return;
        const uri = shot.uri;
        const read = await readCodesFromStill(uri, withLabel);
        const codes: StillCode[] = read.flatMap((item) => {
          if (ignored.current.has(item.data)) return [];
          const decision = decideScan(item.type, item.data);
          if (decision.action === 'ignore') {
            ignored.current.add(item.data);
            if (decision.note) say(decision.note);
            return [];
          }
          return [{ data: decision.code, raw: item.data, kind: decision.kind }];
        });
        if (stopped || hasScanned.current) return;
        const labelUri = await cropLabelStill(shot, { width: screenWidth, height: screenHeight }, frame);
        written.push(labelUri);
        let text = '';
        if (recognize && withLabel) {
          if (readPlate) setReading(true);
          try {
            text = await withTimeout(() => recognize(labelUri), 'scan.stall.ocr', readPlate ? plateOcrMs : OCR_LIMIT_MS)
              .then(trimLabelText)
              .catch((error: unknown) => {
                console.log('[scan] label stall read failed', errorMessage(error));
                return '';
              });
          } finally {
            if (readPlate && !hasScanned.current) setReading(false);
          }
          if (stopped || hasScanned.current) return;
        }
        const chosen = pickStillCode(codes);
        if (chosen && wanted(chosen.data, text)) {
          // The preview missed it and the photo did not. The same photo's text goes with it.
          console.log(`[scan] code read from a still: ${chosen.data.length} chars`);
          finish(
            chosen.data,
            text,
            text === '' && withLabel && !recognize ? LABEL_UNAVAILABLE_NOTE : undefined,
            chosen.kind,
            companionUrl(codes, chosen.data)
          );
          return;
        }
        // A code that is not what this scan is after is not offered again, but the label beside it may be.
        if (chosen) ignored.current.add(chosen.raw);
        // The bars would not read, but the number printed under them did, and its check digit is right.
        const printed = text !== '' ? findGtinInText(text) : undefined;
        if (printed && wanted(printed, text)) {
          console.log('[scan] barcode number read from the label text');
          finish(printed, text, undefined, 'linear', companionUrl(codes, printed));
          return;
        }
        // A label that states a model, serial or batch number is a result on its own, so a code that will not read
        // does not cost the item its details. A photo with no such number only names the item for Enter manually.
        // A scan after one particular number takes the label only when it holds that number.
        const labelDone = isWantedRef.current
          ? text !== '' && wanted('', text)
          : text !== '' && labelHasIdentity(parseLabelText(text));
        if (labelDone) {
          finish('', text);
          return;
        }
        if (isWantedRef.current && text !== '') say(missingNote());
        if (withLabel && (recognize !== null || labeler !== null)) {
          const name = suggestItemName(await labelImage(labelUri, labeler));
          if (!stopped && !hasScanned.current && name) setItemName(name);
        }
      } catch (error) {
        // The preview can refuse a still while it is scanning. The next pass tries again.
        console.log('[scan] still read failed', errorMessage(error));
      } finally {
        running = false;
        discardTemp(...written);
      }
    };
    const kick = setTimeout(() => void look(), 300);
    const timer = setInterval(() => void look(), LOOK_EVERY_MS);
    return () => {
      stopped = true;
      clearTimeout(kick);
      clearInterval(timer);
    };
    }, [struggling, permission?.granted, locked, busy, recognize, labeler, withLabel, readPlate, finish, say, wanted, missingNote, screenWidth, screenHeight, frame]);

  /** Waiting for a barcode to turn up beside a QR that is only a web address. */
  const linkWait = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (linkWait.current !== null) clearTimeout(linkWait.current);
    },
    []
  );

  /** Sets a code aside, goes back to looking, and says what is still wanted. */
  const setAside = (raw: string) => {
    ignored.current.add(raw);
    hasScanned.current = false;
    setLocked(false);
    setReading(false);
    say(missingNote());
  };

  const accept = (code: string, kind: ScanRouteKind, raw: string = code) => {
    if (hasScanned.current) return;
    symbolRef.current = kind;
    if (!withLabel) {
      finish(code, '', undefined, kind);
      return;
    }
    if (!recognize) {
      // No text reader in this build (Expo Go). Say so, so a blank name is not a mystery.
      console.log('[scan] label skipped: no on-device text reader in this build');
      if (!wanted(code, '')) {
        ignored.current.add(raw);
        say(missingNote());
        return;
      }
      finish(code, '', LABEL_UNAVAILABLE_NOTE, kind);
      return;
    }
    // The code is read. The frame in front of the camera is the label it belongs to, so read that too before
    // handing both over. The reading is bounded, and a failed one still delivers the code.
    hasScanned.current = true;
    setLocked(true);
    setReading(true);
    // With a particular number wanted the code may not be it, so the phone waits to know before it says "got it".
    if (!isWantedRef.current) haptics.success();
    const written: string[] = [];
    void readLabelWithRetry(
      async () => {
        const shot = await cameraRef.current?.takePictureAsync(LABEL_STILL);
        if (!shot?.uri) return shot ?? null;
        written.push(shot.uri);
        const cropped = await cropLabelStill(shot, screen, frame);
        written.push(cropped);
        return { uri: cropped };
      },
      recognize,
      readPlate ? { ocrMs: plateOcrMs, budgetMs: 22_000, attempts: 1 } : undefined
    ).then((read) => {
      discardTemp(...written);
      console.log(describeLabelRead(read));
      if (!open.current) return;
      if (!wanted(code, read.text)) {
        // A barcode on the box, or a model on the plate, is not the serial this pin is after. Keep looking.
        setAside(raw);
        return;
      }
      if (isWantedRef.current) haptics.success();
      setReading(false);
      onScanRef.current(code, read.text === '' ? undefined : read.text, labelScanProblem(read), symbolRef.current, pendingUrl.current);
    });
  };

  const handleScan = ({ data, type }: BarcodeScanningResult) => {
    const raw = data.trim();
    // The camera repeats the same code across frames. The ref stops the second call
    // before React re-renders; clearing the callback then stops the camera itself.
    if (hasScanned.current || raw === '' || ignored.current.has(raw)) return;
    // A Wi-Fi password, a sign-in secret or a contact card is not a product, and a 1D read too short to be a code is
    // noise. Both are set aside and the camera goes on looking. A 1D value that is not a product number is a serial.
    const decision = decideScan(String(type), raw);
    if (decision.action === 'ignore') {
      ignored.current.add(raw);
      if (decision.note) say(decision.note);
      return;
    }
    const code = decision.code;
    // A pack often carries a marketing or redirect QR beside its barcode. A link tells nothing about the product, so
    // the camera gets a moment to find the barcode before the link is settled for. A barcode ends the wait at once.
    if (isWebLinkQr(String(type), code) && !decision.verify) {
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
    accept(code, decision.kind, raw);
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
          <ScanWindow frame={frame} sweeping={!locked && !busy} />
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
            <ScanStatus
              reading={reading}
              readPlate={readPlate}
              plateStatus={plateStatus}
              usesPlateReaderPage={Boolean(recognizeText)}
              note={note}
              locked={locked}
              itemName={itemName}
              showHelp={showHelp}
              help={help}
            />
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
        <ScannerTopBar
          onCancel={() => leave(onCancel)}
          showTorch={torchAvailable && Boolean(permission?.granted)}
          torch={torch}
          onToggleTorch={() => setTorch((on) => !on)}
        />
        <CameraPermissionNotice permission={permission} onAllow={() => void requestPermission()} onManual={() => leave(() => onManual())} />
      </SafeAreaView>
    </View>
  );
}
