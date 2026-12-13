import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { useTheme } from '@/core/theme';
import { useAssetPhotos } from '@/db/hooks';
import { markListed } from '@/db/repositories/saleRecord';
import { platformCopy } from '@/features/assets/resale/listing/copy';
import { defaultForms } from '@/features/assets/resale/listing/defaults';
import { platformGaps } from '@/features/assets/resale/listing/gaps';
import {
  defaultPhotoSelection,
  listingPhotoChoices,
  togglePhotoSelection,
  trimPhotoSelection,
} from '@/features/assets/resale/listing/photos';
import {
  PHOTO_LIMIT,
  PLATFORM_LABEL,
  PLATFORM_ORDER,
  PLATFORM_URL,
  type ListingForms,
} from '@/features/assets/resale/listing/platforms';
import { emptySeller, validAustralianPostcode } from '@/features/assets/resale/listing/seller';
import { openStatus, shareStatus } from '@/features/assets/resale/listingExport';
import { copyListingText, shareListingBundle } from '@/features/assets/resale/listingHandoff';
import { getListingForms, saveListingForms, saveSellerLocation } from '@/features/assets/resale/listingStore';
import { haptics } from '@/lib/haptics';
import type { Asset, ListingPlatform } from '@/types/asset';

import { CopyButton } from './FormControls';
import { OpenMarketplace, PlatformWordmark, marketplaceName } from './OpenMarketplace';
import { PhotoStrip } from './PhotoStrip';
import { EbayFields, FacebookFields, GumtreeFields } from './PlatformFields';
import { createStyles } from './listBuilderStyles';
import { askingPrice, fillPlace, listingItem, placeOf } from './listingFacts';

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
