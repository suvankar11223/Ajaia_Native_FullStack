const { createClient } = require('@supabase/supabase-js');

function supabaseServices({ url, publicKey }) {
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
  const identity = createClient(url, publicKey, options);
  return {
    async auth(token) {
      const { data, error } = await identity.auth.getUser(token);
      if (error) {
        if ([400, 401, 403].includes(error.status)) return null;
        throw error;
      }
      if (!data.user) return null;
      const db = createClient(url, publicKey, {
        ...options, global: { headers: { Authorization: 'Bearer ' + token } },
      });
      return { user: data.user, db };
    },
  };
}

module.exports = { supabaseServices };
