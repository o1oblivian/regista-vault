import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ebayCopy, facebookCopy, gumtreeCopy } from './copy';
import { defaultForms, suggestEbayTitle, suggestFacebookTitle } from './defaults';
import { contactWarning, platformGaps } from './gaps';
import { defaultPhotoSelection, listingPhotoChoices, togglePhotoSelection, trimPhotoSelection } from './photos';
import { EBAY_TITLE_MAX, PHOTO_LIMIT, type ListingItem } from './platforms';
import { sellingLocation } from './seller';

const ninja: ListingItem = {
  brand: 'Ninja',
  name: 'BlendBoss',
  modelNumber: 'DB351SDANZ',
  serialNumber: 'R13X3099F3A4',
  purchaseDate: '2026-12-06',
};

describe('selling location', () => {
  it('never uses a room name as the suburb', () => {
    const located = sellingLocation(null, 'Kitchen');
    assert.equal(located.suburb, '');
    assert.equal(located.postcode, '');
    assert.equal(located.prompt, true);
    assert.equal(sellingLocation({ suburb: '', postcode: '' }, 'Wardrobe').suburb, '');
  });

  it('uses the saved selling suburb and postcode', () => {
    const located = sellingLocation({ suburb: 'Ringwood', postcode: '3134' }, 'Kitchen');
    assert.equal(located.suburb, 'Ringwood');
    assert.equal(located.postcode, '3134');
    assert.equal(located.prompt, false);
  });
});

describe('platform copy', () => {
  const seller = { suburb: 'Ringwood', postcode: '3134' };
  const forms = defaultForms(ninja, '420', seller);

  it('builds a Facebook title with condition, item, and suburb pickup', () => {
    const facebook = { ...forms.facebook, condition: 'like-new' as const, titleTouched: false };
    assert.equal(suggestFacebookTitle(facebook, ninja), 'Like New Ninja BlendBoss DB351SDANZ - Ringwood Pickup');
    const copy = facebookCopy(facebook, ninja, 'AUD');
    assert.match(copy.full, /\$420 AUD/);
    assert.match(copy.full, /Condition: Used - Like New/);
    assert.match(copy.full, /Local Pickup/);
    assert.match(copy.description, /• Brand: Ninja/);
    assert.doesNotMatch(copy.full, /Kitchen/);
  });

  it('keeps an eBay title inside 80 characters and spells out the listing format', () => {
    const ebay = { ...forms.ebay, condition: 'brand-new' as const, bestOffer: true, titleTouched: false };
    assert.ok(suggestEbayTitle(ebay, ninja).length <= EBAY_TITLE_MAX);
    assert.equal(suggestEbayTitle(ebay, ninja), 'Ninja DB351SDANZ Brand New');
    const copy = ebayCopy(ebay, ninja, 'AUD');
    assert.match(copy.full, /Buy It Now · Best Offer/);
    assert.match(copy.full, /Brand: Ninja/);
    assert.match(copy.full, /Model: DB351SDANZ/);
    assert.match(copy.full, /Serial: R13X3099F3A4/);
    assert.match(copy.full, /Postage: AusPost Standard/);
    assert.match(copy.full, /Handling: 2 business days/);
    assert.match(copy.full, /Returns: 30-day returns/);
  });

  it('labels a Gumtree ad and drops the amount when the price type is free', () => {
    const gumtree = { ...forms.gumtree, priceType: 'free' as const, condition: 'used' as const, titleTouched: false };
    const copy = gumtreeCopy(gumtree, ninja, 'AUD');
    assert.match(copy.title, /^Used Ninja BlendBoss/);
    assert.match(copy.full, /Free/);
    assert.doesNotMatch(copy.full, /\$420/);
    assert.match(copy.full, /Ringwood 3134/);
  });
});

describe('listing guardrails', () => {
  const forms = defaultForms(ninja, '420', { suburb: 'Ringwood', postcode: '3134' });

  it('asks for a suburb when the selling location has not been saved', () => {
    const blank = defaultForms(ninja, '420', { suburb: '', postcode: '' });
    const facebook = { ...blank.facebook, condition: 'good' as const };
    assert.ok(platformGaps('facebook', { ...blank, facebook }, ninja).some((gap) => gap.includes('suburb')));
  });

  it('lets a complete Facebook listing through', () => {
    const facebook = { ...forms.facebook, condition: 'good' as const };
    assert.deepEqual(platformGaps('facebook', { ...forms, facebook }, ninja), []);
  });

  it('warns Gumtree when the title or description contains contact details', () => {
    assert.match(contactWarning('Call 0412 345 678') ?? '', /phone/);
    assert.match(contactWarning('seller@example.com') ?? '', /email/);
    assert.match(contactWarning('12 High Street, Ringwood') ?? '', /street/);
    assert.equal(contactWarning('Ninja BlendBoss bought in 2026. Postcode 3134.'), null);
    const gumtree = {
      ...forms.gumtree,
      condition: 'used' as const,
      description: 'Email me at seller@example.com about the blender.',
    };
    assert.ok(platformGaps('gumtree', { ...forms, gumtree }, ninja).some((gap) => gap.includes('email')));
  });
});

describe('listing photos', () => {
  const photos = listingPhotoChoices(
    'file://photos/cover.jpg',
    [
      { id: 'extra', uri: 'file://photos/side.jpg' },
      { id: 'card', uri: 'file://documents/warranty.jpg' },
    ],
    'file://receipts/invoice.jpg',
  );

  it('keeps item photos and leaves out receipts and warranty documents', () => {
    assert.deepEqual(
      photos.map((photo) => photo.id),
      ['cover', 'extra'],
    );
    assert.equal(PHOTO_LIMIT.facebook, 10);
    assert.equal(PHOTO_LIMIT.ebay, 24);
    assert.equal(PHOTO_LIMIT.gumtree, 10);
  });

  it('numbers a selection in tap order and stops at the platform limit', () => {
    const many = Array.from({ length: 12 }, (_, index) => ({ id: `p${index}`, uri: `file://photos/${index}.jpg` }));
    assert.equal(defaultPhotoSelection(many, 'facebook').length, 10);
    assert.equal(defaultPhotoSelection(many, 'ebay').length, 12);
    const picked = togglePhotoSelection(['p0', 'p2'], 'p1', many, 'facebook');
    assert.deepEqual(picked, ['p0', 'p2', 'p1']);
    assert.deepEqual(trimPhotoSelection(picked, many, 'facebook').slice(0, 2), ['p0', 'p2']);
    const full = defaultPhotoSelection(many, 'facebook');
    assert.deepEqual(togglePhotoSelection(full, 'p11', many, 'facebook'), full);
  });
});
