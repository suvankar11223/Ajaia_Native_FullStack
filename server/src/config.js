function httpUrl(value, name) {
  let url;
  try { url = new URL(value); } catch { throw new Error(name + ' must be an absolute HTTP(S) URL'); }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new Error(name + ' must be an absolute HTTP(S) URL');
  }
  return url;
}

function readConfig(env) {
  const port = Number(env.PORT ?? 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error('Invalid PORT');
  const url = httpUrl(env.SUPABASE_URL, 'SUPABASE_URL');
  const origins = (env.CLIENT_URL || 'http://localhost:5173').split(',')
    .map((value) => httpUrl(value.trim(), 'CLIENT_URL').origin);
  const publicKey = env.SUPABASE_ANON_KEY?.trim();
  if (!publicKey || publicKey.startsWith('sb_secret_')) throw new Error('Configure a public SUPABASE_ANON_KEY');
  if (env.NODE_ENV === 'production' && (url.protocol !== 'https:' || origins.some((origin) => !origin.startsWith('https:')))) {
    throw new Error('Production Supabase and client URLs must use HTTPS');
  }
  const trustProxy = Number(env.TRUST_PROXY_HOPS ?? 0);
  if (!Number.isInteger(trustProxy) || trustProxy < 0 || trustProxy > 5) throw new Error('Invalid TRUST_PROXY_HOPS');
  return { port, url: url.origin, origins, publicKey, trustProxy };
}

module.exports = { readConfig, httpUrl };