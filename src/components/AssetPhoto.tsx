import { Image, type ImageStyle } from 'expo-image';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { memo, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/core/theme';
import { bundledSamplePhoto } from '@/lib/samplePhotoSource';

interface AssetPhotoProps {
  /** `file://` URI of a stored photo, or the address of a sample item's bundled photo. A blank value keeps the placeholder. */
  uri: string | undefined;
  style: StyleProp<ViewStyle | ImageStyle>;
  accessibilityLabel?: string;
  /** Shown while the photo is missing, loading, or cannot be read. Falls back to a generic photo mark. */
  icon?: SymbolViewProps['name'];
  iconSize?: number;
  /** `contain` shows the whole crop. Lists keep the default cover fill. */
  contentFit?: 'cover' | 'contain';
  /** Called once when the photo could not be loaded, so the caller can show another picture in its place. */
  onError?: () => void;
}

const PHOTO_ICON: SymbolViewProps['name'] = { ios: 'photo', android: 'image' };

/**
 * A cropped photo with a stable placeholder underneath. The icon is there before the file loads and stays
 * if the file is missing or broken, so a recycled row never flashes an empty or torn image. Cached files
 * appear at once; only a first load fades in.
 */
function AssetPhotoComponent({ uri, style, accessibilityLabel, icon = PHOTO_ICON, iconSize = 18, contentFit = 'cover', onError }: AssetPhotoProps) {
  const colors = useTheme();
  const source = uri?.trim() ?? '';
  const bundled = bundledSamplePhoto(source);
  const [brokenUri, setBrokenUri] = useState<string | null>(null);
  const showImage = source !== '' && brokenUri !== source;

  return (
    <View style={[style as StyleProp<ViewStyle>, styles.frame, { backgroundColor: colors.backgroundElement }]}>
      <View pointerEvents="none" style={styles.placeholder}>
        <SymbolView name={icon} tintColor={colors.textMuted} size={iconSize} />
      </View>
      {showImage ? (
        <Image
          source={bundled ?? { uri: source, cacheKey: source }}
          style={StyleSheet.absoluteFill}
          contentFit={contentFit}
          cachePolicy="memory-disk"
          recyclingKey={source}
          allowDownscaling
          priority="low"
          transition={{ duration: 120, skipOnCacheHit: 'all' }}
          onError={() => {
            setBrokenUri(source);
            onError?.();
          }}
          accessibilityLabel={accessibilityLabel}
        />
      ) : null}
    </View>
  );
}

export const AssetPhoto = memo(AssetPhotoComponent);

const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  placeholder: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
