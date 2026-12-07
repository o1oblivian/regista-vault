import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  APP_STORE_SEARCH_URL,
  PLAY_STORE_URL,
  appStoreUrl,
  inviteShareMessage,
  inviteWebUrl,
  parseInviteLink,
  redemptionIsInactive,
  resolveInviteOrigin,
  seatsOpen,
} from './inviteMessage';

describe('inviteShareMessage', () => {
  it('shares an https invite link with the code, role and store fallbacks', () => {
    const message = inviteShareMessage('482913', 'technician');
    assert.match(message, /Join my crew on Regista/);
    assert.match(message, /Code: 482913/);
    assert.ok(message.includes(inviteWebUrl('482913', 'technician')));
    assert.match(message, /^https:\/\/regista\.app\/invite\.html\?code=482913&role=technician$/m);
    assert.equal(message.includes('regista://'), false);
    assert.ok(message.includes(APP_STORE_SEARCH_URL));
    assert.ok(message.includes(PLAY_STORE_URL));
  });

  it('uses a configured https origin and App Store id', () => {
    const message = inviteShareMessage('100001', 'partner', {
      origin: 'https://vault.example.com/',
      appleId: '1234567890',
    });
    assert.ok(message.includes('https://vault.example.com/invite.html?code=100001&role=partner'));
    assert.ok(message.includes('https://apps.apple.com/app/id1234567890'));
  });
});

describe('parseInviteLink', () => {
  it('reads an https invite page and a regista open link', () => {
    assert.deepEqual(parseInviteLink('https://regista.app/invite.html?code=482913&role=technician'), {
      code: '482913',
      role: 'technician',
    });
    assert.deepEqual(parseInviteLink('regista://join?code=100001&role=partner'), {
      code: '100001',
      role: 'partner',
    });
    assert.deepEqual(parseInviteLink('https://vault.example.com/invite?code=200002'), {
      code: '200002',
      role: 'partner',
    });
  });

  it('ignores links that are not invites or do not carry a 6-digit code', () => {
    assert.equal(parseInviteLink('https://regista.app/privacy'), null);
    assert.equal(parseInviteLink('https://regista.app/invite.html?code=123'), null);
    assert.equal(parseInviteLink('not a url'), null);
  });
});

describe('redemptionIsInactive', () => {
  it('recognises a missing server function and leaves a real refusal alone', () => {
    assert.equal(
      redemptionIsInactive('Could not find the function public.redeem_household_invite in the schema cache'),
      true,
    );
    assert.equal(redemptionIsInactive('That invite code is not valid.'), false);
    assert.equal(redemptionIsInactive('This household is full (2 of 2).'), false);
  });
});

describe('resolveInviteOrigin', () => {
  it('keeps an https origin and ignores anything else', () => {
    assert.equal(resolveInviteOrigin('https://vault.example.com/'), 'https://vault.example.com');
    assert.equal(resolveInviteOrigin('regista://join'), 'https://regista.app');
    assert.equal(resolveInviteOrigin(undefined), 'https://regista.app');
  });
});

describe('seatsOpen', () => {
  it('counts the owner toward the plan limit and stays at zero when the household is full', () => {
    assert.equal(seatsOpen(2, 1), 1);
    assert.equal(seatsOpen(2, 2), 0);
    assert.equal(seatsOpen(999, 4), 995);
  });
});

describe('appStoreUrl', () => {
  it('ignores a missing or non-numeric id', () => {
    assert.equal(appStoreUrl(undefined), APP_STORE_SEARCH_URL);
    assert.equal(appStoreUrl('regista'), APP_STORE_SEARCH_URL);
    assert.equal(appStoreUrl('42'), 'https://apps.apple.com/app/id42');
  });
});
