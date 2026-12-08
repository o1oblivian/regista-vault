import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { leaveAddFlow, type AddFlowNav } from './addFlowNav';

function fakeNav(canDismiss: boolean) {
  const calls: string[] = [];
  const nav: AddFlowNav = {
    canDismiss: () => canDismiss,
    dismissAll: () => void calls.push('dismissAll'),
    push: (href) => void calls.push(`push ${JSON.stringify(href)}`),
  };
  return { nav, calls };
}

describe('leaveAddFlow', () => {
  it('closes every modal so the person is not left on the Add search', () => {
    const { nav, calls } = fakeNav(true);
    leaveAddFlow(nav);
    assert.deepEqual(calls, ['dismissAll']);
  });

  it('opens the saved item on top of the tabs afterwards', () => {
    const { nav, calls } = fakeNav(true);
    leaveAddFlow(nav, { pathname: '/asset/[id]', params: { id: 'a1' } });
    assert.deepEqual(calls, ['dismissAll', 'push {"pathname":"/asset/[id]","params":{"id":"a1"}}']);
  });

  it('does not dismiss when there is nothing to close', () => {
    const { nav, calls } = fakeNav(false);
    leaveAddFlow(nav, { pathname: '/asset/[id]', params: { id: 'a1' } });
    assert.deepEqual(calls, ['push {"pathname":"/asset/[id]","params":{"id":"a1"}}']);
  });
});
