// Live check of RLS, the sync RPCs and the vault-documents bucket. Needs Confirm email turned OFF in Supabase auth.
// Run:  node supabase/tests/rls.check.cjs   (reads EXPO_PUBLIC_SUPABASE_URL / _ANON_KEY from the environment or .env)
require('fs').existsSync('.env') && require('fs').readFileSync('.env', 'utf8').split(/\r?\n/).forEach((l) => { const m = l.match(/^([A-Z_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2]; });
const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL;
const KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const stamp = Date.now();
let pass = 0, fail = 0;

function check(name, ok, detail) {
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  -> ' + JSON.stringify(detail)}`);
}

async function api(method, path, { token, body, headers = {}, raw } = {}) {
  const res = await fetch(URL_ + path, {
    method,
    headers: { apikey: KEY, Authorization: `Bearer ${token ?? KEY}`, ...(raw ? {} : { 'Content-Type': 'application/json' }), ...headers },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, json };
}

async function signUp(tag) {
  const email = `regista.rls.${tag}.${stamp}@mailinator.com`;
  const r = await api('POST', '/auth/v1/signup', { body: { email, password: 'Test-pass-12345!' } });
  if (!r.json.access_token) throw new Error('signup gave no session: ' + JSON.stringify(r.json).slice(0, 300));
  return { id: r.json.user.id, token: r.json.access_token, email };
}

const rpc = (fn, token, body) => api('POST', `/rest/v1/rpc/${fn}`, { token, body });
const rows = (r) => (Array.isArray(r.json) ? r.json : null);

(async () => {
  const A = await signUp('a');
  const B = await signUp('b');
  console.log('users created:', A.email, B.email);

  // --- workspace creation
  const wsRes = await api('POST', '/rest/v1/workspaces', {
    token: A.token, headers: { Prefer: 'return=representation' },
    body: { name: 'Test household', type: 'residential', plan_tier: 'solo', max_seats: 1, owner_id: A.id },
  });
  const WS = rows(wsRes)?.[0]?.id;
  check('A creates a workspace they own', wsRes.status === 201 && !!WS, wsRes);
  const mem = await api('GET', `/rest/v1/workspace_members?workspace_id=eq.${WS}&select=user_id,role`, { token: A.token });
  check('creator became owner member automatically', rows(mem)?.length === 1 && rows(mem)[0].role === 'owner', mem);

  const forged = await api('POST', '/rest/v1/workspaces', {
    token: B.token, body: { name: 'Forged', type: 'residential', plan_tier: 'solo', owner_id: A.id },
  });
  check('B cannot create a workspace owned by A', forged.status >= 400, forged);

  // --- first pull is empty
  const pull0 = await rpc('pull_workspace_changes', A.token, { workspace_id: WS, last_pulled_at: 0 });
  check('A first pull works and is empty', pull0.status === 200 && pull0.json.changes.assets.created.length === 0 && typeof pull0.json.timestamp === 'number', pull0);
  const t0 = pull0.json?.timestamp;

  // --- A pushes one of each, in the phone's shape (epoch ms, snake_case, extra local columns present)
  const now = Date.now();
  const assetRow = {
    id: `asset_t${stamp}`, workspace_id: WS, name: 'Rolex Submariner', brand: 'Rolex', model_number: '126610LN', category: 'watches',
    serial_number: 'ABC123', purchase_price_cents: 1500000, currency: 'AUD', purchase_date: '2024-03-01', warranty_end_date: '2029-03-01',
    warranty_provider: null, location: 'Safe', status: 'verified', specs_json: '{"case":"41mm"}', maintenance_interval_days: 3650,
    next_service_date: null, service_notes: null, store: 'Hardy Brothers', item_type: null, tax_class: 'collectible', work_use_pct: 100,
    gst_cents: 136364, created_at: now, updated_at: now, deleted_at: null, some_unknown_local_column: 'ignored',
  };
  const docRow = { id: `doc_t${stamp}`, asset_id: assetRow.id, kind: 'receipt', title: 'Receipt', mime_type: 'application/pdf', size_bytes: 1234, created_at: now, updated_at: now, deleted_at: null };
  const svcRow = { id: `svc_t${stamp}`, asset_id: assetRow.id, title: 'Service', due_date: '2027-03-01', completed_date: null, cost_cents: 90000, notes: 'n', created_at: now, updated_at: now };
  const push1 = await rpc('push_workspace_changes', A.token, {
    workspace_id: WS,
    changes: {
      assets: { created: [assetRow], updated: [], deleted: [] },
      documents: { created: [docRow], updated: [], deleted: [] },
      maintenance_logs: { created: [svcRow], updated: [], deleted: [] },
    },
  });
  check('A pushes an asset, document and service record', push1.status === 204 || push1.status === 200, push1);

  // --- A pulls everything back
  const pull1 = await rpc('pull_workspace_changes', A.token, { workspace_id: WS, last_pulled_at: 0 });
  const c = pull1.json?.changes;
  check('A first pull returns all three as created', c?.assets.created.length === 1 && c?.documents.created.length === 1 && c?.maintenance_logs.created.length === 1, pull1);
  const got = c?.assets.created[0];
  check('pulled asset is in the phone shape (epoch ms, no server columns)',
    got && typeof got.created_at === 'number' && got.created_at === now && got.deleted_at === null && !('purged' in got) && !('server_modified_at' in got) && got.name === 'Rolex Submariner' && got.purchase_date === '2024-03-01' && got.workspace_id === WS, got);

  const pull2 = await rpc('pull_workspace_changes', A.token, { workspace_id: WS, last_pulled_at: t0 });
  check('pull since the first cursor returns the new rows', pull2.json?.changes.assets.created.length === 1, pull2);
  const t1 = pull1.json.timestamp;
  const pull3 = await rpc('pull_workspace_changes', A.token, { workspace_id: WS, last_pulled_at: t1 });
  check('pull since the latest cursor returns nothing', pull3.json?.changes.assets.created.length + pull3.json?.changes.assets.updated.length === 0, pull3);

  // --- update: newer wins, older ignored
  const upd = { ...assetRow, name: 'Rolex Sub (edited)', updated_at: now + 5000 };
  await rpc('push_workspace_changes', A.token, { workspace_id: WS, changes: { assets: { created: [], updated: [upd], deleted: [] } } });
  const stale = { ...assetRow, name: 'STALE', updated_at: now + 1000 };
  await rpc('push_workspace_changes', A.token, { workspace_id: WS, changes: { assets: { created: [], updated: [stale], deleted: [] } } });
  const pull4 = await rpc('pull_workspace_changes', A.token, { workspace_id: WS, last_pulled_at: t1 });
  const upRow = pull4.json?.changes.assets.updated[0];
  check('newer edit applies as "updated", stale edit is ignored', upRow?.name === 'Rolex Sub (edited)', pull4);

  // --- B is locked out of everything
  const bAssets = await api('GET', '/rest/v1/assets?select=id', { token: B.token });
  check('B sees no assets', rows(bAssets)?.length === 0, bAssets);
  const bWs = await api('GET', '/rest/v1/workspaces?select=id', { token: B.token });
  check('B sees no workspaces', rows(bWs)?.length === 0, bWs);
  const bPull = await rpc('pull_workspace_changes', B.token, { workspace_id: WS, last_pulled_at: 0 });
  check('B cannot pull A\'s workspace', bPull.status >= 400 && bPull.json?.code === '42501', bPull);
  const bPush = await rpc('push_workspace_changes', B.token, { workspace_id: WS, changes: { assets: { created: [{ ...assetRow, id: 'asset_evil' }], updated: [], deleted: [] } } });
  check('B cannot push into A\'s workspace', bPush.status >= 400 && bPush.json?.code === '42501', bPush);
  const bInsert = await api('POST', '/rest/v1/assets', { token: B.token, body: { ...assetRow, id: 'asset_evil2', some_unknown_local_column: undefined, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), deleted_at: null } });
  check('B cannot insert a row directly into A\'s workspace', bInsert.status >= 400, bInsert);
  const bAddSelf = await api('POST', '/rest/v1/workspace_members', { token: B.token, body: { workspace_id: WS, user_id: B.id, role: 'partner' } });
  check('B cannot add themselves as a member', bAddSelf.status >= 400, bAddSelf);

  // --- B own workspace: reusing A's asset id must not overwrite or leak
  const bWsRes = await api('POST', '/rest/v1/workspaces', { token: B.token, headers: { Prefer: 'return=representation' }, body: { name: 'B home', type: 'residential', plan_tier: 'solo', owner_id: B.id } });
  const BWS = rows(bWsRes)?.[0]?.id;
  check('B creates their own workspace', !!BWS, bWsRes);
  await rpc('push_workspace_changes', B.token, { workspace_id: BWS, changes: { assets: { created: [], updated: [{ ...assetRow, name: 'HIJACK', updated_at: now + 999999 }], deleted: [] } } });
  const aAfter = await api('GET', `/rest/v1/assets?id=eq.${assetRow.id}&select=name,workspace_id`, { token: A.token });
  check('B reusing A\'s asset id changes nothing in A\'s workspace', rows(aAfter)?.[0]?.name === 'Rolex Sub (edited)' && rows(aAfter)[0].workspace_id === WS, aAfter);
  const bOwn = await api('GET', '/rest/v1/assets?select=id', { token: B.token });
  check('and does not create a copy in B\'s workspace', rows(bOwn)?.length === 0, bOwn);

  // --- seats: solo = 1 seat
  const seatFull = await api('POST', '/rest/v1/workspace_members', { token: A.token, body: { workspace_id: WS, user_id: B.id, role: 'partner' } });
  check('adding a second member to a 1-seat workspace is refused', seatFull.status >= 400, seatFull);
  const up2 = await api('PATCH', `/rest/v1/workspaces?id=eq.${WS}`, { token: A.token, headers: { Prefer: 'return=representation' }, body: { max_seats: 2, plan_tier: 'duo' } });
  check('owner can raise the seat limit', rows(up2)?.[0]?.max_seats === 2, up2);
  const bTry = await api('PATCH', `/rest/v1/workspaces?id=eq.${WS}`, { token: B.token, headers: { Prefer: 'return=representation' }, body: { max_seats: 99 } });
  check('a non-member cannot change the workspace', rows(bTry)?.length === 0 || bTry.status >= 400, bTry);
  const addB = await api('POST', '/rest/v1/workspace_members', { token: A.token, headers: { Prefer: 'return=representation' }, body: { workspace_id: WS, user_id: B.id, role: 'partner', device_name: 'B phone' } });
  check('owner adds B as partner once a seat is free', addB.status === 201, addB);
  const bPull2 = await rpc('pull_workspace_changes', B.token, { workspace_id: WS, last_pulled_at: 0 });
  check('B can now pull A\'s data', bPull2.status === 200 && bPull2.json.changes.assets.created.length === 1, bPull2);
  const bPromote = await api('PATCH', `/rest/v1/workspace_members?workspace_id=eq.${WS}&user_id=eq.${B.id}`, { token: B.token, headers: { Prefer: 'return=representation' }, body: { role: 'owner' } });
  check('a partner cannot promote themselves to owner', rows(bPromote)?.length === 0 || bPromote.status >= 400, bPromote);

  // --- permanent delete: tombstone reaches other devices, children follow
  const tBefore = bPull2.json.timestamp;
  await rpc('push_workspace_changes', A.token, { workspace_id: WS, changes: { assets: { created: [], updated: [], deleted: [assetRow.id] } } });
  const bPull3 = await rpc('pull_workspace_changes', B.token, { workspace_id: WS, last_pulled_at: tBefore });
  const ch = bPull3.json?.changes;
  check('permanent delete reaches B as a deleted id, with its document and service record',
    ch?.assets.deleted[0] === assetRow.id && ch.documents.deleted[0] === docRow.id && ch.maintenance_logs.deleted[0] === svcRow.id && ch.assets.updated.length === 0, bPull3);
  const bPull4 = await rpc('pull_workspace_changes', B.token, { workspace_id: WS, last_pulled_at: 0 });
  check('a fresh device does not receive the deleted item at all', bPull4.json?.changes.assets.created.length === 0, bPull4);

  // --- bin (soft delete): arrives as an update with deleted_at set, not as a deletion
  const bin = { ...assetRow, id: `asset_bin${stamp}`, name: 'Binned', updated_at: now + 10, deleted_at: now + 10 };
  await rpc('push_workspace_changes', A.token, { workspace_id: WS, changes: { assets: { created: [bin], updated: [], deleted: [] } } });
  const bPull5 = await rpc('pull_workspace_changes', B.token, { workspace_id: WS, last_pulled_at: 0 });
  const binned = bPull5.json?.changes.assets.created.find((r) => r.id === bin.id);
  check('a binned item syncs as a row with deleted_at set', binned && binned.deleted_at === now + 10, bPull5);

  // --- storage
  const path = `${WS}/${stamp}/test.pdf`;
  const pdf = Buffer.from('%PDF-1.4 test');
  const up = (token, p) => api('POST', `/storage/v1/object/vault-documents/${p}`, { token, raw: pdf, headers: { 'Content-Type': 'application/pdf' } });
  const aUp = await up(A.token, path);
  check('A uploads into their workspace folder', aUp.status === 200, aUp);
  const outsider = await signUp('c');
  const cUp = await up(outsider.token, `${WS}/${stamp}/evil.pdf`);
  check('a non-member cannot upload into A\'s workspace folder', cUp.status >= 400, cUp);
  const aWrong = await up(A.token, `${A.id}/${stamp}/wrong.pdf`);
  check('A cannot upload outside a workspace folder they belong to', aWrong.status >= 400, aWrong);
  const aBadPath = await up(A.token, `loose-${stamp}.pdf`);
  check('a file in the bucket root is refused', aBadPath.status >= 400, aBadPath);
  const dl = (token) => fetch(`${URL_}/storage/v1/object/authenticated/vault-documents/${path}`, { headers: { apikey: KEY, Authorization: `Bearer ${token}` } });
  check('B (a member) can read the file', (await dl(B.token)).status === 200, null);
  check('a non-member cannot read the file', (await dl(outsider.token)).status >= 400, null);
  check('a signed-out caller cannot read the file', (await fetch(`${URL_}/storage/v1/object/public/vault-documents/${path}`)).status >= 400, null);
  const badType = await api('POST', `/storage/v1/object/vault-documents/${WS}/${stamp}/x.exe`, { token: A.token, raw: pdf, headers: { 'Content-Type': 'application/x-msdownload' } });
  check('a disallowed file type is refused', badType.status >= 400, badType);

  // --- documents.storage_path must sit inside the workspace
  const badDoc = await rpc('push_workspace_changes', A.token, { workspace_id: WS, changes: { documents: { created: [{ ...docRow, id: `doc_bad${stamp}`, asset_id: bin.id, storage_path: `${BWS}/x.pdf` }], updated: [], deleted: [] } } });
  check('a document pointing at another workspace\'s folder is refused', badDoc.status >= 400, badDoc);

  // --- cleanup: files, then workspaces (cascades records and members)
  await api('DELETE', `/storage/v1/object/vault-documents/${path}`, { token: A.token });
  const del = await api('DELETE', `/rest/v1/workspaces?id=eq.${WS}`, { token: A.token, headers: { Prefer: 'return=representation' } });
  check('owner deletes the workspace (cascade)', rows(del)?.length === 1, del);
  await api('DELETE', `/rest/v1/workspaces?id=eq.${BWS}`, { token: B.token });
  const left = await api('GET', `/rest/v1/assets?select=id`, { token: A.token });
  check('cascade removed the records', rows(left)?.length === 0, left);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(2); });
