import { Pressable, ScrollView, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { useTheme } from '@/core/theme';
import { type ListingPhoto } from '@/features/assets/resale/listing/platforms';

import { createStyles } from './listBuilderStyles';

export function PhotoStrip({
  photos,
  selected,
  limit,
  onToggle,
}: {
  photos: ListingPhoto[];
  selected: readonly string[];
  limit: number;
  onToggle: (id: string) => void;
}) {
  const theme = useTheme();
  const styles = createStyles(theme);
  if (photos.length === 0) {
    return (
      <Text style={styles.caption}>
        Add a photo in Edit. Receipts and warranty cards stay out of the listing.
      </Text>
    );
  }
  return (
    <View style={styles.photos}>
      <Text style={styles.caption}>
        {selected.length} of {limit} photos. Receipts and warranty cards stay out.
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photoRow}>
        {photos.map((photo) => {
          const order = selected.indexOf(photo.id);
          const on = order >= 0;
          return (
            <Pressable
              key={photo.id}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={on ? `Photo ${order + 1}, selected` : 'Photo, not selected'}
              onPress={() => onToggle(photo.id)}
              style={[styles.photo, on && styles.photoOn]}
            >
              <AssetPhoto uri={photo.uri} style={styles.photoFill} />
              {on ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{order + 1}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
