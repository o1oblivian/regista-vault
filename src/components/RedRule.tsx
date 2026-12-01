import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { SIGNAL_RED } from '@/core/theme';

/** The short signal-red rule that sits under a headline or a product name. Decorative only. */
export function RedRule({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View accessible={false} importantForAccessibility="no" style={[styles.rule, style]} />;
}

const styles = StyleSheet.create({
  rule: { width: 28, height: 2, backgroundColor: SIGNAL_RED },
});
