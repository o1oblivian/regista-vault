import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { useTheme } from '@/core/theme';
import { standInFor } from '@/features/add/itemPhoto';
import { categoryStandInImage } from '@/features/add/photoChoice';
import { photoStatusBadges } from '@/features/capture/vision/photoStatus';
import type { PhotoAssist } from '@/features/capture/vision/usePhotoAssist';

import { FormField } from '../components/FormField';
import { PhotoField, type PhotoFieldHandle } from '../components/PhotoField';
import type { AssetFormState } from '../useAssetForm';
import { stepStyles as styles } from './stepStyles';

interface NameStepProps {
  form: AssetFormState;
  assist: PhotoAssist;
  photoRef: Ref<PhotoFieldHandle>;
  /** True while the scan the form was opened with is still being looked up. */
  isResolving: boolean;
  /** Whether there is anything to search for when the photo is missing. */
  canFindPhoto: boolean;
  onFindPhoto: () => void;
}

/** Step one: the photo and the name. The photo can suggest the name and the category. */
export function NameStep({ form, assist, photoRef, isResolving, canFindPhoto, onFindPhoto }: NameStepProps) {
  const { t } = useTranslation();
  const colors = useTheme();
  const { values, errors, setValue } = form;
  return (
    <View style={styles.block}>
      <PhotoField
        ref={photoRef}
        uri={values.photoUri}
        standInUri={standInFor(values.photoUri, categoryStandInImage(values.name, values.category))}
        onChange={(uri) => {
          setValue('photoUri', uri);
          assist.readPhoto(uri);
        }}
        error={errors.photoUri}
        loading={isResolving || assist.reading}
        badges={photoStatusBadges({
          reading: assist.reading,
          categorySuggested: assist.categoryNote !== null,
          nameSuggested: assist.nameSuggested,
          ocr: assist.ocrNote,
        })}
      />
      {values.photoUri.trim() === '' && canFindPhoto ? (
        <PrimaryButton label={t('wizard.findPhotoOnline')} variant="secondary" onPress={onFindPhoto} />
      ) : null}
      <FormField
        label={t('wizard.nameLabel')}
        wrap
        autoCapitalize="sentences"
        value={values.name}
        onChangeText={(text) => {
          assist.lockName();
          setValue('name', text);
          assist.suggestFromName(text);
        }}
        error={errors.name}
      />
      {assist.nameNote ? <Text style={[styles.hint, { color: colors.textSecondary }]}>{assist.nameNote}</Text> : null}
    </View>
  );
}
