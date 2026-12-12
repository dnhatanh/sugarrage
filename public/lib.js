export const state = { user: null, categories: [], next: null };
export const STATUS = { pending: 'Chờ xác nhận', confirmed: 'Đã xác nhận', shipping: 'Đang giao', delivered: 'Đã giao', cancelled: 'Đã huỷ' };
export const PAY = { cod: 'Thanh toán khi nhận hàng', bank: 'Chuyển khoản' };

export async function api(action, data) {
  let res;
  try {
    res = await fetch('/api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, data }) });
  } catch { throw new Error('Mất kết nối, thử lại nhé.'); }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error || 'Có lỗi xảy ra.'), { status: res.status });
  return body.data;
}

// html`` tự escape mọi giá trị; chỉ kết quả của html`` hoặc raw() được giữ nguyên.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Safe(s);
const esc = (v) => Array.isArray(v) ? v.map(esc).join('') : v instanceof Safe ? v.s
  : String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const html = (strings, ...values) => new Safe(strings.reduce((out, s, i) => out + s + (i < values.length ? esc(values[i]) : ''), ''));

// server tính bằng cent để không bị sai số thập phân
export const money = (cents) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
export const toCents = (dollars) => dollars === '' || dollars == null ? '' : Math.round(Number(dollars) * 100);
export const when = (iso) => new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

let toastTimer;
export function toast(message) {
  const el = document.querySelector('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// Giỏ hàng lưu ở trình duyệt; giá và tồn kho luôn do server tính lại.
let memory = { items: [], key: null };
const load = () => {
  try {
    const d = JSON.parse(localStorage.getItem('sr_cart'));
    if (Array.isArray(d?.items)) memory = { key: d.key, items: d.items.filter((i) => Number.isInteger(i.id) && i.qty >= 1 && i.qty <= 50) };
  } catch { /* trình duyệt chặn localStorage */ }
  return memory;
};
const save = (d) => { memory = d; try { localStorage.setItem('sr_cart', JSON.stringify(d)); } catch { /* bỏ qua */ } };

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
