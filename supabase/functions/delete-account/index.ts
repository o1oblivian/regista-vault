// Deletes the signed-in person's account and their cloud backup.
//
// The app cannot delete a user by itself (that needs the service role key, which must never ship in an app),
// so it calls this function with the person's own session. The function checks who is calling, removes their
// backup folder, then deletes the account. Required by the App Store for any app that lets people sign up.
//
// Deploy:  supabase functions deploy delete-account
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided to functions automatically.

import { createClient } from 'npm:@supabase/supabase-js@2';

const BUCKETS = ['vault-backups', 'gearos-backups'];

// A browser (the web preview) asks permission with an OPTIONS request before it sends the POST. Without these
// headers that request fails and the real one is never sent. The call is still gated on the caller's own session.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  const authorization = request.headers.get('Authorization');
  if (!authorization) return json({ error: 'Sign in first.' }, 401);

  const url = Deno.env.get('SUPABASE_URL')!;
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
  });
  const { data, error } = await asUser.auth.getUser();
  if (error || !data.user) return json({ error: 'Sign in first.' }, 401);

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const userId = data.user.id;

  // Remove everything under <user id>/, folder by folder.
  const removeFolder = async (bucket: string, prefix: string): Promise<void> => {
    const { data: entries, error: listError } = await admin.storage.from(bucket).list(prefix, { limit: 1000 });
    if (listError) throw listError;

    const files: string[] = [];
    for (const entry of entries ?? []) {
      // Folders come back without an id.
      if (entry.id === null) await removeFolder(bucket, `${prefix}/${entry.name}`);
      else files.push(`${prefix}/${entry.name}`);
    }
    if (files.length > 0) {
      const { error: removeError } = await admin.storage.from(bucket).remove(files);
      if (removeError) throw removeError;
    }
  };

  try {
    for (const bucket of BUCKETS) {
      try {
        await removeFolder(bucket, userId);
      } catch (failure) {
        const text = `${(failure as { message?: string } | null)?.message ?? failure}`;
        if (/bucket not found/i.test(text)) continue;
        throw failure;
      }
    }
    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) throw deleteError;
    return json({ deleted: true });
  } catch (failure) {
    console.error('delete-account failed', failure);
    return json({ error: 'Could not delete the account. Try again.' }, 500);
  }
});
