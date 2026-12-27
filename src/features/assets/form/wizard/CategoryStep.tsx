import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { useTheme } from '@/core/theme';
import type { PhotoAssist } from '@/features/capture/vision/usePhotoAssist';
import type { AssetCategory } from '@/types/asset';

import { CategoryPicker } from '../components/CategoryPicker';
import type { AssetFormState } from '../useAssetForm';
import type { useCategorySuggestions } from '../useCategorySuggestions';
import { stepStyles as styles } from './stepStyles';

interface CategoryStepProps {
  form: AssetFormState;
  assist: PhotoAssist;
  suggestions: ReturnType<typeof useCategorySuggestions>;
  /** The categories this plan files. */
  categoryOptions: { value: AssetCategory; label: string }[];
  /** Work filing and a Commercial plan use the trade list. */
  tradeList?: boolean;
  onChooseCategory: (category: AssetCategory) => void;
}

/** Step two: the category, with the likeliest matches first and the reason for each. */
export function CategoryStep({ form, assist, suggestions, categoryOptions, onChooseCategory, tradeList = false }: CategoryStepProps) {
  const { t } = useTranslation();
  const colors = useTheme();
  const { values, errors } = form;
  return (
    <View style={styles.block}>
      {!assist.categoryNote && assist.reading ? (
        <Text style={[styles.hint, { color: colors.textSecondary }]}>{t('wizard.categoryChecking')}</Text>
      ) : null}
      {!assist.categoryNote && !assist.reading ? (
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          {suggestions.length > 0 ? t('wizard.categoryMatches') : t('wizard.categoryChoose')}
        </Text>
      ) : null}
      {tradeList ? (
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          {t('wizard.categoryTrade')}
        </Text>
      ) : null}
      <CategoryPicker
        options={categoryOptions}
        selected={values.category === '' ? undefined : values.category}
        onSelect={onChooseCategory}
        suggestions={suggestions}
      />
      {errors.category ? <Text style={[styles.error, { color: colors.tones.danger.foreground }]}>{errors.category}</Text> : null}
    </View>
  );
}
