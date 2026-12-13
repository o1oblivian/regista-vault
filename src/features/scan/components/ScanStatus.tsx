import { Text, View } from 'react-native';

import { styles } from './scannerStyles';

interface ScanStatusProps {
  /** A code is in hand and its label is being read. */
  reading: boolean;
  /** The scan is for one printed number, read off a plate. */
  readPlate: boolean;
  plateStatus?: 'starting' | 'ready' | 'failed';
  /** True when this phone has no text reader of its own and the plate reader page is used instead. */
  usesPlateReaderPage: boolean;
  /** A "that was not it" line, shown until the usual advice returns. */
  note: string | null;
  locked: boolean;
  /** A name read off the label in view, offered for Enter manually. */
  itemName: string | null;
  showHelp: boolean;
  help: string;
}

/** The one line of status over the camera: what is being read, what went wrong, or how to hold the phone. */
export function ScanStatus({ reading, readPlate, plateStatus, usesPlateReaderPage, note, locked, itemName, showHelp, help }: ScanStatusProps) {
  if (reading) {
    return (
      <View accessibilityLiveRegion="polite" style={styles.helpPill}>
        <Text style={styles.helpText}>{readPlate ? 'Reading the plate…' : 'Reading label…'}</Text>
      </View>
    );
  }
  if (readPlate && plateStatus === 'failed') {
    return (
      <View accessibilityLiveRegion="polite" style={styles.helpPill}>
        <Text style={styles.helpText}>The reader did not start. Check the connection and try the pin again.</Text>
      </View>
    );
  }
  if (readPlate && usesPlateReaderPage && plateStatus === 'starting') {
    return (
      <View accessibilityLiveRegion="polite" style={styles.helpPill}>
        <Text style={styles.helpText}>Getting the reader ready…</Text>
      </View>
    );
  }
  if (note && !locked) {
    return (
      <View accessibilityLiveRegion="polite" style={styles.helpPill}>
        <Text style={styles.helpText}>{note}</Text>
      </View>
    );
  }
  if (itemName) {
    return (
      <View accessibilityLiveRegion="polite" style={styles.namePill}>
        <Text numberOfLines={1} style={styles.nameText}>
          {itemName}
        </Text>
      </View>
    );
  }
  if (showHelp) {
    return (
      <View accessibilityLiveRegion="polite" style={styles.helpPill}>
        <Text style={styles.helpText}>{help}</Text>
      </View>
    );
  }
  return null;
}
