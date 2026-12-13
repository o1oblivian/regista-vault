import { Switch, Text, TextInput, View } from 'react-native';

import { useTheme } from '@/core/theme';
import { suggestEbayTitle, suggestFacebookTitle, suggestGumtreeTitle } from '@/features/assets/resale/listing/defaults';
import { contactWarning } from '@/features/assets/resale/listing/gaps';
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
  type EbayDraft,
  type FacebookDraft,
  type GumtreeDraft,
  type ListingItem,
} from '@/features/assets/resale/listing/platforms';
import { validAustralianPostcode } from '@/features/assets/resale/listing/seller';

import { Choice, Field } from './FormControls';
import { createStyles } from './listBuilderStyles';

export function FacebookFields({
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

export function EbayFields({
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

export function GumtreeFields({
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
