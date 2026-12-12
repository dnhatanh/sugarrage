import { scrypt, randomBytes, timingSafeEqual, createHmac, createHash } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const MAX_AGE = 60 * 60 * 24 * 7;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  const [, salt, hash] = String(stored).split('$');
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = await scryptAsync(password, Buffer.from(salt, 'hex'), expected.length);
  return timingSafeEqual(actual, expected);
}

export function safeEqual(a, b) {
  const h = (s) => createHash('sha256').update(String(s)).digest();
  return timingSafeEqual(h(a), h(b));
}

export function sessionSecret(env) {
  const base = env.SESSION_SECRET || env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  return base ? createHash('sha256').update(`sugarrage-session:${base}`).digest() : null;
}

const sign = (body, secret) => createHmac('sha256', secret).update(body).digest('base64url');

export function makeSession(uid, secret) {
  const body = Buffer.from(JSON.stringify({ uid, exp: Math.floor(Date.now() / 1000) + MAX_AGE })).toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

export function readSession(cookieHeader, secret) {
  const token = /(?:^|;\s*)sr_session=([^;]+)/.exec(cookieHeader || '')?.[1];
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig || !safeEqual(sig, sign(body, secret))) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString());
    return data.exp > Date.now() / 1000 ? data.uid : null;
  } catch { return null; }
}

export function sessionCookie(value, secure) {
  return `sr_session=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${value ? MAX_AGE : 0}${secure ? '; Secure' : ''}`;
}
