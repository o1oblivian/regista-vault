import { Image, type ImageStyle } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, View, type StyleProp } from 'react-native';

import { useTheme } from '@/core/theme';

interface AssetPhotoProps {
  /** `file://` URI of a stored photo. A blank value renders the empty placeholder. */
  uri: string | undefined;
  style: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
}

/** Cached, cropped-to-fill photo with a quiet icon placeholder when nothing is stored. */
export function AssetPhoto({ uri, style, accessibilityLabel }: AssetPhotoProps) {
  const colors = useTheme();

  if (!uri) {
    return (
      <View style={[style as StyleProp<never>, styles.empty, { backgroundColor: colors.backgroundSelected }]}>
        <SymbolView name={{ ios: 'photo', android: 'image' }} tintColor={colors.textMuted} size={22} />
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      style={[style, { backgroundColor: colors.backgroundSelected }]}
      contentFit="cover"
      transition={150}
      recyclingKey={uri}
      accessibilityLabel={accessibilityLabel}
    />
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', justifyContent: 'center' },
});
