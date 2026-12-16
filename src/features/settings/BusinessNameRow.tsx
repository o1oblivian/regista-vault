import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { getBusinessName, setBusinessName } from '@/db/repositories/preferences';

import { FormField } from '../assets/form/components/FormField';

/** The company name printed on work-item spreadsheets and insurer packs. Blank until it is set. */
export function BusinessNameRow() {
  const db = useSQLiteContext();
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

  return (
    <FormField
      label="Business or company name"
      value={name}
      editable={ready}
      onChangeText={(text) => {
        setName(text);
        if (!ready) return;
        void setBusinessName(db, text).catch(() => undefined);
      }}
      placeholder="Printed on work-item exports"
      autoCapitalize="words"
      autoCorrect={false}
    />
  );
}
