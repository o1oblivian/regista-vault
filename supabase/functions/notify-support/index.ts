// Emails each new support request to the support inbox.
//
// The app writes a message to the support_requests table (submit_support_request). A Database Webhook on that
// table calls this function for every new row. The function sends the message to the inbox with the sender's
// address as Reply-To, so pressing Reply writes straight to them, and stamps notified_at on the row. A row with
// no notified_at never reached the inbox (see the query in docs/BACKEND_SETUP.md). When RESEND_FROM is set to an
// address on a domain verified with Resend, the sender also gets a receipt with their reference number.
//
// No address is stored in the app. The inbox lives only in this function's secrets.
//
// Deploy:  supabase functions deploy notify-support --no-verify-jwt
//   (The caller is the database, not a signed-in person. It proves itself with the shared secret below.)
// Secrets: supabase secrets set RESEND_API_KEY=... SUPPORT_INBOX=you@example.com SUPPORT_WEBHOOK_SECRET=<long random>
//   Optional: RESEND_FROM="Regista Support <support@your-domain>"  (a verified domain; enables the receipt to the sender)
// Webhook: Dashboard > Database > Webhooks > Create: table support_requests, event Insert, type Supabase Edge
//   Functions, function notify-support, and an HTTP header  x-webhook-secret: <the same secret>.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided to functions automatically.

import { createClient } from 'npm:@supabase/supabase-js@2';

import { buildAckEmail, buildInboxEmail, sameSecret, type Email, type SupportRow } from './compose.ts';

// Without a verified domain Resend only delivers from its own test sender, and only to the account owner's address.
const TEST_SENDER = 'Regista Support <onboarding@resend.dev>';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function send(apiKey: string, from: string, email: Email): Promise<string | null> {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [email.to],
      subject: email.subject,
      text: email.text,
      html: email.html,
      ...(email.replyTo ? { reply_to: email.replyTo } : {}),
    }),
  });
  if (response.ok) return null;
  return `Resend ${response.status}: ${(await response.text()).slice(0, 300)}`;
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  const secret = Deno.env.get('SUPPORT_WEBHOOK_SECRET') ?? '';
  if (secret.length < 16 || !sameSecret(request.headers.get('x-webhook-secret'), secret)) {
    return json({ error: 'Not allowed.' }, 401);
  }

  let payload: { type?: string; record?: Partial<SupportRow> & { id?: string } };
  try {
    payload = await request.json();
  } catch {
    return json({ error: 'Send JSON.' }, 400);
  }
  const record = payload.record;
  if (payload.type !== 'INSERT' || !record?.id || typeof record.ticket_no !== 'number' || !record.reply_email || !record.message) {
    return json({ skipped: true });
  }
  const row = record as SupportRow & { id: string };
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const apiKey = Deno.env.get('RESEND_API_KEY');
  const inbox = Deno.env.get('SUPPORT_INBOX');
  if (!apiKey || !inbox) {
    const reason = 'Not set up: RESEND_API_KEY and SUPPORT_INBOX are required.';
    await admin.from('support_requests').update({ notify_error: reason }).eq('id', row.id);
    return json({ error: reason }, 500);
  }
  const from = Deno.env.get('RESEND_FROM');

  const failure = await send(apiKey, from ?? TEST_SENDER, buildInboxEmail(row, inbox));
  if (failure) {
    console.error('notify-support: inbox email failed', failure);
    await admin.from('support_requests').update({ notify_error: failure }).eq('id', row.id);
    // A 500 makes it visible in the webhook log. The row stays unsent, so it can be found and retried.
    return json({ error: 'Could not send.' }, 500);
  }

  const stamped = await admin
    .from('support_requests')
    .update({ notified_at: new Date().toISOString(), notify_error: null })
    .eq('id', row.id);
  // The email has already gone. A failed stamp must not make the database retry, or the inbox gets a second copy.
  if (stamped.error) console.error('notify-support: could not mark the message sent', stamped.error.message);

  // The receipt is a courtesy: a failure here never undoes the notification above.
  if (from) {
    const ackFailure = await send(apiKey, from, buildAckEmail(row));
    if (ackFailure) console.warn('notify-support: receipt to sender failed', ackFailure);
  }
  return json({ sent: true });
});
