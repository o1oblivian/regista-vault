import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { PrimaryButton } from '@/components/primary-button';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useActiveCurrency } from '@/db/hooks';
import { ChoiceChips } from '@/features/assets/form/components/ChoiceChips';
import {
  defaultListing,
  getListingDraft,
  listingGaps,
  listingMessage,
  listingRegion,
  LISTING_CONDITIONS,
  marketplacesFor,
  regionLabel,
  saveListingDraft,
  type ListingCondition,
  type ListingDraft,
  type Marketplace,
} from '@/features/assets/resale/listing';
import { MarketplaceBrandButton } from '@/features/assets/resale/MarketplaceBrandButton';
import { addResaleEstimate, estimateResale, getResaleHistory, isResaleCategory, parseDollars, type ResaleEstimate } from '@/features/assets/resale/resale';
import { RESALE_NOTICE } from '@/features/records/disclaimers';
import { todayIso } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { formatMoney } from '@/lib/money';
import type { Asset } from '@/types/asset';

import { Section } from './Section';

/**
 * The estimated resale sits on the item. Edit and List stay closed until the owner asks for them.
 * List checks the chosen marketplace before anything is shared. The figure is an estimate, not a sale price.
 */
export function ResaleSection({ asset }: { asset: Asset }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const currency = useActiveCurrency();
  const [history, setHistory] = useState<ResaleEstimate[]>([]);
  const [editOpen, setEditOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [input, setInput] = useState('');
  const eligible = isResaleCategory(asset.category);

  const load = useCallback(() => getResaleHistory(db, asset.id).then(setHistory, () => setHistory([])), [db, asset.id]);
  useEffect(() => {
    if (eligible) void load();
  }, [eligible, load]);

  if (!eligible) return null;

  const saved = history[history.length - 1];
  const calculated = estimateResale(asset, todayIso());
  const shown = saved?.value ?? calculated;
  const priceLabel = shown > 0 ? `${formatMoney(shown, currency, true)} ${currency}` : 'No estimate yet';

  const savePrice = async (text: string) => {
    const value = parseDollars(text);
    if (value === null) {
      Alert.alert('Enter an amount', 'Type the estimated resale in dollars, for example 420.');
      return false;
    }
    try {
      setHistory(await addResaleEstimate(db, asset.id, { at: todayIso(), value }));
      haptics.success();
      return true;
    } catch (error) {
      haptics.error();
      Alert.alert('Could not save the estimate', error instanceof Error ? error.message : String(error));
      return false;
    }
  };

  return (
    <Section title="Resale value">
      <Text style={[styles.figure, { color: colors.text }]}>{priceLabel}</Text>
      <Text style={[styles.caption, { color: colors.textSecondary }]}>
        {saved ? 'Your figure. ' : calculated > 0 ? 'Estimated from the price paid and the age of the item. ' : ''}
        An estimate only, not a guaranteed sale price.
      </Text>
      <Pressable accessibilityRole="link" onPress={() => router.push('/terms')} hitSlop={8}>
        <Text style={[styles.terms, { color: colors.text }]}>Terms</Text>
      </Pressable>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Edit resale value"
          onPress={() => {
            haptics.tap();
            setInput(shown > 0 ? String(shown) : '');
            setEditOpen(true);
          }}
          style={({ pressed }) => [styles.action, { borderColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[styles.actionLabel, { color: colors.text }]}>Edit</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="List on a marketplace"
          onPress={() => {
            haptics.tap();
            setListOpen(true);
          }}
          style={({ pressed }) => [styles.action, { borderColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[styles.actionLabel, { color: colors.text }]}>List</Text>
        </Pressable>
      </View>

      <BottomSheet
        visible={editOpen}
        title="Edit resale"
        onClose={() => setEditOpen(false)}>
        <Text style={[styles.caption, { color: colors.textSecondary }]}>{RESALE_NOTICE}</Text>
        <Text style={[styles.label, { color: colors.textSecondary }]}>Estimated resale ({currency})</Text>
        <TextInput
          value={input}
          onChangeText={setInput}
          keyboardType="decimal-pad"
          placeholder="e.g. 420"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Estimated resale"
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        />
        <PrimaryButton
          label="Save"
          onPress={() => {
            void savePrice(input).then((savedOk) => {
              if (savedOk) setEditOpen(false);
            });
          }}
          disabled={input.trim() === ''}
        />
      </BottomSheet>

      <BottomSheet visible={listOpen} title="List" onClose={() => setListOpen(false)}>
        <ListSheet
          key={listOpen ? 'listing-open' : 'listing-closed'}
          asset={asset}
          price={shown}
          currency={currency}
          onPrice={async (text) => savePrice(text)}
        />
      </BottomSheet>
    </Section>
  );
}

function ListSheet({
  asset,
  price,
  currency,
  onPrice,
}: {
  asset: Asset;
  price: number;
  currency: string;
  onPrice: (text: string) => Promise<boolean>;
}) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const [marketplace, setMarketplace] = useState<Marketplace | null>(null);
  const [draft, setDraft] = useState<ListingDraft | null>(null);
  const [priceInput, setPriceInput] = useState(price > 0 ? String(price) : '');

  useEffect(() => {
    let cancelled = false;
    getListingDraft(db, asset.id, asset).then(
      (loaded) => {
        if (!cancelled) setDraft(loaded);
      },
      () => {
        if (!cancelled) setDraft(defaultListing(asset));
      }
    );
    return () => {
      cancelled = true;
    };
  }, [asset, db]);

  if (!marketplace) {
    return (
      <View style={styles.stack}>
        <Text style={[styles.caption, { color: colors.textSecondary }]}>
          {`Choose where you want to list in ${regionLabel(listingRegion(currency))}. Nothing opens until you pick one, and the listing is checked before you can send it.`}
        </Text>
        <View style={styles.places}>
          {marketplacesFor(listingRegion(currency), asset.category).map((entry) => (
            <MarketplaceBrandButton
              key={entry.id}
              id={entry.id}
              name={entry.name}
              onPress={() => {
                haptics.tap();
                setMarketplace(entry);
              }}
            />
          ))}
        </View>
      </View>
    );
  }

  const chosen = marketplace;
  const gaps = draft ? listingGaps(chosen, asset, draft, parseDollars(priceInput) ?? 0) : ['Loading the listing.'];
  const ready = gaps.length === 0 && draft !== null;

  const persist = async () => {
    if (!draft) return false;
    const priced = await onPrice(priceInput);
    if (!priced) return false;
    await saveListingDraft(db, asset.id, draft);
    return true;
  };

  const shareListing = async () => {
    if (!draft || !ready) return;
    try {
      if (!(await persist())) return;
      const value = parseDollars(priceInput);
      await Share.share({
        title: draft.title,
        message: listingMessage(draft, value ? `${formatMoney(value, currency, true)} ${currency}` : ''),
      });
    } catch (error) {
      haptics.error();
      Alert.alert('Could not share the listing', error instanceof Error ? error.message : String(error));
    }
  };

  const openMarketplace = async () => {
    if (!ready) return;
    try {
      if (!(await persist())) return;
      await Linking.openURL(chosen.createUrl);
    } catch (error) {
      haptics.error();
      Alert.alert('Could not open the marketplace', error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <View style={styles.stack}>
      <Pressable accessibilityRole="button" onPress={() => setMarketplace(null)} hitSlop={8}>
        <Text style={[styles.terms, { color: colors.text }]}>Marketplaces</Text>
      </Pressable>
      <Text style={[styles.caption, { color: colors.textSecondary }]}>
        {`${chosen.name} still has to accept the listing. Regista does not publish it, and the price is an estimate, not a guaranteed sale.`}
      </Text>
      {gaps.map((gap) => (
        <Text key={gap} style={[styles.gap, { color: colors.danger }]}>
          {gap}
        </Text>
      ))}
      {draft ? (
        <>
          <Field label="Title" value={draft.title} onChange={(title) => setDraft({ ...draft, title })} colors={colors} />
          <Field label={`Price (${currency})`} value={priceInput} onChange={setPriceInput} colors={colors} numeric />
          <Text style={[styles.label, { color: colors.textSecondary }]}>Condition</Text>
          <ChoiceChips
            options={LISTING_CONDITIONS}
            selected={draft.condition || undefined}
            onSelect={(condition: ListingCondition) => setDraft({ ...draft, condition })}
          />
          <Field label="Suburb or town" value={draft.place} onChange={(place) => setDraft({ ...draft, place })} colors={colors} />
          <Field label="Postcode" value={draft.postcode} onChange={(postcode) => setDraft({ ...draft, postcode })} colors={colors} numeric />
          <Field label="Description" value={draft.description} onChange={(description) => setDraft({ ...draft, description })} colors={colors} multiline />
        </>
      ) : null}
      <PrimaryButton label={`Share to ${chosen.name}`} onPress={() => void shareListing()} disabled={!ready} />
      <PrimaryButton label={`Open ${chosen.name}`} variant="secondary" onPress={() => void openMarketplace()} disabled={!ready} />
    </View>
  );
}

function Field({
  label,
  value,
  onChange,
  colors,
  numeric = false,
  multiline = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  colors: { text: string; textSecondary: string; textMuted: string; border: string };
  numeric?: boolean;
  multiline?: boolean;
}) {
  return (
    <View style={styles.stack}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType={numeric ? 'decimal-pad' : 'default'}
        multiline={multiline}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={label}
        style={[styles.input, multiline && styles.multiline, { color: colors.text, borderColor: colors.border }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  figure: { fontSize: 28, lineHeight: 34 },
  caption: { fontSize: 14, lineHeight: 20 },
  terms: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
  actions: { flexDirection: 'row', gap: Spacing.two },
  action: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  actionLabel: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.6, textTransform: 'uppercase' },
  label: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  input: { borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.three, minHeight: 48, fontSize: 16 },
  multiline: { minHeight: 96, paddingVertical: Spacing.two, textAlignVertical: 'top' },
  stack: { gap: Spacing.two },
  places: { gap: Spacing.three },
  gap: { fontSize: 14, lineHeight: 20 },
});
