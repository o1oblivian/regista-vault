import { useSQLiteContext } from 'expo-sqlite';
import { createElement, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { PrimaryButton } from '@/components/primary-button';
import { HEADING_FONT, LABEL_FONT, Spacing, useTheme, type ThemePalette } from '@/core/theme';
import { useAssetPhotos } from '@/db/hooks';
import { markListed } from '@/db/repositories/saleRecord';
import { ChoiceChips } from '@/features/assets/form/components/ChoiceChips';
import { getListingForms, saveListingForms, saveSellerLocation } from '@/features/assets/resale/listing';
import { openStatus, shareStatus } from '@/features/assets/resale/listingExport';
import { copyListingText, shareListingBundle } from '@/features/assets/resale/listingHandoff';
import { haptics } from '@/lib/haptics';
import type { Asset } from '@/types/asset';

import {
  EBAY_CONDITIONS,
  EBAY_FORMATS,
  EBAY_HANDLING,
  EBAY_POSTAGE,
  EBAY_RETURNS,
  EBAY_TITLE_MAX,
  FACEBOOK_CONDITIONS,
  FACEBOOK_FULFILLMENT,
  GUMTREE_CONDITIONS,
  GUMTREE_HANDOVER,
  GUMTREE_PRICE_TYPES,
  PHOTO_LIMIT,
  PLATFORM_LABEL,
  PLATFORM_ORDER,
  PLATFORM_URL,
  contactWarning,
  defaultForms,
  defaultPhotoSelection,
  emptySeller,
  listingPhotoChoices,
  platformCopy,
  platformGaps,
  suggestEbayTitle,
  suggestFacebookTitle,
  suggestGumtreeTitle,
  togglePhotoSelection,
  trimPhotoSelection,
  validAustralianPostcode,
  type EbayDraft,
  type FacebookDraft,
  type GumtreeDraft,
  type ListingForms,
  type ListingItem,
  type ListingPhoto,
  type ListingPlatform,
} from '@/features/assets/resale/listingPlatform';

/** The listing the owner is preparing for one marketplace. */
export function ListBuilder({
  asset,
  price,
  currency,
  active,
  onPrice,
}: {
  asset: Asset;
  price: number;
  currency: string;
  /** False once the sheet has closed, so the forms are saved even if the sheet stays mounted. */
  active: boolean;
  onPrice: (text: string) => Promise<boolean>;
}) {
  const theme = useTheme();
  const styles = createStyles(theme);
  const db = useSQLiteContext();
  const item = listingItem(asset);
  const extras = useAssetPhotos(asset.id).data ?? [];
  const choices = listingPhotoChoices(asset.photoUrl, extras, asset.receiptUrl);
  const [platform, setPlatform] = useState<ListingPlatform>('facebook');
  const [forms, setForms] = useState<ListingForms | null>(null);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<null | 'share' | 'open'>(null);
  const [notice, setNotice] = useState('');
  const formsRef = useRef(forms);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    formsRef.current = forms;
  }, [forms]);

  useEffect(() => {
    let live = true;
    const amount = price > 0 ? String(price) : '';
    getListingForms(db, asset.id, item, amount).then(
      (loaded) => {
        if (live) setForms(loaded);
      },
      () => {
        if (live) setForms(defaultForms(item, amount, emptySeller()));
      },
    );
    return () => {
      live = false;
    };
    // The sheet is mounted for one open. Later edits to the item start a fresh sheet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset.id, db]);

  useEffect(() => {
    const id = asset.id;
    return () => {
      const current = formsRef.current;
      if (current) void saveListingForms(db, id, current);
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    };
  }, [asset.id, db]);

  useEffect(() => {
    if (active) return;
    const current = formsRef.current;
    if (current) void saveListingForms(db, asset.id, current);
  }, [active, asset.id, db]);

  const selected = trimPhotoSelection(picked ?? defaultPhotoSelection(choices, platform), choices, platform);
  const copy = forms ? platformCopy(platform, forms, item, currency) : null;
  const gaps = forms ? platformGaps(platform, forms, item) : [];
  const ready = Boolean(forms) && gaps.length === 0 && busy === null;

  const announce = (message: string) => {
    setNotice(message);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(''), 6000);
  };

  const patch = (next: ListingForms) => {
    formsRef.current = next;
    setForms(next);
  };

  const rememberPlace = async (suburb: string, postcode: string) => {
    const place = { suburb: suburb.trim(), postcode: postcode.trim() };
    if (place.suburb.length < 2 || !validAustralianPostcode(place.postcode)) return;
    await saveSellerLocation(db, place);
    const current = formsRef.current;
    if (!current) return;
    const facebook = fillPlace(current.facebook, place);
    const gumtree = fillPlace(current.gumtree, place);
    if (facebook === current.facebook && gumtree === current.gumtree) return;
    patch({ ...current, facebook, gumtree });
  };

  const keepPrice = async () => {
    if (!forms) return false;
    const amount =
      platform === 'gumtree' && (forms.gumtree.priceType === 'free' || forms.gumtree.priceType === 'swap')
        ? ''
        : platform === 'facebook'
          ? forms.facebook.price
          : platform === 'ebay'
            ? forms.ebay.price
            : forms.gumtree.price;
    if (!(Number(amount) > 0)) return true;
    return onPrice(amount);
  };

  const selectedUris = () =>
    selected.map((id) => choices.find((photo) => photo.id === id)?.uri).filter((uri): uri is string => Boolean(uri));

  const share = async () => {
    if (!forms || !copy || !ready) return;
    const copyPromise = copyListingText(`${copy.title}\n\n${copy.full}`);
    setBusy('share');
    let copied = false;
    try {
      await rememberPlace(placeOf(platform, forms).suburb, placeOf(platform, forms).postcode);
      if (!(await keepPrice())) return;
      const current = formsRef.current ?? forms;
      await saveListingForms(db, asset.id, current);
      try {
        await copyPromise;
        copied = true;
      } catch {
        copied = false;
      }
      const outcome = await shareListingBundle(copy.title, copy.full, selectedUris());
      if (outcome.action === 'dismissed') {
        announce(copied ? 'Copied listing text. Share closed.' : 'Share closed.');
        return;
      }
      await markListed(db, asset.id, { platform, price: askingPrice(platform, current), at: Date.now() });
      haptics.success();
      announce(shareStatus(copied));
    } catch (error) {
      const raw = error instanceof Error ? error.message : '';
      if (/cancel|dismiss/i.test(raw)) {
        announce(copied ? 'Copied listing text. Share closed.' : 'Share closed.');
        return;
      }
      announce(copied ? 'Copied listing text. Sharing is not available on this device.' : 'Sharing is not available on this device.');
    } finally {
      setBusy(null);
    }
  };

  const open = async () => {
    if (!forms || !copy || !ready) return;
    // Start the clipboard write in this tap. Waiting until after the saves makes the browser reject it.
    const copyPromise = copyListingText(copy.full);
    setBusy('open');
    try {
      await rememberPlace(placeOf(platform, forms).suburb, placeOf(platform, forms).postcode);
      await keepPrice();
      const current = formsRef.current ?? forms;
      await saveListingForms(db, asset.id, current);
      let copied = false;
      try {
        await copyPromise;
        copied = true;
      } catch {
        copied = false;
      }
      // On the web the button is a real link, so the marketplace opens in another tab and this page stays put.
      if (Platform.OS !== 'web') await Linking.openURL(PLATFORM_URL[platform]);
      await markListed(db, asset.id, { platform, price: askingPrice(platform, current), at: Date.now() });
      haptics.success();
      announce(openStatus(copied));
    } catch {
      announce('The listing was not copied. Try again.');
    } finally {
      setBusy(null);
    }
  };

  const copyPart = async (text: string, label: string) => {
    try {
      await copyListingText(text);
      haptics.success();
      announce(`Copied ${label}. Paste it into the marketplace.`);
    } catch {
      announce('The clipboard did not keep that text.');
    }
  };

  return (
    <View style={styles.stack}>
      <View style={styles.tabs} accessibilityRole="tablist">
        {PLATFORM_ORDER.map((entry) => {
          const selectedTab = entry === platform;
          return (
            <Pressable
              key={entry}
              accessibilityRole="tab"
              accessibilityState={{ selected: selectedTab }}
              accessibilityLabel={PLATFORM_LABEL[entry]}
              onPress={() => setPlatform(entry)}
              style={[styles.tab, selectedTab && styles.tabActive]}
            >
              <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                <PlatformWordmark id={entry} />
              </View>
            </Pressable>
          );
        })}
      </View>

      <PhotoStrip
        photos={choices}
        selected={selected}
        limit={PHOTO_LIMIT[platform]}
        onToggle={(id) => {
          const next = togglePhotoSelection(selected, id, choices, platform);
          if (!selected.includes(id) && next.length === selected.length) {
            announce(`${marketplaceName(platform)} takes up to ${PHOTO_LIMIT[platform]} photos.`);
          }
          setPicked(next);
        }}
      />

      {!forms || !copy ? (
        <Text style={styles.caption}>Preparing the listing…</Text>
      ) : (
        <>
          {platform === 'facebook' ? (
            <FacebookFields
              draft={forms.facebook}
              item={item}
              currency={currency}
              onChange={(facebook) => patch({ ...forms, facebook })}
              onPlace={(suburb, postcode) => void rememberPlace(suburb, postcode)}
            />
          ) : null}
          {platform === 'ebay' ? (
            <EbayFields
              draft={forms.ebay}
              item={item}
              currency={currency}
              onChange={(ebay) => patch({ ...forms, ebay })}
            />
          ) : null}
          {platform === 'gumtree' ? (
            <GumtreeFields
              draft={forms.gumtree}
              item={item}
              currency={currency}
              onChange={(gumtree) => patch({ ...forms, gumtree })}
              onPlace={(suburb, postcode) => void rememberPlace(suburb, postcode)}
            />
          ) : null}

          <View style={styles.copies}>
            <CopyButton label="Copy title" onPress={() => void copyPart(copy.title, 'the title')} />
            {askingPrice(platform, forms) > 0 ? (
              <CopyButton label="Copy price" onPress={() => void copyPart(String(askingPrice(platform, forms)), 'the price')} />
            ) : null}
            <CopyButton label="Copy description" onPress={() => void copyPart(copy.description, 'the description')} />
            <CopyButton label="Copy full listing" onPress={() => void copyPart(copy.full, 'the full listing')} />
          </View>

          {gaps[0] && !gaps[0].startsWith('Take ') ? <Text style={styles.caption}>{gaps[0]}</Text> : null}
          {notice ? (
            <Text accessibilityLiveRegion="polite" style={styles.notice}>
              {notice}
            </Text>
          ) : null}

          <PrimaryButton
            label={busy === 'share' ? 'Sharing…' : 'Share photos and details'}
            disabled={!ready}
            onPress={() => void share()}
          />
          <OpenMarketplace platform={platform} ready={ready} busy={busy === 'open'} onOpen={() => void open()} />
          <Text style={styles.terms}>
            {marketplaceName(platform)} sets the final price, fees, and whether the listing is accepted.
          </Text>
        </>
      )}
    </View>
  );
}

function FacebookFields({
  draft,
  item,
  currency,
  onChange,
  onPlace,
}: {
  draft: FacebookDraft;
  item: ListingItem;
  currency: string;
  onChange: (draft: FacebookDraft) => void;
  onPlace: (suburb: string, postcode: string) => void;
}) {
  const title = draft.titleTouched ? draft.title : suggestFacebookTitle(draft, item);
  return (
    <>
      <Field
        label="Title"
        value={title}
        onChangeText={(value) => onChange({ ...draft, title: value, titleTouched: true })}
      />
      <Field
        label={`Price (${currency})`}
        value={draft.price}
        keyboardType="decimal-pad"
        onChangeText={(price) => onChange({ ...draft, price })}
      />
      <Choice
        label="Condition"
        options={FACEBOOK_CONDITIONS}
        value={draft.condition}
        onChange={(condition) => onChange({ ...draft, condition })}
      />
      <Choice
        label="Delivery and pickup"
        options={FACEBOOK_FULFILLMENT}
        value={draft.fulfillment}
        onChange={(fulfillment) => onChange({ ...draft, fulfillment })}
      />
      <PlaceFields
        suburb={draft.suburb}
        postcode={draft.postcode}
        onSuburb={(suburb) => {
          onChange({ ...draft, suburb });
          onPlace(suburb, draft.postcode);
        }}
        onPostcode={(postcode) => {
          onChange({ ...draft, postcode });
          onPlace(draft.suburb, postcode);
        }}
      />
      <Field
        label="Description"
        value={draft.description}
        multiline
        onChangeText={(description) => onChange({ ...draft, description })}
      />
    </>
  );
}

function EbayFields({
  draft,
  item,
  currency,
  onChange,
}: {
  draft: EbayDraft;
  item: ListingItem;
  currency: string;
  onChange: (draft: EbayDraft) => void;
}) {
  const theme = useTheme();
  const styles = createStyles(theme);
  const title = (draft.titleTouched ? draft.title : suggestEbayTitle(draft, item)).slice(0, EBAY_TITLE_MAX);
  return (
    <>
      <View style={styles.labelRow}>
        <Text style={styles.label}>Title</Text>
        <Text style={styles.counter}>
          {title.length}/{EBAY_TITLE_MAX}
        </Text>
      </View>
      <TextInput
        value={title}
        onChangeText={(value) => onChange({ ...draft, title: value.slice(0, EBAY_TITLE_MAX), titleTouched: true })}
        maxLength={EBAY_TITLE_MAX}
        accessibilityLabel="Title"
        placeholderTextColor={theme.textMuted}
        style={styles.input}
      />
      <Choice
        label="Listing format"
        options={EBAY_FORMATS}
        value={draft.format}
        onChange={(format) => onChange({ ...draft, format })}
      />
      <View style={styles.switchRow}>
        <Text style={styles.label}>Best Offer</Text>
        <Switch
          accessibilityLabel="Best Offer"
          value={draft.bestOffer}
          onValueChange={(bestOffer) => onChange({ ...draft, bestOffer })}
          trackColor={{ true: theme.accent }}
        />
      </View>
      <Field
        label={draft.format === 'auction' ? `Starting bid (${currency})` : `Price (${currency})`}
        value={draft.price}
        keyboardType="decimal-pad"
        onChangeText={(price) => onChange({ ...draft, price })}
      />
      <Choice
        label="Condition"
        options={EBAY_CONDITIONS}
        value={draft.condition}
        onChange={(condition) => onChange({ ...draft, condition })}
      />
      <Field label="Brand" value={draft.brand} onChangeText={(brand) => onChange({ ...draft, brand })} />
      <Field label="Model or reference" value={draft.model} onChangeText={(model) => onChange({ ...draft, model })} />
      <Field label="Serial" value={draft.serial} onChangeText={(serial) => onChange({ ...draft, serial })} />
      <Choice
        label="Postage and handling"
        options={EBAY_POSTAGE}
        value={draft.postage}
        onChange={(postage) => onChange({ ...draft, postage })}
      />
      <Choice
        label="Handling time"
        options={EBAY_HANDLING}
        value={draft.handling}
        onChange={(handling) => onChange({ ...draft, handling })}
      />
      <Choice
        label="Return policy"
        options={EBAY_RETURNS}
        value={draft.returns}
        onChange={(returns) => onChange({ ...draft, returns })}
      />
      <Field
        label="Description"
        value={draft.description}
        multiline
        onChangeText={(description) => onChange({ ...draft, description })}
      />
    </>
  );
}

function GumtreeFields({
  draft,
  item,
  currency,
  onChange,
  onPlace,
}: {
  draft: GumtreeDraft;
  item: ListingItem;
  currency: string;
  onChange: (draft: GumtreeDraft) => void;
  onPlace: (suburb: string, postcode: string) => void;
}) {
  const theme = useTheme();
  const styles = createStyles(theme);
  const title = draft.titleTouched ? draft.title : suggestGumtreeTitle(draft, item);
  const priced = draft.priceType === 'fixed' || draft.priceType === 'negotiable';
  const warning = contactWarning(`${title}\n${draft.description}`);
  return (
    <>
      <Field
        label="Ad title"
        value={title}
        onChangeText={(value) => onChange({ ...draft, title: value, titleTouched: true })}
      />
      <Choice
        label="Price type"
        options={GUMTREE_PRICE_TYPES}
        value={draft.priceType}
        onChange={(priceType) => onChange({ ...draft, priceType })}
      />
      {priced ? (
        <Field
          label={`Amount (${currency})`}
          value={draft.price}
          keyboardType="decimal-pad"
          onChangeText={(price) => onChange({ ...draft, price })}
        />
      ) : null}
      <Choice
        label="Condition"
        options={GUMTREE_CONDITIONS}
        value={draft.condition}
        onChange={(condition) => onChange({ ...draft, condition })}
      />
      <Choice
        label="Pickup and delivery"
        options={GUMTREE_HANDOVER}
        value={draft.handover}
        onChange={(handover) => onChange({ ...draft, handover })}
      />
      <PlaceFields
        suburb={draft.suburb}
        postcode={draft.postcode}
        onSuburb={(suburb) => {
          onChange({ ...draft, suburb });
          onPlace(suburb, draft.postcode);
        }}
        onPostcode={(postcode) => {
          onChange({ ...draft, postcode });
          onPlace(draft.suburb, postcode);
        }}
      />
      <Field
        label="Description"
        value={draft.description}
        multiline
        onChangeText={(description) => onChange({ ...draft, description })}
      />
      {warning ? <Text style={styles.warn}>{warning}</Text> : null}
    </>
  );
}

function PlaceFields({
  suburb,
  postcode,
  onSuburb,
  onPostcode,
}: {
  suburb: string;
  postcode: string;
  onSuburb: (value: string) => void;
  onPostcode: (value: string) => void;
}) {
  const theme = useTheme();
  const styles = createStyles(theme);
  const prompt = suburb.trim().length < 2 || !validAustralianPostcode(postcode);
  return (
    <View style={styles.places}>
      {prompt ? (
        <Text style={styles.caption}>
          Enter the suburb and postcode you sell from. A room such as Kitchen is not a suburb. This is saved for the next listing.
        </Text>
      ) : null}
      <Field label="Suburb" value={suburb} onChangeText={onSuburb} />
      <Field label="Postcode" value={postcode} keyboardType="number-pad" onChangeText={onPostcode} />
    </View>
  );
}

function PhotoStrip({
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

function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | '';
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  const styles = createStyles(theme);
  return (
    <View style={styles.choice}>
      <Text style={styles.label}>{label}</Text>
      <ChoiceChips options={options} selected={value === '' ? undefined : value} onSelect={onChange} scrollable />
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  onBlur,
  multiline = false,
  keyboardType = 'default',
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  onBlur?: () => void;
  multiline?: boolean;
  keyboardType?: 'default' | 'decimal-pad' | 'number-pad';
}) {
  const theme = useTheme();
  const styles = createStyles(theme);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onBlur={onBlur}
        multiline={multiline}
        keyboardType={keyboardType}
        accessibilityLabel={label}
        placeholderTextColor={theme.textMuted}
        style={[styles.input, multiline && styles.multiline]}
      />
    </View>
  );
}

function CopyButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  const styles = createStyles(theme);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.copy}>
      <Text style={styles.copyLabel}>{label}</Text>
    </Pressable>
  );
}

function listingItem(asset: Asset): ListingItem {
  return {
    brand: asset.brand,
    name: asset.name,
    secondName: asset.secondName,
    modelNumber: asset.modelNumber,
    serialNumber: asset.serialNumber,
    purchaseDate: asset.purchaseDate,
  };
}

function OpenMarketplace({
  platform,
  ready,
  busy = false,
  onOpen,
}: {
  platform: ListingPlatform;
  ready: boolean;
  busy?: boolean;
  onOpen: () => void;
}) {
  const colors = useTheme();
  const label = busy ? 'Opening…' : `Open ${marketplaceName(platform)}`;
  if (Platform.OS !== 'web') {
    return <PrimaryButton label={label} variant="secondary" disabled={!ready || busy} onPress={onOpen} />;
  }
  // A real link opens the marketplace in a new tab. Scripted window.open is blocked, and it would also leave this page.
  return createElement(
    'a',
    {
      href: ready && !busy ? PLATFORM_URL[platform] : undefined,
      target: '_blank',
      rel: 'noreferrer',
      'aria-disabled': !ready || busy,
      onClick: (event: { preventDefault: () => void }) => {
        if (!ready || busy) {
          event.preventDefault();
          return;
        }
        onOpen();
      },
      style: {
        display: 'flex',
        minHeight: 52,
        alignItems: 'center',
        justifyContent: 'center',
        boxSizing: 'border-box',
        border: `1px solid ${colors.text}`,
        color: colors.text,
        background: 'transparent',
        fontFamily: LABEL_FONT,
        fontSize: 12,
        letterSpacing: '1.8px',
        textTransform: 'uppercase',
        textDecoration: 'none',
        textAlign: 'center',
        padding: '12px 24px',
        opacity: ready && !busy ? 1 : 0.45,
        pointerEvents: ready && !busy ? 'auto' : 'none',
      },
    },
    label,
  );
}

const EBAY_WORD = [
  { letter: 'e', color: '#E53238' },
  { letter: 'b', color: '#0064D2' },
  { letter: 'a', color: '#F5AF02' },
  { letter: 'y', color: '#86B817' },
] as const;

/** The tab is the name itself: Facebook in ink, the eBay letters, Gumtree in its green. */
function PlatformWordmark({ id }: { id: ListingPlatform }) {
  if (id === 'ebay') {
    return (
      <View style={wordStyles.ebay}>
        {EBAY_WORD.map((part) => (
          <Text key={part.letter} style={[wordStyles.ebayLetter, { color: part.color }]}>
            {part.letter}
          </Text>
        ))}
      </View>
    );
  }
  return (
    <Text style={[wordStyles.name, id === 'gumtree' ? wordStyles.gumtree : wordStyles.facebook]}>
      {id === 'facebook' ? 'Facebook' : 'Gumtree'}
    </Text>
  );
}

const wordStyles = StyleSheet.create({
  name: { fontFamily: HEADING_FONT, fontSize: 16, lineHeight: 20, letterSpacing: -0.3 },
  facebook: { color: '#1877F2' },
  gumtree: { color: '#8FCB6B' },
  ebay: { flexDirection: 'row', alignItems: 'center' },
  ebayLetter: { fontFamily: HEADING_FONT, fontSize: 18, lineHeight: 22, letterSpacing: -0.5 },
});

function marketplaceName(platform: ListingPlatform): string {
  if (platform === 'facebook') return 'Facebook Marketplace';
  if (platform === 'ebay') return 'eBay Australia';
  return 'Gumtree Australia';
}

function askingPrice(platform: ListingPlatform, forms: ListingForms): number {
  if (platform === 'gumtree' && (forms.gumtree.priceType === 'free' || forms.gumtree.priceType === 'swap')) return 0;
  const raw = platform === 'facebook' ? forms.facebook.price : platform === 'ebay' ? forms.ebay.price : forms.gumtree.price;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function placeOf(platform: ListingPlatform, forms: ListingForms): { suburb: string; postcode: string } {
  if (platform === 'ebay') return { suburb: '', postcode: '' };
  const draft = platform === 'facebook' ? forms.facebook : forms.gumtree;
  return { suburb: draft.suburb, postcode: draft.postcode };
}

function fillPlace<T extends { suburb: string; postcode: string }>(draft: T, place: { suburb: string; postcode: string }): T {
  if (draft.suburb.trim() || draft.postcode.trim()) return draft;
  return { ...draft, suburb: place.suburb, postcode: place.postcode };
}

const createStyles = (colors: ThemePalette) =>
  StyleSheet.create({
    stack: { gap: Spacing.three },
    tabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
    tab: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: Spacing.three,
      borderBottomWidth: 2,
      borderBottomColor: 'transparent',
    },
    tabActive: { borderBottomColor: colors.accent },
    photos: { gap: Spacing.two },
    photoRow: { gap: Spacing.two },
    photo: { width: 72, height: 72, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
    photoFill: { width: '100%', height: '100%' },
    photoOn: { borderColor: colors.accent },
    badge: {
      position: 'absolute',
      top: 4,
      left: 4,
      minWidth: 18,
      height: 18,
      paddingHorizontal: 4,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    badgeText: { color: colors.background, fontFamily: LABEL_FONT, fontSize: 11 },
    places: { gap: Spacing.three },
    choice: { gap: Spacing.two },
    field: { gap: Spacing.two },
    labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    label: { color: colors.textMuted, fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 0.6, textTransform: 'uppercase' },
    counter: { color: colors.textMuted, fontSize: 12, fontVariant: ['tabular-nums'] },
    input: {
      color: colors.text,
      fontSize: 16,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      paddingHorizontal: Spacing.three,
      paddingVertical: Spacing.three,
      backgroundColor: colors.backgroundElement,
    },
    multiline: { minHeight: 120, textAlignVertical: 'top' },
    switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    copies: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
    copy: {
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      paddingHorizontal: Spacing.three,
      paddingVertical: Spacing.two,
    },
    copyLabel: { color: colors.text, fontFamily: LABEL_FONT, fontSize: 12 },
    caption: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
    warn: { color: colors.danger, fontSize: 13, lineHeight: 18 },
    notice: {
      color: colors.text,
      fontSize: 14,
      lineHeight: 20,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      padding: Spacing.three,
    },
    terms: { color: colors.textMuted, fontSize: 12, lineHeight: 16 },
  });
