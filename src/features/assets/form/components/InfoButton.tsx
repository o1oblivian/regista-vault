import { Alert, Pressable } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '@/core/theme';

export interface InfoContent {
  title: string;
  message: string;
}

/** A crisp circled "i" next to a label. A tap explains the field in a plain alert. */
export function InfoButton({ info, label }: { info: InfoContent; label?: string }) {
  const colors = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? `About ${info.title.toLowerCase()}`}
      hitSlop={12}
      onPress={() => Alert.alert(info.title, info.message)}>
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
        <Circle cx={12} cy={12} r={9} stroke={colors.textSecondary} strokeWidth={1.75} />
        <Path d="M12 11v5.5" stroke={colors.textSecondary} strokeWidth={1.75} strokeLinecap="round" />
        <Circle cx={12} cy={7.6} r={1.05} fill={colors.textSecondary} />
      </Svg>
    </Pressable>
  );
}
