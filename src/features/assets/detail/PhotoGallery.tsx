import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useAssetPhotos } from '@/db/hooks';
import { addAssetPhoto, makeCoverPhoto, removeAssetPhoto } from '@/db/repositories/assetPhotos';
import { acquireImage } from '@/features/media/acquireImage';
import { haptics } from '@/lib/haptics';
import type { Asset } from '@/types/asset';

const ASPECT = 1.15;
const NO_PHOTOS: never[] = [];

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The item's photographs as a swipeable strip: the cover first, then any others (the stock image beside your
 * own, the serial plate, a mark to show a buyer). A numbered counter says where you are; a quiet row below
 * adds a photo, and on any other photo makes it the cover or removes it.
 */
export function PhotoGallery({ asset }: { asset: Pick<Asset, 'id' | 'name' | 'photoUrl'> }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { width } = useWindowDimensions();
  const { data } = useAssetPhotos(asset.id);
  const extras = data ?? NO_PHOTOS;
  const scroller = useRef<ScrollViewInstance>(null);
  const [index, setIndex] = useState(0);

  const pages = [{ key: 'cover', uri: asset.photoUrl, id: undefined as string | undefined }, ...extras.map((photo) => ({ key: photo.id, uri: photo.uri, id: photo.id as string | undefined }))];
  const current = Math.min(index, pages.length - 1);
  const currentId = pages[current]?.id;

  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setIndex(Math.round(event.nativeEvent.contentOffset.x / width));
  };

  const fail = (title: string) => (error: unknown) =>
    Alert.alert(title, error instanceof Error ? error.message : String(error));

  const add = async () => {
    const image = await acquireImage('Add a photo', { quality: 0.85 });
    if (!image) return;
    try {
      await addAssetPhoto(db, asset.id, image.uri, image.mimeType);
      haptics.success();
      // The new photo is last; wait a frame for the strip to grow, then show it.
      setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 250);
    } catch (error) {
      fail('Could not add the photo')(error);
    }
  };

  const makeCover = () => {
    if (!currentId) return;
    makeCoverPhoto(db, asset.id, currentId).then(() => {
      haptics.success();
      scroller.current?.scrollTo({ x: 0, animated: true });
      setIndex(0);
    }, fail('Could not change the cover'));
  };

  const remove = () => {
    if (!currentId) return;
    Alert.alert('Remove this photo?', 'The photo is deleted from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          removeAssetPhoto(db, currentId).then(() => setIndex(0), fail('Could not remove the photo'));
          scroller.current?.scrollTo({ x: 0, animated: false });
        },
      },
    ]);
  };

  return (
    <View>
      <View>
        <ScrollView
          ref={scroller}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onScrollEnd}>
          {pages.map((page, position) => (
            <AssetPhoto
              key={page.key}
              uri={page.uri}
              style={{ width, aspectRatio: ASPECT }}
              accessibilityLabel={position === 0 ? `Photo of ${asset.name}` : `Photo ${position + 1} of ${asset.name}`}
            />
          ))}
        </ScrollView>
        <View style={[styles.counter, { backgroundColor: colors.background, borderColor: colors.border }]}>
          <Text style={[styles.counterText, { color: colors.text }]}>
            {pad(current + 1)} <Text style={{ color: colors.textMuted }}>/ {pad(pages.length)}</Text>
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        <GalleryAction label="+ Add photo" onPress={() => void add()} />
        {currentId ? (
          <>
            <GalleryAction label="Make cover" onPress={makeCover} />
            <GalleryAction label="Remove" onPress={remove} danger />
          </>
        ) : null}
      </View>
    </View>
  );
}

function GalleryAction({ label, onPress, danger = false }: { label: string; onPress: () => void; danger?: boolean }) {
  const colors = useTheme();
  return (
    <Pressable accessibilityRole="button" hitSlop={8} onPress={onPress}>
      <Text style={[styles.action, { color: danger ? colors.danger : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  counter: { position: 'absolute', left: Spacing.three, bottom: Spacing.three, paddingHorizontal: 10, paddingVertical: 5, borderWidth: StyleSheet.hairlineWidth },
  counterText: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', gap: Spacing.three, paddingHorizontal: Spacing.three, paddingTop: Spacing.three },
  action: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
});
