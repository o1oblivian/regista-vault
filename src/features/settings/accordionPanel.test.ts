import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { nextSettingsPanel } from './accordionPanel';

describe('settings accordion', () => {
  it('opens the tapped panel and closes whichever one was open', () => {
    assert.equal(nextSettingsPanel(null, 'currency'), 'currency');
    assert.equal(nextSettingsPanel('currency', 'theme'), 'theme');
  });

  it('closes the open panel when it is tapped again', () => {
    assert.equal(nextSettingsPanel('theme', 'theme'), null);
  });
});
