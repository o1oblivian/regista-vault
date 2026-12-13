import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useAsset, useAssetPhotos } from '@/db/hooks';
import {
  addAssetPhoto,
  listAssetPhotos,
  makeCoverPhoto,
  removeAssetPhoto,
  removeCoverPhoto,
  shiftGalleryPhoto,
} from '@/db/repositories/assetPhotos';
import { keepLast } from '@/features/assets/keepLast';
import { acquireImage } from '@/features/media/acquireImage';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';

const NO_PHOTOS: never[] = [];

interface EditItemPhotosProps {
  assetId: string;
  /** The cover the form will save. The first gallery page. */
  coverUri: string;
  onCoverChange: (uri: string) => void;
}

/**
 * The one photo row on Edit item: add, reorder, and remove.
 * The first photo is the main photo (`assets.photo_uri`). Moving a photo into that place makes it the cover.
 */
export function EditItemPhotos({ assetId, coverUri, onCoverChange }: EditItemPhotosProps) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { data: loaded } = useAsset(assetId);
  const asset = keepLast('asset', assetId, loaded);
  const { data } = useAssetPhotos(assetId);
  const extras = keepLast('asset-photos', assetId, data) ?? NO_PHOTOS;
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);

  const storedCover = asset?.photoUrl ?? '';
  const pages = [
    ...(coverUri.trim() ? [{ key: 'cover', uri: coverUri, id: undefined as string | undefined }] : []),
    ...extras.map((photo) => ({ key: photo.id, uri: photo.uri, id: photo.id as string | undefined })),
  ];
  const current = pages.length === 0 ? 0 : Math.min(index, pages.length - 1);
  const selected = pages[current];

  const fail = (title: string) => (error: unknown) =>
    Alert.alert(title, errorMessage(error));

  const add = async () => {
    if (busy) return;
    const image = await acquireImage('Add a photo', { quality: 0.85 });
    if (!image) return;
    setBusy(true);
    try {
      await addAssetPhoto(db, assetId, image.uri, image.mimeType);
      if (!coverUri.trim()) {
        const photos = await listAssetPhotos(db, assetId);
        const newest = photos[photos.length - 1];
        if (newest) {
          const cover = await makeCoverPhoto(db, assetId, newest.id);
          if (cover) onCoverChange(cover);
        }
      }
      haptics.success();
    } catch (error) {
      fail('Could not add the photo')(error);
    } finally {
      setBusy(false);
    }
  };

  const shift = async (delta: -1 | 1) => {
    if (busy || !selected) return;
    const next = current + delta;
    if (next < 0 || next >= pages.length) return;
    setBusy(true);
    try {
      const cover = await shiftGalleryPhoto(db, assetId, current, delta);
      if (cover) onCoverChange(cover);
      setIndex(next);
      haptics.success();
    } catch (error) {
      fail('Could not move the photo')(error);
    } finally {
      setBusy(false);
    }
  };

  const makeMain = async () => {
    if (busy || !selected?.id) return;
    setBusy(true);
    try {
      const cover = await makeCoverPhoto(db, assetId, selected.id);
      if (cover) {
        onCoverChange(cover);
        setIndex(0);
        haptics.success();
      }
    } catch (error) {
      fail('Could not set the main photo')(error);
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    if (busy || !selected) return;
    const extraId = selected.id;
    const discardingUnsavedCover = !extraId && coverUri !== storedCover;
    Alert.alert(
      'Remove this photo?',
      !extraId && pages.length > 1
        ? 'The next photo becomes the main photo. The file is deleted from this phone.'
        : 'The photo is deleted from this phone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            setBusy(true);
            const done = discardingUnsavedCover
              ? Promise.resolve(storedCover)
              : extraId
                ? removeAssetPhoto(db, extraId).then(() => coverUri)
                : removeCoverPhoto(db, assetId);
            done.then(
              (nextCover) => {
                if (!extraId) onCoverChange(nextCover);
                setIndex(0);
                setBusy(false);
              },
              (error: unknown) => {
                setBusy(false);
                fail('Could not remove the photo')(error);
              }
            );
          },
        },
      ]
    );
  };

  return (
    <View style={styles.block}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>Photos</Text>
      {pages.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
          {pages.map((page, position) => {
            const isCurrent = position === current;
            return (
              <View key={page.key} style={[styles.thumb, { borderColor: isCurrent ? colors.text : colors.border }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: isCurrent }}
                  accessibilityLabel={position === 0 && page.key === 'cover' ? 'Main photo' : `Photo ${position + 1}`}
                  onPress={() => setIndex(position)}
                  style={styles.thumbHit}>
                  <AssetPhoto uri={page.uri} style={styles.thumbPhoto} />
                </Pressable>
                {page.key === 'cover' ? (
                  <View style={[styles.mainTag, { backgroundColor: colors.background }]}>
                    <Text style={[styles.mainTagText, { color: colors.text }]}>Main</Text>
                  </View>
                ) : null}
                {isCurrent && pages.length > 1 ? (
                  <View style={styles.moveBar} pointerEvents="box-none">
                    {position > 0 ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Move photo left"
                        disabled={busy}
                        hitSlop={6}
                        onPress={() => void shift(-1)}
                        style={styles.move}>
                        <SymbolView name={{ ios: 'chevron.left', android: 'chevron_left' }} tintColor="#FFFFFF" size={13} />
                      </Pressable>
                    ) : (
                      <View style={styles.moveSpacer} />
                    )}
                    {position < pages.length - 1 ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Move photo right"
                        disabled={busy}
                        hitSlop={6}
                        onPress={() => void shift(1)}
                        style={styles.move}>
                        <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right' }} tintColor="#FFFFFF" size={13} />
                      </Pressable>
                    ) : (
                      <View style={styles.moveSpacer} />
                    )}
                  </View>
                ) : null}
              </View>
            );
          })}
        </ScrollView>
      ) : null}
      <View style={styles.actions}>
        <PhotoAction label="+ Add photo" onPress={() => void add()} disabled={busy} />
        {selected?.id ? <PhotoAction label="Set as main photo" onPress={() => void makeMain()} disabled={busy} /> : null}
        {selected ? (
          <PhotoAction label="Remove" onPress={remove} disabled={busy} danger />
        ) : null}
      </View>
    </View>
  );
}

function PhotoAction({
  label,
  onPress,
  disabled,
  danger = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  const colors = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} hitSlop={LINK_HIT_SLOP} onPress={onPress} disabled={disabled}>
      <Text style={[styles.action, { color: danger ? colors.danger : colors.text }, disabled && styles.actionDisabled]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  label: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
  strip: { gap: Spacing.two },
  thumb: { width: 76, height: 76, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  thumbHit: { width: 76, height: 76 },
  thumbPhoto: { width: 76, height: 76 },
  mainTag: { position: 'absolute', left: 0, bottom: 0, paddingHorizontal: 6, paddingVertical: 3 },
  moveBar: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between' },
  move: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)' },
  moveSpacer: { width: 22, height: 22 },
  mainTagText: { fontFamily: LABEL_FONT, fontSize: 10, letterSpacing: 1, textTransform: 'uppercase' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  action: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
  actionDisabled: { opacity: 0.4 },
});
