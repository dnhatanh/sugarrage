import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHandler } from '../lib/app.js';
import { localDb } from '../scripts/local-db.js';

const env = { SESSION_SECRET: 'test', ADMIN_EMAIL: 'admin@test.local', ADMIN_PASSWORD: 'admin-test-password' };
const db = localDb(process.env.DATABASE_URL);
let server, base;

before(async () => {
  const handler = createHandler({ db, env });
  server = createServer(async (req, res) => { let raw = ''; for await (const c of req) raw += c; req.body = raw; handler(req, res); });
  await new Promise((r) => server.listen(0, r));
  base = `http://localhost:${server.address().port}`;
});
after(() => server.close());

const client = () => {
  let cookie = '';
  return async (action, data, headers = {}) => {
    const res = await fetch(base, { method: 'POST', headers: { 'content-type': 'application/json', cookie, ...headers }, body: JSON.stringify({ action, data }) });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, ...(await res.json()) };
  };
};
const guest = client(), admin = client(), an = client(), binh = client();
const bySlug = async (slug) => (await guest('product', { slug })).data;
const order = (items, extra = {}) => ({ items, name: 'Khách Test', phone: '0901 234 567', address: '12 Lê Lợi, Quận 1', payment_method: 'cod', idem_key: crypto.randomUUID(), ...extra });

test('đăng ký, đăng nhập, phân quyền', async () => {
  assert.equal((await an('register', { name: 'An', email: 'An@Test.local', password: 'matkhau123' })).data.role, 'user');
  assert.equal((await binh('register', { name: 'Bình', email: 'binh@test.local', password: 'matkhau123', role: 'admin' })).data.role, 'user');
  assert.equal((await guest('register', { name: 'An', email: 'an@test.local', password: 'matkhau123' })).status, 400);
  assert.equal((await guest('register', { name: 'Hacker', email: env.ADMIN_EMAIL, password: 'matkhau123' })).status, 400);
  assert.equal((await guest('login', { email: 'an@test.local', password: 'sai' })).status, 400);
  assert.equal((await admin('login', { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD })).data.role, 'admin');
  assert.equal((await guest('admin.stats')).status, 401);
  assert.equal((await an('admin.stats')).status, 403);
  assert.equal((await an('admin.setRole', { user_id: 1, role: 'admin' })).status, 403);
  const forged = `sr_session=${Buffer.from('{"uid":1,"exp":9999999999}').toString('base64url')}.abc`;
  assert.equal((await guest('orders.mine', {}, { cookie: forged })).status, 401);
  assert.equal((await an('me', null, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await guest('toString')).status, 404);
  assert.ok(!('password_hash' in (await an('login', { email: 'an@test.local', password: 'matkhau123' })).data));
});

test('lọc theo giá, danh mục, tìm kiếm, sắp xếp, phân trang', async () => {
  const p1 = (await guest('products', { page: 1 })).data, p2 = (await guest('products', { page: 2 })).data;
  assert.equal(p1.total, 12); assert.equal(p1.pages, 2); assert.equal(p1.items.length, 8); assert.equal(p2.items.length, 4);
  assert.equal(new Set([...p1.items, ...p2.items].map((p) => p.id)).size, 12);
  const cheap = (await guest('products', { min: 35000, max: 40000, sort: 'price_asc' })).data.items;
  assert.ok(cheap.length && cheap.every((p) => p.price >= 35000 && p.price <= 40000));
  assert.deepEqual(cheap.map((p) => p.price), cheap.map((p) => p.price).toSorted((a, b) => a - b));
  const desc = (await guest('products', { sort: 'price_desc' })).data.items;
  assert.equal(desc[0].slug, 'rage-box');
  const choc = (await guest('products', { category: 'chocolate' })).data;
  assert.equal(choc.total, 3); assert.ok(choc.items.every((p) => p.category === 'chocolate'));
  assert.equal((await guest('products', { q: 'MATCHA' })).data.total, 1);
  assert.equal((await guest('products', { q: "'; drop table sr_users; --" })).data.total, 0);
  assert.equal((await guest('products', { min: 'abc' })).status, 400);
  assert.equal((await guest('products', { page: 99 })).data.items.length, 0);
});

test('tính tổng tiền và phí ship ở server', async () => {
  const c = await bySlug('classic');
  const small = (await guest('cart.quote', { items: [{ id: c.id, qty: 2, price: 1 }] })).data;
  assert.deepEqual([small.subtotal, small.shipping_fee, small.total], [70000, 30000, 100000]);
  const big = (await guest('cart.quote', { items: [{ id: c.id, qty: 9 }] })).data;
  assert.deepEqual([big.subtotal, big.shipping_fee, big.total], [315000, 0, 315000]);
  assert.equal((await guest('cart.quote', { items: [{ id: c.id, qty: -3 }] })).status, 400);
  assert.equal((await guest('cart.quote', { items: [{ id: c.id, qty: 1.5 }] })).status, 400);
  const matcha = await bySlug('matcha');
  assert.equal((await guest('cart.quote', { items: [{ id: matcha.id, qty: 1 }] })).data.ok, false);
});

test('checkout trừ kho, chống đặt trùng, lịch sử chỉ của mình', async () => {
  const c = await bySlug('classic');
  assert.equal((await guest('checkout', order([{ id: c.id, qty: 1 }]))).status, 401);
  assert.equal((await an('checkout', order([{ id: c.id, qty: 1 }], { phone: '123' }))).status, 400);
  const body = order([{ id: c.id, qty: 2 }, { id: c.id, qty: 1 }], { actor_id: 1 });
  const [a, b] = await Promise.all([an('checkout', body), an('checkout', body)]);
  assert.equal(a.data.code, b.data.code);
  assert.equal(a.data.total, 3 * 35000 + 30000);
  assert.equal((await bySlug('classic')).stock, c.stock - 3);
  assert.equal((await an('orders.mine')).data.total, 1);
  assert.equal((await binh('orders.mine')).data.total, 0);
  assert.equal((await binh('orders.get', { code: a.data.code })).status, 400);
  assert.equal((await binh('orders.cancel', { code: a.data.code })).status, 400);
  assert.equal((await admin('orders.get', { code: a.data.code })).status, 200);
  assert.equal((await an('orders.cancel', { code: a.data.code })).data.status, 'cancelled');
  assert.equal((await an('orders.cancel', { code: a.data.code })).status, 400);
  assert.equal((await bySlug('classic')).stock, c.stock);
});

test('hai người tranh mua số bánh cuối: chỉ một người được', async () => {
  const p = await bySlug('choco-hazelnut'); // còn 4
  const [a, b] = await Promise.all([an('checkout', order([{ id: p.id, qty: 3 }])), binh('checkout', order([{ id: p.id, qty: 3 }]))]);
  assert.deepEqual([a.status, b.status].sort(), [200, 400]);
  assert.equal((await bySlug('choco-hazelnut')).stock, 1);
});

test('trạng thái đơn hàng và doanh thu', async () => {
  const p = await bySlug('biscoff');
  const { code, total } = (await an('checkout', order([{ id: p.id, qty: 2 }]))).data;
  assert.equal((await admin('admin.setStatus', { code, status: 'delivered' })).status, 400);
  for (const status of ['confirmed', 'shipping', 'delivered']) assert.equal((await admin('admin.setStatus', { code, status })).data.status, status);
  assert.equal((await admin('admin.setStatus', { code, status: 'cancelled' })).status, 400);
  assert.equal((await an('orders.cancel', { code })).status, 400);
  assert.equal((await an('orders.get', { code })).data.events.length, 4);
  const s = (await admin('admin.stats')).data;
  assert.equal(s.revenue, total);
  assert.equal((await admin('admin.orders', { status: 'delivered' })).data.total, 1);
  assert.equal((await admin('admin.orders', { q: code.toLowerCase() })).data.total, 1);
});

test('admin quản lý sản phẩm, tồn kho và quyền', async () => {
  const fresh = { slug: 'thu-nghiem', name: 'Bánh thử', category_id: 1, price: 20000, stock: 5, image: '/img/classic.svg', featured: false, active: true };
  const made = (await admin('admin.saveProduct', fresh)).data;
  assert.equal(made.stock, 5);
  assert.equal((await admin('admin.saveProduct', fresh)).status, 400);
  assert.equal((await admin('admin.saveProduct', { ...fresh, slug: 'x2', image: 'javascript:alert(1)' })).status, 400);
  assert.equal((await admin('admin.saveProduct', { ...fresh, id: made.id, stock: 9, expected_stock: 1 })).status, 400);
  const edited = (await admin('admin.saveProduct', { ...fresh, id: made.id, stock: 9, expected_stock: 5, active: false })).data;
  assert.equal(edited.stock, 9);
  assert.equal((await guest('product', { slug: 'thu-nghiem' })).status, 400);
  assert.equal((await guest('cart.quote', { items: [{ id: made.id, qty: 1 }] })).data.ok, false);
  assert.equal((await admin('admin.products', { q: 'thử' })).data.total, 1);

  const me = (await admin('me')).data, other = (await binh('me')).data;
  assert.equal((await admin('admin.setRole', { user_id: me.id, role: 'user' })).status, 400);
  await admin('admin.setRole', { user_id: other.id, role: 'admin' });
  assert.equal((await binh('admin.users')).status, 200);
  await admin('admin.setRole', { user_id: other.id, role: 'user' });
  assert.equal((await binh('admin.users')).status, 403);
});

test('khoá tạm sau nhiều lần sai mật khẩu', async () => {
  await guest('register', { name: 'Chi', email: 'chi@test.local', password: 'matkhau123' });
  for (let i = 0; i < 8; i++) await guest('login', { email: 'chi@test.local', password: 'sai' });
  const res = await guest('login', { email: 'chi@test.local', password: 'matkhau123' });
  assert.match(res.error, /15 phút/);
});
