import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  APP_STORE_SEARCH_URL,
  PLAY_STORE_URL,
  appStoreUrl,
  inviteShareMessage,
  inviteWebUrl,
  memberLine,
  inviteCode,
  inviteCodeDraft,
  parseInviteLink,
  redemptionIsInactive,
  resolveInviteOrigin,
  savedDeviceName,
  seatsOpen,
} from './inviteMessage';

describe('inviteShareMessage', () => {
  it('shares an https invite link with the code, role and store fallbacks', () => {
    const message = inviteShareMessage('482913017265', 'technician');
    assert.match(message, /Join my crew on Regista/);
    assert.match(message, /Code: 482913017265/);
    assert.ok(message.includes(inviteWebUrl('482913017265', 'technician')));
    assert.match(message, /^https:\/\/regista\.app\/invite\.html\?code=482913017265&role=technician$/m);
    assert.equal(message.includes('regista://'), false);
    assert.ok(message.includes(APP_STORE_SEARCH_URL));
    assert.ok(message.includes(PLAY_STORE_URL));
  });

  it('uses a configured https origin and App Store id', () => {
    const message = inviteShareMessage('100001992837', 'partner', {
      origin: 'https://vault.example.com/',
      appleId: '1234567890',
    });
    assert.ok(message.includes('https://vault.example.com/invite.html?code=100001992837&role=partner'));
    assert.ok(message.includes('https://apps.apple.com/app/id1234567890'));
  });
});

describe('inviteCode', () => {
  it('accepts a new 12-digit code and a 6-digit code already in the wild', () => {
    assert.equal(inviteCode('4829 1301 7265'), '482913017265');
    assert.equal(inviteCode('482913'), '482913');
    assert.equal(inviteCode('12345'), '');
    assert.equal(inviteCodeDraft('48291301726599'), '482913017265');
  });
});

describe('parseInviteLink', () => {
  it('reads an https invite page and a regista open link', () => {
    assert.deepEqual(parseInviteLink('https://regista.app/invite.html?code=482913017265&role=technician'), {
      code: '482913017265',
      role: 'technician',
    });
    assert.deepEqual(parseInviteLink('regista://join?code=100001992837&role=partner'), {
      code: '100001992837',
      role: 'partner',
    });
    assert.deepEqual(parseInviteLink('https://vault.example.com/invite?code=200002118374'), {
      code: '200002118374',
      role: 'partner',
    });
  });

  it('still reads a 6-digit code that was shared before invites grew', () => {
    assert.deepEqual(parseInviteLink('https://regista.app/invite.html?code=482913&role=technician'), {
      code: '482913',
      role: 'technician',
    });
  });

  it('ignores links that are not invites or do not carry a 6- or 12-digit code', () => {
    assert.equal(parseInviteLink('https://regista.app/privacy'), null);
    assert.equal(parseInviteLink('https://regista.app/invite.html?code=123'), null);
    assert.equal(parseInviteLink('https://regista.app/invite.html?code=12345678901'), null);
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

describe('savedDeviceName', () => {
  it('drops the placeholder that the screen adds itself', () => {
    assert.equal(savedDeviceName('This device'), '');
    assert.equal(savedDeviceName('  THIS DEVICE  '), '');
    assert.equal(savedDeviceName(''), '');
    assert.equal(savedDeviceName(null), '');
  });

  it('keeps a real device name', () => {
    assert.equal(savedDeviceName('Pixel 8'), 'Pixel 8');
  });
});

describe('memberLine', () => {
  const owner = {
    userId: 'owner-1',
    role: 'owner',
    displayName: '',
    deviceName: '',
    email: 'path102@yahoo.com',
  };

  it('uses the role and email when no name was saved', () => {
    assert.deepEqual(memberLine(owner, 'someone-else'), {
      title: 'Owner · path102@yahoo.com',
      subtitle: 'Pays for the plan. Can invite while a seat is open.',
    });
  });

  it('adds This device only on the signed-in account, and ignores a stored placeholder', () => {
    assert.deepEqual(memberLine({ ...owner, deviceName: 'This device' }, 'owner-1'), {
      title: 'Owner · path102@yahoo.com',
      subtitle: 'This device\nPays for the plan. Can invite while a seat is open.',
    });
    assert.deepEqual(memberLine({ ...owner, deviceName: 'This device' }, 'partner-1'), {
      title: 'Owner · path102@yahoo.com',
      subtitle: 'Pays for the plan. Can invite while a seat is open.',
    });
  });

  it('keeps a saved name as the title and marks a partner on their own phone', () => {
    const partner = {
      userId: 'partner-1',
      role: 'partner',
      displayName: 'Path',
      deviceName: 'This device',
      email: 'path@example.com',
    };
    assert.deepEqual(memberLine(partner, 'partner-1'), {
      title: 'Path',
      subtitle: "Partner · This device\nCan use this household's items. Cannot buy or invite.",
    });
    assert.deepEqual(memberLine(partner, 'owner-1'), {
      title: 'Path',
      subtitle: "Partner\nCan use this household's items. Cannot buy or invite.",
    });
  });

  it('keeps a real device name and still marks only this phone', () => {
    assert.deepEqual(
      memberLine(
        { userId: 'tech-1', role: 'technician', displayName: 'Sam', deviceName: 'Pixel 8', email: 'sam@example.com' },
        'tech-1',
      ),
      { title: 'Sam', subtitle: "Technician · Pixel 8 · This device\nCan use this crew's records. Cannot buy or invite." },
    );
  });
});
