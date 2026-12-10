import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { inferSpec, detectCategoryFromText } from './specHeuristics';

describe('every personal category can be detected from a name', () => {
  it('files wine and spirits', () => {
    for (const title of ['Penfolds Grange 2018 red wine', 'Moet & Chandon champagne', 'Glenfiddich 18 whisky', 'Hendricks gin 700ml']) {
      assert.equal(detectCategoryFromText(title), 'wine', title);
    }
  });

  it('files art and collectibles, and no longer files art as jewellery', () => {
    for (const title of ['Signed lithograph 7/25', 'Bronze sculpture', 'Oil painting of the harbour', 'Star Wars memorabilia', 'Limited collectible figurine']) {
      assert.equal(detectCategoryFromText(title), 'collectibles', title);
    }
    assert.equal(detectCategoryFromText('Cartier Love bracelet'), 'jewellery');
    assert.equal(detectCategoryFromText('Diamond ring'), 'jewellery');
  });

  it('files tailored clothing', () => {
    for (const title of ['Loro Piana cashmere overcoat', 'Tom Ford wool suit', 'Burberry trench coat', 'Acne Studios hoodie', 'Levis 501 jeans']) {
      assert.equal(detectCategoryFromText(title), 'apparel', title);
    }
  });

  it('lets the narrower category win', () => {
    assert.equal(detectCategoryFromText('Vintec wine fridge'), 'appliances');
    assert.equal(detectCategoryFromText('Church dress shoes'), 'footwear');
    assert.equal(detectCategoryFromText('Omega dress watch'), 'watches');
    assert.equal(detectCategoryFromText('Wine glass'), 'wine');
    assert.equal(detectCategoryFromText('Zzqx unit'), undefined);
  });

  it('says which category it chose, in the app\'s own spelling', () => {
    assert.match(inferSpec('Cartier Love bracelet').basis, /jewellery and valuables/);
    assert.equal(inferSpec('Penfolds Grange red wine').spec.category, 'wine');
    assert.equal(inferSpec('Loro Piana cashmere overcoat').spec.category, 'apparel');
  });
});
