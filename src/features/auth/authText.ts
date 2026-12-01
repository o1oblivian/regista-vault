/** Turns the service's wording into plain sentences. Unknown messages pass through untouched. */
export function friendlyAuthMessage(message: string): string {
  const text = message.toLowerCase();
  if (text.includes('invalid login credentials')) return 'That email and password do not match.';
  if (text.includes('email not confirmed')) return 'Confirm your email first: open the link we sent you, then sign in.';
  if (text.includes('already registered') || text.includes('already been registered')) {
    return 'An account with that email already exists. Try signing in instead.';
  }
  if (text.includes('rate limit') || text.includes('too many')) return 'Too many attempts. Wait a minute and try again.';
  if (text.includes('network') || text.includes('fetch failed')) return 'No connection. Check your internet and try again.';
  return message;
}

/** Reads the tokens or the code out of the address the browser returns to. */
export function parseAuthRedirect(url: string): {
  accessToken?: string;
  refreshToken?: string;
  code?: string;
  type?: string;
} {
  const [beforeHash, hash = ''] = url.split('#');
  const query = beforeHash.split('?')[1] ?? '';
  const params = new URLSearchParams(`${query}&${hash}`);
  return {
    accessToken: params.get('access_token') ?? undefined,
    refreshToken: params.get('refresh_token') ?? undefined,
    code: params.get('code') ?? undefined,
    type: params.get('type') ?? undefined,
  };
}
