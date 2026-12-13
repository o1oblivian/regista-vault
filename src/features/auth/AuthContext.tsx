import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { AccountUser } from '@/services/auth/authService';
import { getSupabase } from '@/services/supabase/client';

interface AuthState {
  /** `loading` until the saved session has been read, so screens never flash the wrong state. */
  status: 'loading' | 'signedOut' | 'signedIn';
  user: AccountUser | null;
}

const SIGNED_OUT: AuthState = { status: 'signedOut', user: null };
const AuthContext = createContext<AuthState>({ status: 'loading', user: null });

function toAccountUser(user: { id: string; email?: string; user_metadata?: Record<string, unknown> }): AccountUser {
  const name = user.user_metadata?.full_name;
  return { id: user.id, email: user.email, name: typeof name === 'string' ? name : undefined };
}

/** Keeps the signed-in account in step with the saved session. With no Supabase project it is simply signed out. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() => (getSupabase() ? { status: 'loading', user: null } : SIGNED_OUT));

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;

    let active = true;
    supabase.auth.getSession().then(
      ({ data }) => {
        if (active) setState(data.session ? { status: 'signedIn', user: toAccountUser(data.session.user) } : SIGNED_OUT);
      },
      () => active && setState(SIGNED_OUT)
    );
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      setState(session ? { status: 'signedIn', user: toAccountUser(session.user) } : SIGNED_OUT);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo(() => state, [state]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  return useContext(AuthContext);
}
