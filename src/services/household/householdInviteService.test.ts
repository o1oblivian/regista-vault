import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { inviteRpcArgs } from './inviteTarget';

describe('invite targeting', () => {
  it('sends the active workspace id, not a workspace chosen by age', () => {
    assert.deepEqual(inviteRpcArgs('482913017265', 'partner', 'active-ws'), {
      p_code: '482913017265',
      p_role: 'partner',
      p_workspace_id: 'active-ws',
    });
    assert.deepEqual(inviteRpcArgs('193847265019', 'technician', 'fleet-ws'), {
      p_code: '193847265019',
      p_role: 'technician',
      p_workspace_id: 'fleet-ws',
    });
  });
});
