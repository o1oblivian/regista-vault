import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SettingRow } from '@/components/SettingRow';
import { getBusinessName, setBusinessName } from '@/db/repositories/preferences';

import { FormField } from '../assets/form/components/FormField';
import { useSettingsPanel } from './SettingsAccordion';

/** The company name printed on work-item spreadsheets and insurer packs. Optional until it is set. */
export function BusinessNameRow() {
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const panel = useSettingsPanel('company-name');
  const [name, setName] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    getBusinessName(db)
      .then((value) => {
        if (!alive) return;
        setName(value);
        setReady(true);
      })
      .catch(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, [db]);

  const saved = name.trim();

  return (
    <SettingRow
      icon={{ ios: 'building.2', android: 'business' }}
      title={t('settings.companyName')}
      subtitle={saved === '' ? t('settings.companyNameOptional') : saved}
      expanded={panel.expanded}
      onPress={panel.toggle}>
      <FormField
        label={t('settings.companyName')}
        hideLabel
        value={name}
        editable={ready}
        onChangeText={(text) => {
          setName(text);
          if (!ready) return;
          void setBusinessName(db, text).catch(() => undefined);
        }}
        placeholder={t('settings.companyNamePlaceholder')}
        autoCapitalize="words"
        autoCorrect={false}
      />
    </SettingRow>
  );
}
