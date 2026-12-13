import { StyleSheet } from 'react-native';

import { Spacing } from '@/core/theme';

import type { EditFocus } from '../editFocus';
import type { AssetFormState } from '../useAssetForm';
import type { EditFocusHandles } from '../useEditFocus';

/** What every section of the edit form needs: the form, and which field the screen was asked to scroll to. */
export interface SectionProps {
  form: AssetFormState;
  focus: EditFocus | undefined;
  targeting: EditFocusHandles;
}

export const sectionStyles = StyleSheet.create({
  hint: { fontSize: 12, lineHeight: 17 },
  extended: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  extendedText: { flex: 1, gap: Spacing.one },
  extendedTitle: { fontSize: 16 },
});
