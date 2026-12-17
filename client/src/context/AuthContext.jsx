import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthContext } from './auth';
import { configurationError, supabase } from '../lib/supabase';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 20_000, retry: (count, error) => (!error.status || error.status >= 500) && count < 1 },
  },
});

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    if (configurationError) return;
    let userId;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, current) => {
      if (userId && userId !== current?.user?.id) queryClient.clear();
      userId = current?.user?.id;
      setSession(current);
    });
    return () => subscription.unsubscribe();
  }, []);

  if (configurationError) return <main className="p-8"><h1>Editor setup required</h1><p>{configurationError}</p></main>;

  const auth = {
    user: session?.user,
    loading: session === undefined,
    login: (email, password) => supabase.auth.signInWithPassword({ email, password }),
    signup: (email, password) => supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + '/login' } }),
    logout: () => supabase.auth.signOut({ scope: 'local' }),
  };

  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>
    </QueryClientProvider>
  );
}
