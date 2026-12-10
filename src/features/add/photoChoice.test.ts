import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { choosePhoto } from './photoChoice';

describe('choosePhoto', () => {
  const stock = 'https://images.example.com/stock-speaker.jpg';

  it('uses the first real photo, and says it is not a stand-in', () => {
    assert.deepEqual(choosePhoto({ own: ['https://a.example.com/p.png', 'https://b.example.com/p.png'], standIn: stock }), {
      uri: 'https://a.example.com/p.png',
      isStandIn: false,
    });
  });

  it('skips blank entries, and photos that failed to load', () => {
    assert.deepEqual(choosePhoto({ own: [undefined, '', 'https://a.example.com/p.png', 'https://b.example.com/p.png'], standIn: stock, failed: ['https://a.example.com/p.png'] }), {
      uri: 'https://b.example.com/p.png',
      isStandIn: false,
    });
  });

  it('falls back to the labelled stand-in when there is no real photo or none loads', () => {
    assert.deepEqual(choosePhoto({ own: [undefined], standIn: stock }), { uri: stock, isStandIn: true });
    assert.deepEqual(choosePhoto({ own: ['https://a.example.com/p.png'], standIn: stock, failed: ['https://a.example.com/p.png'] }), { uri: stock, isStandIn: true });
  });

  it('shows nothing when even the stand-in is missing or failed', () => {
    assert.equal(choosePhoto({ own: [] }), null);
    assert.equal(choosePhoto({ own: [], standIn: stock, failed: [stock] }), null);
    assert.equal(choosePhoto({ own: [undefined], standIn: '' }), null);
  });
});
