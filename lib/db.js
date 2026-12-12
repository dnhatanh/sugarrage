// Gọi hàm Postgres qua REST của Supabase (không cần thư viện ngoài).
export class UserError extends Error {}

export function supabaseDb(env = process.env) {
  const url = env.SUPABASE_URL?.replace(/\/+$/, '');
  const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return async (fn, params = {}) => {
    const headers = { apikey: key, 'content-type': 'application/json' };
    if (key.startsWith('eyJ')) headers.authorization = `Bearer ${key}`;
    const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: 'POST', headers, body: JSON.stringify({ p: params }), signal: AbortSignal.timeout(10000),
    });
    const data = await res.json().catch(() => null);
    if (res.ok) return data;
    if (data?.code === 'P0001') throw new UserError(data.message);
    throw new Error(`db ${fn}: ${res.status} ${data?.code ?? ''} ${data?.message ?? ''}`);
  };
}
