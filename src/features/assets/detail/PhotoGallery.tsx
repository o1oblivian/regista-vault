import { useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useAssetPhotos } from '@/db/hooks';
import { keepLast } from '@/features/assets/keepLast';
import type { Asset } from '@/types/asset';

const ASPECT = 1.15;
const NO_PHOTOS: never[] = [];

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The item's photographs as a swipeable strip: the cover first, then any others.
 * Photos are only added, removed, or made the cover from Edit item.
 */
export function PhotoGallery({ asset }: { asset: Pick<Asset, 'id' | 'name' | 'photoUrl'> }) {
  const colors = useTheme();
  const { width } = useWindowDimensions();
  const { data } = useAssetPhotos(asset.id);
  const extras = keepLast('asset-photos', asset.id, data) ?? NO_PHOTOS;
  const [index, setIndex] = useState(0);

  const pages = [{ key: 'cover', uri: asset.photoUrl }, ...extras.map((photo) => ({ key: photo.id, uri: photo.uri }))];
  const current = Math.min(index, Math.max(pages.length - 1, 0));

  // Follows the finger: the counter turns over as soon as the next photo is more than half in view.
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const pageWidth = width > 0 ? width : 1;
    setIndex(Math.round(event.nativeEvent.contentOffset.x / pageWidth));
  };

  return (
    <View>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}>
        {pages.map((page, position) => (
          <AssetPhoto
            key={page.key}
            uri={page.uri}
            style={{ width, aspectRatio: ASPECT }}
            iconSize={44}
            accessibilityLabel={position === 0 ? `Photo of ${asset.name}` : `Photo ${position + 1} of ${asset.name}`}
          />
        ))}
      </ScrollView>
      {pages.length > 1 ? (
        <View style={[styles.counter, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <Text style={[styles.counterText, { color: colors.text }]}>
            {pad(current + 1)} <Text style={{ color: colors.textMuted }}>/ {pad(pages.length)}</Text>
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  counter: { position: 'absolute', left: Spacing.three, bottom: Spacing.three, paddingHorizontal: 10, paddingVertical: 5, borderWidth: StyleSheet.hairlineWidth },
  counterText: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4, fontVariant: ['tabular-nums'] },
});
