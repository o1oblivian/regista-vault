import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { notificationAccessAfterAsk } from './notificationAccess';

describe('notification permission after asking', () => {
  it('stops when the phone says yes', () => {
    assert.equal(notificationAccessAfterAsk({ granted: true, canAskAgain: false, platform: 'android' }), 'granted');
  });

  it('opens settings when the phone will not ask again, and whenever Android still says no', () => {
    assert.equal(notificationAccessAfterAsk({ granted: false, canAskAgain: false, platform: 'ios' }), 'open-settings');
    assert.equal(notificationAccessAfterAsk({ granted: false, canAskAgain: true, platform: 'android' }), 'open-settings');
    assert.equal(notificationAccessAfterAsk({ granted: false, canAskAgain: false, platform: 'android' }), 'open-settings');
  });

  it('leaves an iPhone that can still ask on the button', () => {
    assert.equal(notificationAccessAfterAsk({ granted: false, canAskAgain: true, platform: 'ios' }), 'denied');
    assert.equal(notificationAccessAfterAsk({ granted: false, platform: 'ios' }), 'denied');
    assert.equal(notificationAccessAfterAsk({ granted: false, canAskAgain: true, platform: 'web' }), 'denied');
  });
});
