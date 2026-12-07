import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { icecatRequestUrl, parseIcecatSheet } from './icecat';

describe('Open Icecat', () => {
  it('builds an open-catalog request from a GTIN or a brand and model, with no token', () => {
    const byCode = icecatRequestUrl({ gtin: '0194252098431' });
    assert.match(byCode ?? '', /^https:\/\/live\.icecat\.biz\/api\?/);
    assert.match(byCode ?? '', /shopname=openicecat-live/);
    assert.match(byCode ?? '', /GTIN=0194252098431/);
    assert.equal((byCode ?? '').includes('api-token'), false);
    assert.equal((byCode ?? '').includes('app_key'), false);

    const byModel = icecatRequestUrl({ brand: 'Ninja', model: 'DB351' });
    assert.match(byModel ?? '', /Brand=Ninja/);
    assert.match(byModel ?? '', /ProductCode=DB351/);
    assert.equal(icecatRequestUrl({ brand: 'Ninja' }), null);
    assert.equal(icecatRequestUrl({}), null);
  });

  it('reads the high-res photo, specs, and manual, and skips a brand logo', () => {
    const sheet = parseIcecatSheet({
      msg: 'OK',
      data: {
        GeneralInfo: {
          Title: ' Ninja BlendBoss ',
          Brand: 'Ninja',
          BrandPartCode: 'DB351',
          BrandLogo: 'https://images.icecat.biz/logo.png',
          ManualPDFURL: 'https://manuals.example/db351.pdf',
          Category: { Name: { Value: 'Blenders' } },
        },
        Image: { HighPic: 'https://images.icecat.biz/logo.png' },
        Gallery: [
          { Type: 'BrandLogo', Pic: 'https://images.icecat.biz/logo.png', IsMain: 'Y' },
          { Type: 'ProductImage', Pic: 'https://images.icecat.biz/img/high/blend.jpg', IsMain: 'N' },
        ],
        FeaturesGroups: [
          {
            Features: [
              { Feature: { Name: { Value: 'Power' } }, PresentationValue: ' 1200 W ' },
              { Feature: { Name: { Value: 'Note' } }, PresentationValue: 'n/a' },
            ],
          },
        ],
        Multimedia: [{ Type: 'leaflet', Size: '0', URL: 'https://images.icecat.biz/brochure.pdf' }],
      },
    });
    assert.equal(sheet?.name, 'Ninja BlendBoss');
    assert.equal(sheet?.brand, 'Ninja');
    assert.equal(sheet?.model, 'DB351');
    assert.equal(sheet?.imageUrl, 'https://images.icecat.biz/img/high/blend.jpg');
    assert.deepEqual(sheet?.specs, [{ key: 'Power', value: '1200 W' }]);
    assert.equal(sheet?.manualUrl, 'https://manuals.example/db351.pdf');
  });

  it('treats an error envelope as a miss', () => {
    assert.equal(parseIcecatSheet({ msg: 'Error', data: {} }), null);
    assert.equal(parseIcecatSheet(null), null);
  });
});
