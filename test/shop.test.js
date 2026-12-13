import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBackend, DEMO_ACCOUNTS } from '../public/mock-api.js';

const make = () => {
  const data = new Map();
  return createBackend({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) });
};
const [customer, admin] = DEMO_ACCOUNTS;
const order = (items, extra = {}) => ({ items, name: 'Test Buyer', phone: '555 010 2030', address: '12 Sweet Street', payment_method: 'cod', idem_key: crypto.randomUUID(), ...extra });
const bySlug = (api, slug) => api('product', { slug });

test('roles', async () => {
  const api = make();
  await assert.rejects(api('admin.stats'), { status: 401 });
  await api('login', customer);
  await assert.rejects(api('admin.stats'), { status: 403 });
  await api('logout');
  await assert.rejects(api('login', { email: admin.email, password: 'nope' }));
  assert.equal((await api('login', admin)).role, 'admin');
  await assert.rejects(api('admin.setRole', { user_id: 1, role: 'user' }));
  assert.ok((await api('admin.users')).items.every((u) => !('password' in u)));
});

test('filter, sort, paginate', async () => {
  const api = make();
  assert.equal((await api('products')).pages, 2);
  assert.equal((await api('products', { page: 2 })).items.length, 4);
  assert.equal((await api('products', { category: 'frosted' })).total, 4);
  assert.equal((await api('products', { q: 'TIRAMISU' })).total, 1);
  assert.ok((await api('products', { min: 350, max: 400 })).items.every((p) => p.price >= 350 && p.price <= 400));
  assert.equal((await api('products', { sort: 'price_desc' })).items[0].slug, 'cookie-butter');
});

test('totals, stock and duplicate checkout', async () => {
  const api = make();
  const c = await bySlug(api, 'candy-gem');
  const q = await api('cart.quote', { items: [{ id: c.id, qty: 2 }] });
  assert.deepEqual([q.subtotal, q.shipping_fee, q.total], [700, 200, 900]);
  assert.equal((await api('cart.quote', { items: [{ id: c.id, qty: 9 }] })).shipping_fee, 0);
  await api('login', customer);
  const body = order([{ id: c.id, qty: 3 }]);
  const first = await api('checkout', body);
  assert.equal((await api('checkout', body)).code, first.code);
  assert.equal((await bySlug(api, 'candy-gem')).stock, c.stock - 3);
  const nut = await bySlug(api, 'vanilla-drizzle');
  await assert.rejects(api('checkout', order([{ id: nut.id, qty: nut.stock + 1 }])), /Only 4 left/);
  assert.equal((await api('orders.cancel', { code: first.code })).status, 'cancelled');
  assert.equal((await bySlug(api, 'candy-gem')).stock, c.stock);
});

test('order statuses and admin edits', async () => {
  const api = make();
  await api('login', customer);
  assert.equal((await api('orders.mine')).pages, 2);
  const c = await bySlug(api, 'candy-gem');
  const { code } = await api('checkout', order([{ id: c.id, qty: 1 }]));
  await api('login', admin);
  await assert.rejects(api('admin.setStatus', { code, status: 'delivered' }));
  for (const status of ['confirmed', 'shipping', 'delivered']) assert.equal((await api('admin.setStatus', { code, status })).status, status);
  await assert.rejects(api('admin.setStatus', { code, status: 'cancelled' }));
  const fresh = { slug: 'test-cookie', name: 'Test cookie', category_id: 1, price: 299, stock: 5, image: '/img/candy-gem.webp', active: true };
  const made = await api('admin.saveProduct', fresh);
  await assert.rejects(api('admin.saveProduct', { ...fresh, id: made.id, expected_stock: 1 }));
  await assert.rejects(api('admin.saveProduct', { ...fresh, slug: 'bad', image: 'javascript:alert(1)' }));
});
