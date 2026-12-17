import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const configurationError = !url || !/^https?:\/\//.test(url) || !key || key.startsWith('sb_secret_')
  ? 'Configure VITE_SUPABASE_URL and a public VITE_SUPABASE_ANON_KEY.'
  : null;

export const supabase = configurationError ? null : createClient(url, key);
