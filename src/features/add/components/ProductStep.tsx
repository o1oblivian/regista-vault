import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { InfoRow } from '@/components/InfoRow';
import { PrimaryButton } from '@/components/PrimaryButton';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { useTheme } from '@/core/theme';
import { CATEGORY_LABELS } from '@/domain/assets/categories';
import { CategoryPicker } from '@/features/assets/form/components/CategoryPicker';
import type { useCategorySuggestions } from '@/features/assets/form/useCategorySuggestions';
import type { AssetCategory } from '@/types/asset';

import { monthsLabel } from '../guidedFormat';
import type { GuidedParams } from '../guidedParams';
import { styles } from './guidedStyles';

interface ProductStepProps {
  params: GuidedParams;
  /** The picture on show, or none. */
  photo: string | undefined;
  photoIsStandIn: boolean;
  onPhotoError: (uri: string) => void;
  category: AssetCategory;
  categoryOptions: { value: AssetCategory; label: string }[];
  suggestions: ReturnType<typeof useCategorySuggestions>;
  onCategoryChange: (category: AssetCategory) => void;
  isChangingCategory: boolean;
  onToggleChangingCategory: () => void;
  suggestedMonths: number;
  onContinue: () => void;
}

/** Step one: confirm this is the product, with its picture, details and category. */
export function ProductStep({
  params,
  photo,
  photoIsStandIn,
  onPhotoError,
  category,
  categoryOptions,
  suggestions,
  onCategoryChange,
  isChangingCategory,
  onToggleChangingCategory,
  suggestedMonths,
  onContinue,
}: ProductStepProps) {
  const colors = useTheme();
  return (
    <>
      <Text style={[styles.title, { color: colors.text }]}>Is this your product?</Text>
      {photo ? (
        <View style={styles.heroFrame}>
          <Image
            source={{ uri: photo, cacheKey: photo }}
            style={[styles.hero, { backgroundColor: colors.backgroundElement }]}
            contentFit="contain"
            cachePolicy="memory-disk"
            allowDownscaling
            accessibilityLabel={photoIsStandIn ? `Stand-in image for ${params.name ?? 'the product'}` : `Photo of ${params.name ?? 'the product'}`}
            onError={() => onPhotoError(photo)}
          />
          {photoIsStandIn ? (
            <Text style={[styles.standIn, { color: colors.textMuted }]}>Stand-in image, not your exact model</Text>
          ) : null}
        </View>
      ) : null}
      <Text style={[styles.name, { color: colors.text }]}>{params.name}</Text>
      <View style={styles.facts}>
        {params.brand ? <InfoRow label="Brand" value={params.brand} /> : null}
        {params.modelNumber ? <InfoRow label="Model" value={params.modelNumber} /> : null}
        <InfoRow label="Category" value={CATEGORY_LABELS[category]} />
        <InfoRow label="Warranty" value={monthsLabel(suggestedMonths)} />
        {params.barcode ? <InfoRow label="Barcode" value={params.barcode} /> : null}
      </View>
      <Pressable accessibilityRole="button" onPress={onToggleChangingCategory} hitSlop={LINK_HIT_SLOP}>
        <Text style={[styles.note, { color: colors.accent }]}>
          {isChangingCategory ? 'Done' : 'Not the right category? Change it'}
        </Text>
      </Pressable>
      {isChangingCategory ? (
        <CategoryPicker
          options={categoryOptions}
          selected={category}
          onSelect={onCategoryChange}
          suggestions={suggestions}
        />
      ) : null}
      <Text style={[styles.note, { color: colors.textMuted }]}>
        {params.warrantyNote
          ? `${params.warrantyNote} Your warranty card confirms the exact term.`
          : 'The warranty is the usual length for this kind of product. You can change it in a moment.'}
      </Text>
      <PrimaryButton label="Yes, continue" onPress={onContinue} />
      <PrimaryButton label="Not this one" variant="secondary" onPress={() => router.back()} />
    </>
  );
}
