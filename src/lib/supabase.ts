import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: 'ibo-player-auth',
        lock: async (_name, _acquireTimeout, fn) => fn(),
      },
    })
  : null;

export const withAuthTimeout = <T,>(promise: Promise<T>, ms = 12000) =>
  Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      window.setTimeout(() => reject(new Error('Prijava je istekla. Pokušajte ponovo.')), ms);
    }),
  ]);

export const upsertSupabaseProfile = async (user: User) => {
  if (!supabase) return;

  const { error } = await supabase.from('ibo_profiles').upsert(
    {
      id: user.id,
      email: user.email || '',
      name: user.user_metadata?.name || user.email?.split('@')[0] || 'User',
      last_login_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );

  if (error) {
    console.warn('Could not upsert Supabase profile:', error.message);
  }
};

export const mapSupabaseAuthError = (error: { message?: string } | null | undefined) => {
  const message = error?.message || '';
  if (/invalid login credentials/i.test(message)) {
    return 'Pogrešan email ili šifra. Firebase nalozi se ne prenose — registrujte se ponovo ovde.';
  }
  if (/email not confirmed/i.test(message)) {
    return 'Potvrdite email, ili u Supabase Auth isključite Confirm email.';
  }
  if (/user already registered/i.test(message)) {
    return 'Nalog već postoji. Prijavite se sa tom šifrom.';
  }
  return message || 'Neuspešna prijava.';
};
