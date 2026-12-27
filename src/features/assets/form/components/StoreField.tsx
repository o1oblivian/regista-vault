import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/core/theme';
import {
  isDirectorySupportEmail,
  matchRetailer,
  retailerSuggestions,
  SUPPORT_EMAIL_SPEC,
  type Retailer,
} from '@/features/assets/logic/retailers';
import { storeFieldView } from '@/features/assets/logic/storeFieldView';

import { newSpecRow, type SpecRow } from '../formValues';

import { FormField } from './FormField';
import type { InfoContent } from './InfoButton';
import { RetailerBadge } from './RetailerBadge';

interface StoreFieldProps {
  store: string;
  specs: readonly SpecRow[];
  onStore: (store: string) => void;
  onSpecs: (specs: SpecRow[]) => void;
  info?: InfoContent;
}

function isSupportRow(row: SpecRow): boolean {
  return row.key.trim().toLowerCase() === SUPPORT_EMAIL_SPEC.toLowerCase();
}

/** Writes the shop's published support address onto the item, and drops it again for a custom shop. */
function specsForShop(specs: readonly SpecRow[], email: string | undefined): SpecRow[] {
  const rest = specs.filter((row) => !isSupportRow(row));
  if (email) return [...rest, newSpecRow(SUPPORT_EMAIL_SPEC, email)];
  const kept = specs.filter((row) => !isSupportRow(row) || !isDirectorySupportEmail(row.value));
  return [...kept];
}

/**
 * Where it was bought. A known shop completes to its official name and saves that shop's
 * published support address. Any other name is kept as typed.
 */
export function StoreField({ store, specs, onStore, onSpecs, info }: StoreFieldProps) {
  const colors = useTheme();
  const [open, setOpen] = useState(false);
  const picked = useRef(false);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const matches = open ? retailerSuggestions(store) : [];
  const view = storeFieldView(store, specs);
  const sourceRetailer = view.sourceRetailer;
  const badgeName = view.badgeName;

  useEffect(
    () => () => {
      if (blurTimer.current) clearTimeout(blurTimer.current);
    },
    []
  );

  function applyShop(name: string, email: string | undefined) {
    onStore(name);
    onSpecs(specsForShop(specs, email));
  }

  function choose(retailer: Retailer) {
    if (blurTimer.current) clearTimeout(blurTimer.current);
    picked.current = true;
    applyShop(retailer.name, retailer.email);
    setOpen(false);
  }

  function finish() {
    // The tap that picks a shop blurs the field first. Wait so that tap can win.
    if (blurTimer.current) clearTimeout(blurTimer.current);
    blurTimer.current = setTimeout(() => {
      if (picked.current) {
        picked.current = false;
        setOpen(false);
        return;
      }
      const match = matchRetailer(store) ?? (store.trim() === '' ? sourceRetailer : undefined);
      if (match) applyShop(match.name, match.email);
      else onSpecs(specsForShop(specs, undefined));
      setOpen(false);
    }, 200);
  }

  return (
    <View style={styles.wrap}>
      <FormField
        label="Purchased from"
        info={info}
        leadingIcon={badgeName !== '' ? <RetailerBadge store={badgeName} size={24} /> : undefined}
        value={store}
        onChangeText={(text) => {
          picked.current = false;
          onStore(text);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={finish}
        autoCapitalize="words"
        autoCorrect={false}
      />
      {matches.length > 0 ? (
        <View style={[styles.list, { borderColor: colors.border }]}>
          {matches.map((retailer) => (
            <Pressable
              key={retailer.name}
              accessibilityRole="button"
              accessibilityLabel={`Use ${retailer.name}`}
              onPressIn={() => choose(retailer)}
              onPress={() => choose(retailer)}
              style={[styles.row, { borderTopColor: colors.border }]}>
              <RetailerBadge retailer={retailer} size={22} />
              <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                {retailer.name}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 0 },
  list: { borderWidth: 1, borderTopWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, paddingVertical: 12, paddingHorizontal: 2 },
  name: { flex: 1, fontSize: 16 },
});
