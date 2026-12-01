// Deletes the signed-in person's account and their cloud backup.
//
// The app cannot delete a user by itself (that needs the service role key, which must never ship in an app),
// so it calls this function with the person's own session. The function checks who is calling, removes their
// backup folder, then deletes the account. Required by the App Store for any app that lets people sign up.
//
// Deploy:  supabase functions deploy delete-account
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided to functions automatically.

import { createClient } from 'npm:@supabase/supabase-js@2';

const BUCKET = 'gearos-backups';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (request) => {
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
  const removeFolder = async (prefix: string): Promise<void> => {
    const { data: entries, error: listError } = await admin.storage.from(BUCKET).list(prefix, { limit: 1000 });
    if (listError) throw listError;

    const files: string[] = [];
    for (const entry of entries ?? []) {
      // Folders come back without an id.
      if (entry.id === null) await removeFolder(`${prefix}/${entry.name}`);
      else files.push(`${prefix}/${entry.name}`);
    }
    if (files.length > 0) {
      const { error: removeError } = await admin.storage.from(BUCKET).remove(files);
      if (removeError) throw removeError;
    }
  };

  try {
    await removeFolder(userId);
    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) throw deleteError;
    return json({ deleted: true });
  } catch (failure) {
    console.error('delete-account failed', failure);
    return json({ error: 'Could not delete the account. Try again.' }, 500);
  }
});
