import { Alert, Pressable, StyleSheet } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/core/theme';

export interface InfoContent {
  title: string;
  message: string;
}

/** Drawn size of the circled i, matched to the 11px field labels. */
const INFO_ICON_SIZE = 16;
/** 44px touch target. Negative margin keeps the label row at the icon's drawn size. */
const INFO_TOUCH_SIZE = 44;
const INFO_TOUCH_INSET = (INFO_TOUCH_SIZE - INFO_ICON_SIZE) / 2;

/** A small circled "i" next to a label. A tap explains the field in a plain alert. */
export function InfoButton({ info, label }: { info: InfoContent; label?: string }) {
  const colors = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? `About ${info.title.toLowerCase()}`}
      onPress={() => Alert.alert(info.title, info.message)}
      style={styles.button}>
      <Svg width={INFO_ICON_SIZE} height={INFO_ICON_SIZE} viewBox="0 0 24 24" fill="none">
        <Circle cx={12} cy={12} r={9} stroke={colors.textMuted} strokeWidth={1.4} />
        <Path d="M12 11v5.5" stroke={colors.textMuted} strokeWidth={1.4} strokeLinecap="round" />
        <Circle cx={12} cy={7.6} r={1.15} fill={colors.textMuted} />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: INFO_TOUCH_SIZE,
    height: INFO_TOUCH_SIZE,
    margin: -INFO_TOUCH_INSET,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
