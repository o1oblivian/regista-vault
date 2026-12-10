// Builds the emails for a support request. Pure text in, text out, so it is tested without a network.

export interface SupportRow {
  ticket_no: number;
  reply_email: string;
  message: string;
  diagnostics?: string | null;
  created_at?: string | null;
}

export interface Email {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}

/** The reference people quote: RG-1042. */
export function ticketRef(ticketNo: number): string {
  return `RG-${ticketNo}`;
}

/** Header values may not carry line breaks, or a message could add headers of its own. */
function oneLine(value: string): string {
  return value.replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function shorten(value: string, max: number): string {
  return value.length <= max ? value : `${value.slice(0, max - 1).trimEnd()}…`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function block(row: SupportRow): string {
  return [
    `Reference: ${ticketRef(row.ticket_no)}`,
    `Reply to: ${oneLine(row.reply_email)}`,
    row.created_at ? `Received: ${row.created_at}` : '',
    row.diagnostics ? `\n${row.diagnostics.trim()}` : '',
  ]
    .filter((line) => line !== '')
    .join('\n');
}

/** The email that lands in the support inbox. Reply-To is the sender, so pressing Reply writes to them. */
export function buildInboxEmail(row: SupportRow, inbox: string): Email {
  const ref = ticketRef(row.ticket_no);
  const gist = shorten(oneLine(row.message), 60);
  const details = block(row);
  const message = row.message.trim();
  return {
    to: inbox,
    replyTo: oneLine(row.reply_email),
    subject: `[Regista ${ref}] ${gist}`,
    text: `${message}\n\n---\n${details}\n`,
    html:
      `<div style="font:15px/1.5 system-ui,sans-serif;color:#111">` +
      `<p style="white-space:pre-wrap;margin:0 0 20px">${escapeHtml(message)}</p>` +
      `<hr style="border:none;border-top:1px solid #ddd">` +
      `<pre style="font:13px/1.5 ui-monospace,monospace;color:#555;white-space:pre-wrap">${escapeHtml(details)}</pre>` +
      `</div>`,
  };
}

/** The receipt sent back to the person, so they know it arrived and have a reference. */
export function buildAckEmail(row: SupportRow, brand = 'Regista'): Email {
  const ref = ticketRef(row.ticket_no);
  const text =
    `Thanks for writing to ${brand}. We have your message and will reply to this address.\n\n` +
    `Your reference is ${ref}. Quote it if you write to us again about the same thing.\n\n` +
    `Your message:\n${shorten(row.message.trim(), 600)}\n`;
  return {
    to: oneLine(row.reply_email),
    subject: `We got your message (${ref})`,
    text,
    html:
      `<div style="font:15px/1.5 system-ui,sans-serif;color:#111">` +
      `<p>Thanks for writing to ${escapeHtml(brand)}. We have your message and will reply to this address.</p>` +
      `<p>Your reference is <strong>${ref}</strong>. Quote it if you write to us again about the same thing.</p>` +
      `<p style="white-space:pre-wrap;color:#555;border-left:3px solid #ddd;padding-left:12px">${escapeHtml(shorten(row.message.trim(), 600))}</p>` +
      `</div>`,
  };
}

/** Constant-time comparison, so the webhook secret cannot be guessed from how fast a wrong one is refused. */
export function sameSecret(given: string | null, expected: string): boolean {
  if (!given || given.length !== expected.length) return false;
  let diff = 0;
  for (let index = 0; index < expected.length; index += 1) diff |= given.charCodeAt(index) ^ expected.charCodeAt(index);
  return diff === 0;
}
