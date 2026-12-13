import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { useTheme } from '@/core/theme';

import type { PlateField } from './label/labelText';
import { numberFromScan } from './plateNumber';

export type PlateTarget = 'modelNumber' | 'serialNumber';

const PLATE_FIELD: Record<PlateTarget, PlateField> = {
  modelNumber: 'model',
  serialNumber: 'serial',
};

function missed(field: PlateTarget): string {
  return field === 'modelNumber' ? 'No model number was found in that scan.' : 'No serial number was found in that scan.';
}

/** The number a pin is after, in the words the scanner uses to say it has not found it yet. */
export function plateName(field: PlateTarget | null): string {
  return field === 'serialNumber' ? 'serial number' : 'model number';
}

/**
 * Opens the same camera as Add item, then copies one number into the field whose pin was pressed.
 * The scan that starts a new item is unchanged.
 */
export function usePlateNumber(setValue: (field: PlateTarget, value: string) => void) {
  const [note, setNote] = useState<{ field: PlateTarget; message: string } | null>(null);
  const [scanning, setScanning] = useState<PlateTarget | null>(null);

  const pick = (field: PlateTarget) => {
    setNote((current) => (current?.field === field ? null : current));
    setScanning(field);
  };

  const close = () => setScanning(null);

  /**
   * True when a scan holds the number this pin is after. The scanner keeps looking until it does, so a model on the
   * first frame never ends a serial scan, and a UPC on the box never stands in for either.
   */
  const wants = (code: string, label?: string): boolean => {
    if (!scanning) return true;
    return numberFromScan(code, label, PLATE_FIELD[scanning]) !== undefined;
  };

  const accept = (code: string, label?: string) => {
    const field = scanning;
    if (!field) return;
    setScanning(null);
    const value = numberFromScan(code, label, PLATE_FIELD[field]);
    if (!value) {
      setNote({ field, message: missed(field) });
      return;
    }
    setValue(field, value);
    setNote(null);
  };

  const clear = (field: PlateTarget) => {
    setNote((current) => (current?.field === field ? null : current));
  };

  return { note, scanning, pick, close, accept, clear, wants };
}

/** The line under a number field when its scan did not contain that number. */
export function PlateFieldNote({
  field,
  note,
}: {
  field: PlateTarget;
  note: { field: PlateTarget; message: string } | null;
}) {
  const colors = useTheme();
  if (note?.field !== field) return null;
  return <Text style={[styles.note, { color: colors.tones.danger.foreground }]}>{note.message}</Text>;
}

const styles = StyleSheet.create({
  note: { fontSize: 13, lineHeight: 18 },
});
