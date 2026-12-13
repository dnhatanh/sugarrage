import { createBackend, KEY } from './mock-api.js';
export const state = { user: null, categories: [], next: null };
export const STATUS = { pending: 'Pending', confirmed: 'Confirmed', shipping: 'Shipping', delivered: 'Delivered', cancelled: 'Cancelled' };
export const PAY = { cod: 'Cash on delivery', bank: 'Bank transfer' };

const storage = {
  getItem: (k) => localStorage.getItem(k),
  setItem: (k, v) => localStorage.setItem(k, v),
};
export const api = createBackend(storage);
export function resetDemo() {
  try { localStorage.removeItem(KEY); localStorage.removeItem('sr_cart_v3'); } catch { /* nothing saved */ }
  history.replaceState(null, '', '#/'); // no hashchange, so nothing re-saves the old data
  location.reload();
}

// html`` escapes every value; only html`` and raw() results are kept as markup.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Safe(s);
const esc = (v) => Array.isArray(v) ? v.map(esc).join('') : v instanceof Safe ? v.s
  : String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const html = (strings, ...values) => new Safe(strings.reduce((out, s, i) => out + s + (i < values.length ? esc(values[i]) : ''), ''));

// amounts are kept in cents to avoid rounding errors
export const money = (cents) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
export const toCents = (dollars) => dollars === '' || dollars == null ? '' : Math.round(Number(dollars) * 100);
export const when = (iso) => new Date(iso).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' });

let toastTimer;
export function toast(message) {
  const el = document.querySelector('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// The cart only stores ids and quantities; prices and stock are always re-checked.
let memory = { items: [], key: null };
const load = () => {
  try {
    const d = JSON.parse(localStorage.getItem('sr_cart_v3'));
    if (Array.isArray(d?.items)) memory = { key: d.key, items: d.items.filter((i) => Number.isInteger(i.id) && i.qty >= 1 && i.qty <= 50) };
  } catch { /* storage is blocked */ }
  return memory;
};
const save = (d) => { memory = d; try { localStorage.setItem('sr_cart_v3', JSON.stringify(d)); } catch { /* ignore */ } };

export const cart = {
  items: () => load().items,
  count: () => load().items.reduce((n, i) => n + i.qty, 0),
  qty: (id) => load().items.find((i) => i.id === id)?.qty || 0,
  set(id, qty) {
    const items = [...load().items];
    const at = items.findIndex((i) => i.id === id);
    const next = Math.min(Math.max(qty, 0), 50);
    if (!next) { if (at >= 0) items.splice(at, 1); } else if (at >= 0) items[at] = { id, qty: next }; else items.push({ id, qty: next });
    save({ items, key: null });
  },
  key() {
    const d = load();
    if (!d.key) save({ ...d, key: crypto.randomUUID() });
    return memory.key;
  },
  clear: () => save({ items: [], key: null }),
};
