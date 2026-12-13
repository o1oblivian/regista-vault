import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { cleanText, decodeEntities, escapeHtml } from './htmlText';

describe('escapeHtml', () => {
  it('escapes the characters that can open a tag or close an attribute', () => {
    assert.equal(escapeHtml(`<b class="x">Tom & Jerry</b>`), '&lt;b class=&quot;x&quot;&gt;Tom &amp; Jerry&lt;/b&gt;');
  });

  it('escapes an ampersand once, before the entities it adds', () => {
    assert.equal(escapeHtml('A &amp; B'), 'A &amp;amp; B');
  });

  it('turns numbers into text and null or undefined into nothing', () => {
    assert.equal(escapeHtml(42), '42');
    assert.equal(escapeHtml(null), '');
    assert.equal(escapeHtml(undefined), '');
  });
});

describe('decodeEntities', () => {
  it('decodes the references a store page sends in a product title', () => {
    assert.equal(decodeEntities('Stronger With You &ndash; Eau de Parfum'), 'Stronger With You – Eau de Parfum');
    assert.equal(decodeEntities('Dolce &amp; Gabbana'), 'Dolce & Gabbana');
    assert.equal(decodeEntities('Men&#39;s Progrid Omni 9'), "Men's Progrid Omni 9");
    assert.equal(decodeEntities('Men&apos;s &quot;Classic&quot;'), 'Men\'s "Classic"');
    assert.equal(decodeEntities('Smeg&nbsp;Kettle'), 'Smeg Kettle');
  });

  it('decodes numeric references in decimal and hex, and accented letters', () => {
    assert.equal(decodeEntities('Cr&#232;me &#x2013; 50&#160;ml'), 'Crème – 50 ml');
    assert.equal(decodeEntities('Caf&eacute; &amp; Cr&egrave;me Br&ucirc;l&eacute;e'), 'Café & Crème Brûlée');
    assert.equal(decodeEntities('&AElig;ther'), 'Æther');
    assert.equal(decodeEntities('Chanel N&deg;5 &reg; &trade;'), 'Chanel N°5 ® ™');
  });

  it('decodes a value that was escaped twice', () => {
    assert.equal(decodeEntities('Black &amp;amp; Decker'), 'Black & Decker');
    assert.equal(decodeEntities('A &amp;ndash; B'), 'A – B');
  });

  it('leaves text that only looks like a reference alone', () => {
    assert.equal(decodeEntities('AT&T;'), 'AT&T;');
    assert.equal(decodeEntities('R&D and Q&A'), 'R&D and Q&A');
    assert.equal(decodeEntities('Fish &chips; Co'), 'Fish &chips; Co');
    assert.equal(decodeEntities('&toString; &valueOf;'), '&toString; &valueOf;');
    assert.equal(decodeEntities('&#0; &#xD800; stays'), '&#0; &#xD800; stays');
  });

  it('does not change a plain name', () => {
    assert.equal(decodeEntities('Saucony Progrid Omni 9'), 'Saucony Progrid Omni 9');
    assert.equal(decodeEntities(''), '');
  });
});

describe('cleanText', () => {
  it('decodes, strips tags and collapses whitespace', () => {
    assert.equal(cleanText('  <p>Warm&nbsp;woods &amp; <b>rum</b></p>\n  with   cedar '), 'Warm woods & rum with cedar');
  });

  it('strips markup that arrived as escaped entities', () => {
    assert.equal(cleanText('&lt;p&gt;Earthy &amp;amp; Woody&lt;/p&gt;'), 'Earthy & Woody');
  });

  it('removes soft hyphens and zero-width characters', () => {
    assert.equal(cleanText('Prog\u00adrid\u200b Omni'), 'Progrid Omni');
  });

  it('keeps a plain less-than sign', () => {
    assert.equal(cleanText('Under 5 < 10 kg'), 'Under 5 < 10 kg');
  });
});
