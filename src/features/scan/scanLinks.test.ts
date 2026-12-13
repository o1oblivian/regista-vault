import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { linkToConfirm, webLinkOf } from './scanLinks';

describe('webLinkOf', () => {
  it('reads http and https addresses', () => {
    assert.equal(webLinkOf('https://shop.example.com/p/1')?.hostname, 'shop.example.com');
    assert.equal(webLinkOf('http://shop.example.com')?.protocol, 'http:');
  });

  it('reads a bare domain as a secure link, since a camera app would open it', () => {
    assert.equal(webLinkOf('example.com/register?m=1')?.href, 'https://example.com/register?m=1');
    assert.equal(webLinkOf('www.example.co.uk')?.hostname, 'www.example.co.uk');
  });

  it('is undefined for anything that is not a web address', () => {
    for (const text of ['', '   ', undefined, '0194644177744', 'DB351SDANZ', 'Model: DB351SDANZ', 'WIFI:S:home;;', 'mailto:a@b.co', 'javascript:alert(1)', 'ftp://example.com/x']) {
      assert.equal(webLinkOf(text), undefined, String(text));
    }
  });

  it('uses the first line only', () => {
    assert.equal(webLinkOf('https://shop.example.com/p/1\nModel: DB351SDANZ')?.hostname, 'shop.example.com');
  });
});

describe('linkToConfirm', () => {
  it('names the site without www, and says whether it is secure', () => {
    assert.deepEqual(linkToConfirm('https://www.shop.example.com/p/1'), {
      url: 'https://www.shop.example.com/p/1',
      host: 'shop.example.com',
      secure: true,
    });
    assert.equal(linkToConfirm('http://shop.example.com/p/1')?.secure, false);
  });

  it('asks about a bare domain too', () => {
    assert.equal(linkToConfirm('example.com/p')?.host, 'example.com');
  });

  it('does not ask about a maker host Regista already reads, or GS1', () => {
    assert.equal(linkToConfirm('https://www.registryourninja.com/?m=DB351SDANZ'), null);
    assert.equal(linkToConfirm('https://register.ninjakitchen.com/x'), null);
    assert.equal(linkToConfirm('https://www.sharkninja.com/register'), null);
    assert.equal(linkToConfirm('https://id.gs1.org/01/09506000134352'), null);
    assert.equal(linkToConfirm('https://www.registryourninja.com.au/'), null);
  });

  it('still asks about a plain http address on a trusted host, and about a host that only looks like one', () => {
    assert.equal(linkToConfirm('http://www.registryourninja.com/')?.secure, false);
    assert.ok(linkToConfirm('https://registryourninja.com.evil.example/'));
    assert.ok(linkToConfirm('https://notgs1.org.example.com/'));
    assert.ok(linkToConfirm('https://evilninjakitchen.example/'));
  });

  it('is null for text that is not a web link', () => {
    assert.equal(linkToConfirm(undefined), null);
    assert.equal(linkToConfirm('4006381333931'), null);
    assert.equal(linkToConfirm('Model: DB351SDANZ'), null);
  });
});
