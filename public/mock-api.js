// Fake backend for the demo: everything runs in the browser, nothing is sent to a server.
// Money is stored in US cents.
export const KEY = 'sr_demo_v4';
export const CHANNELS = { online: 'Online store', instagram: 'Instagram', facebook: 'Facebook', others: 'Others' };
const CATEGORIES = [['classic', 'Classic'], ['chocolate', 'Chocolate'], ['frosted', 'Frosted'], ['special', 'Specials']]
  .map(([slug, name], i) => ({ id: i + 1, slug, name }));
// slug, name, description, category, price (cents), stock, featured
const PRODUCTS = [
  ['strawberry-shortcake', 'Strawberry Shortcake', 'Crumbly butter cookie with strawberry frosting and a fresh slice', 3, 550, 20, true],
  ['pink-sugar', 'Pink Sugar', 'Soft chilled sugar cookie under a smooth pink frosting', 1, 375, 40, false],
  ['sea-salt-chunk', 'Sea Salt Chunk', 'Thick dough packed with chocolate chunks and flaky salt', 2, 425, 30, true],
  ['candy-gem', 'Candy Gem', 'Buttery vanilla cookie dotted with candy-coated chocolate', 1, 350, 35, false],
  ['vanilla-drizzle', 'Vanilla Cream Drizzle', 'A scoop of vanilla cream laced with milk chocolate', 2, 475, 4, false],
  ['vanilla-swirl', 'Vanilla Party Swirl', 'Vanilla frosting swirl with snowy sprinkles', 3, 425, 0, false],
  ['caramel-stripe', 'Caramel Cream Stripe', 'Brown sugar cookie, whipped cream and salted caramel', 3, 450, 18, true],
  ['cinnamon-roll', 'Cinnamon Roll', 'Cinnamon sugar swirls with vanilla glaze', 1, 400, 22, true],
  ['tiramisu', 'Tiramisu', 'Cocoa cookie, mascarpone swirl and a dusting of cocoa', 3, 525, 15, true],
  ['pb-jam', 'Peanut Butter & Jam', 'Peanut butter cream spiralled with raspberry jam', 4, 525, 12, true],
  ['hazelnut-crunch', 'Hazelnut Crunch', 'Chocolate hazelnut spread with crisp wafer pieces', 2, 550, 28, false],
];
const NEXT = { pending: ['confirmed', 'cancelled'], confirmed: ['shipping', 'cancelled'], shipping: ['delivered', 'cancelled'], delivered: [], cancelled: [] };
const PATH = { pending: ['pending'], confirmed: ['pending', 'confirmed'], shipping: ['pending', 'confirmed', 'shipping'], delivered: ['pending', 'confirmed', 'shipping', 'delivered'], cancelled: ['pending', 'cancelled'] };

export const DEMO_ACCOUNTS = [
  { label: 'Customer', email: 'jane@sugarrage.demo', password: 'user1234' },
  { label: 'Admin', email: 'admin@sugarrage.demo', password: 'admin1234' },
];

export const shipping = (subtotal) => (subtotal === 0 || subtotal >= 2500 ? 0 : 200);
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const hash = async (s) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, '0')).join('');

const DAY = 86400000;
const startOfDay = (t) => new Date(t).setHours(0, 0, 0, 0);
export const daysAgo = (iso, now = Date.now()) => Math.round((startOfDay(now) - startOfDay(iso)) / DAY);
const FIRST = ['Emily', 'James', 'Sophia', 'Daniel', 'Olivia', 'Liam', 'Ava', 'Noah', 'Mia', 'Lucas', 'Chloe', 'Ethan', 'Grace', 'Henry', 'Lily', 'Owen', 'Zoe', 'Leo', 'Nora', 'Ryan', 'Ella', 'Adam', 'Ruby', 'Jack'];
const LAST = ['Johnson', 'Carter', 'Nguyen', 'Willson', 'Smith', 'Brooks', 'Tran', 'Reed', 'Bennett', 'Hayes', 'Cooper', 'Price'];
const STREETS = ['Sweet Street', 'River Road', 'Baker Lane', 'Maple Avenue', 'Cocoa Court', 'Vanilla Way'];

// Invented shop history: the same numbers every time, laid out over the last 60 days.
async function seed() {
  let state = 20261230;
  const rnd = () => { // mulberry32
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const weighted = (pairs) => { let r = rnd() * pairs.reduce((n, [, w]) => n + w, 0); return pairs.find(([, w]) => (r -= w) < 0)?.[0] ?? pairs[0][0]; };
  const now = Date.now();

  const products = PRODUCTS.map(([slug, name, description, category_id, price, stock, featured], i) =>
    ({ id: i + 1, slug, name, description, category_id, price, stock, featured, active: true, image: `/img/${slug}.webp` }));

  const users = [];
  const fake = await hash('user1234');
  const addUser = (name, email, role, password, joined) => users.push({ id: users.length + 1, name, email, role, password, joined_at: new Date(joined).toISOString(), seed: true });
  addUser('Alisa Joy', DEMO_ACCOUNTS[1].email, 'admin', await hash(DEMO_ACCOUNTS[1].password), now - 400 * DAY);
  addUser('Jane Baker', DEMO_ACCOUNTS[0].email, 'user', fake, now - 200 * DAY);
  addUser('Mike Carter', 'mike@sugarrage.demo', 'user', fake, now - 180 * DAY);
  for (let i = 0; i < 90; i++) {
    const first = FIRST[i % FIRST.length], last = LAST[(i * 5 + Math.floor(i / FIRST.length)) % LAST.length];
    addUser(`${first} ${last}`, `${first}.${last}${i}@example.com`.toLowerCase(), 'user', fake, now - Math.floor(rnd() * 150) * DAY);
  }

  const popularity = [9, 5, 10, 6, 4, 3, 7, 8, 7, 6, 5];
  const orders = [], visits = [];
  for (let ago = 59; ago >= 0; ago--) {
    const day = startOfDay(now - ago * DAY);
    const weekend = [0, 6].includes(new Date(day).getDay());
    const count = Math.round((4 + (59 - ago) * 0.14) * (weekend ? 1.3 : 1) + rnd() * 1.5);
    visits[ago] = Math.round(count * (27 + ago * 0.12 + rnd() * 3)); // conversion slowly improves
    const span = ago ? DAY * 0.6 : Math.max(now - day, 60000);
    const times = Array.from({ length: count }, () => (ago ? day + DAY * 0.3 : day) + Math.floor(rnd() * span)).sort((a, b) => a - b);
    times.forEach((at) => {
      const user = rnd() < 0.024 ? users[1] : users[2 + Math.floor(rnd() * (users.length - 2))];
      const chosen = new Set();
      const lines = 1 + Math.floor(rnd() * 3);
      while (chosen.size < lines) chosen.add(weighted(products.map((p, i) => [p, popularity[i]])));
      const items = [...chosen].map((p) => { const qty = pick([1, 2, 4, 4, 6, 6, 12]); return { product_id: p.id, name: p.name, image: p.image, price: p.price, qty, line_total: p.price * qty }; });
      const subtotal = items.reduce((n, l) => n + l.line_total, 0);
      const status = ago === 0 ? weighted([['pending', 6], ['confirmed', 4]])
        : ago === 1 ? weighted([['pending', 1], ['confirmed', 3], ['shipping', 5], ['cancelled', 0.5]])
        : ago === 2 ? weighted([['shipping', 3], ['delivered', 6], ['cancelled', 0.5]])
        : weighted([['delivered', 19], ['cancelled', 1]]);
      orders.push({
        code: `SR${1001 + orders.length}`, user_id: user.id, email: user.email, status, customer_name: user.name,
        phone: `555 01${String(user.id).padStart(2, '0')} ${1000 + user.id * 7}`, address: `${10 + user.id} ${STREETS[user.id % STREETS.length]}, Springfield`,
        note: '', payment_method: rnd() < 0.65 ? 'cod' : 'bank', channel: weighted([['online', 48], ['instagram', 27], ['facebook', 18], ['others', 7]]),
        items, subtotal, shipping_fee: shipping(subtotal), total: subtotal + shipping(subtotal), created_at: new Date(at).toISOString(), seed: true,
        events: PATH[status].map((s, k) => ({ status: s, at: new Date(Math.min(at + k * 3600000, now)).toISOString() })),
      });
    });
  }
  return { users, products, orders, visits, anchor: now, session: null };
}

// keep the invented history recent when the demo is opened again days later
function refresh(db) {
  const shift = Math.floor((Date.now() - db.anchor) / DAY) * DAY;
  if (shift < DAY) return db;
  const move = (iso) => new Date(Date.parse(iso) + shift).toISOString();
  for (const u of db.users) if (u.seed) u.joined_at = move(u.joined_at);
  for (const o of db.orders) if (o.seed) { o.created_at = move(o.created_at); o.events.forEach((e) => (e.at = move(e.at))); }
  db.anchor += shift;
  return db;
}

export function createBackend(storage) {
  let memory = null; // used when the browser blocks storage

  async function load() {
    try {
      const saved = JSON.parse(storage.getItem(KEY));
      if (saved?.products && saved.users && saved.orders && saved.visits) return refresh(saved);
    } catch { /* fall back to memory */ }
    return memory || (memory = await seed());
  }
  const save = (db) => { memory = db; try { storage.setItem(KEY, JSON.stringify(db)); } catch { /* memory only */ } };

  const publicUser = ({ password, ...u }) => u;
  const view = (p) => { const c = CATEGORIES.find((x) => x.id === p.category_id); return { ...p, category: c.slug, category_name: c.name }; };
  const paginate = (list, d, def) => {
    const per = d.per_page || def, page = Math.max(1, Math.floor(+d.page) || 1);
    return { items: list.slice((page - 1) * per, page * per), total: list.length, page, pages: Math.max(1, Math.ceil(list.length / per)) };
  };
  const text = (v, label, min, max) => {
    const s = String(v ?? '').trim();
    if (s.length < min || s.length > max) fail(`${label} must be ${min} to ${max} characters.`);
    return s;
  };
  const int = (v, label, min, max) => {
    const n = Number(v);
    if (v === '' || v === null || v === undefined || !Number.isInteger(n) || n < min || n > max) fail(`${label} must be a whole number from ${min} to ${max}.`);
    return n;
  };

  function search(db, d, includeHidden) {
    const q = String(d.q || '').trim().toLowerCase();
    const list = db.products.map(view).filter((p) => (includeHidden || p.active)
      && (!q || `${p.name} ${p.description}`.toLowerCase().includes(q))
      && (!d.category || p.category === d.category)
      && (d.min === '' || d.min == null || p.price >= +d.min)
      && (d.max === '' || d.max == null || p.price <= +d.max)
      && (!d.featured || p.featured));
    const by = {
      price_asc: (a, b) => a.price - b.price, price_desc: (a, b) => b.price - a.price,
      name: (a, b) => a.name.localeCompare(b.name), stock: (a, b) => a.stock - b.stock,
    }[d.sort] || ((a, b) => b.featured - a.featured);
    return paginate(list.sort((a, b) => by(a, b) || b.id - a.id), d, 8);
  }

  function quote(db, items = []) {
    const wanted = new Map();
    for (const i of items) wanted.set(+i.id, (wanted.get(+i.id) || 0) + int(i.qty, 'Quantity', 1, 50));
    const lines = [...wanted].map(([id, qty]) => {
      const p = db.products.find((x) => x.id === id);
      const issue = !p || !p.active ? 'No longer available' : p.stock === 0 ? 'Sold out'
        : qty > 50 ? 'Maximum 50 per order' : qty > p.stock ? `Only ${p.stock} left` : null;
      return { id, qty, name: p?.name || 'Removed product', image: p?.image, price: p?.price || 0, line_total: issue ? 0 : p.price * qty, issue };
    });
    const subtotal = lines.reduce((n, l) => n + l.line_total, 0);
    return { lines, subtotal, shipping_fee: shipping(subtotal), total: subtotal + shipping(subtotal), ok: lines.length > 0 && lines.every((l) => !l.issue) };
  }

  const searchOrders = (db, d, userId) => {
    const q = String(d.q || '').trim().toLowerCase();
    return paginate(db.orders.filter((o) => (userId == null || o.user_id === userId) && (!d.status || o.status === d.status)
      && (!q || `${o.code} ${o.customer_name} ${o.phone} ${o.email}`.toLowerCase().includes(q))).reverse(), d, 8);
  };
  function stats(db, days) {
    const now = Date.now();
    const sold = db.orders.filter((o) => o.status !== 'cancelled').map((o) => ({ ...o, ago: daysAgo(o.created_at, now) }));
    const current = sold.filter((o) => o.ago < days), previous = sold.filter((o) => o.ago >= days && o.ago < days * 2);
    const total = (list) => list.reduce((n, o) => n + o.total, 0);
    const visits = (from) => db.visits.slice(from, from + days).reduce((n, v) => n + v, 0);
    const measure = (list, from) => ({ sales: total(list), orders: list.length, customers: new Set(list.map((o) => o.user_id)).size, conversion: visits(from) ? (list.length / visits(from)) * 100 : 0 });
    const series = Array.from({ length: days }, (_, i) => {
      const ago = days - 1 - i;
      return { date: new Date(now - ago * DAY).toISOString(), current: total(current.filter((o) => o.ago === ago)), previous: total(previous.filter((o) => o.ago === ago + days)) };
    });
    const units = new Map(CATEGORIES.map((c) => [c.id, 0]));
    const sellers = new Map();
    for (const o of current) for (const l of o.items) {
      const p = db.products.find((x) => x.id === l.product_id);
      if (!p) continue;
      units.set(p.category_id, units.get(p.category_id) + l.qty);
      sellers.set(p.id, (sellers.get(p.id) || 0) + l.qty);
    }
    const best = [...sellers].sort((a, b) => b[1] - a[1])[0];
    const by_status = {};
    for (const o of db.orders) by_status[o.status] = (by_status[o.status] || 0) + 1;
    return {
      days, now: measure(current, 0), before: measure(previous, days), series, by_status,
      customers: db.users.filter((u) => u.role === 'user').length,
      categories: CATEGORIES.map((c) => ({ name: c.name, units: units.get(c.id) })),
      best: best ? { ...view(db.products.find((p) => p.id === best[0])), units: best[1] } : null,
      channels: Object.entries(CHANNELS).map(([key, name]) => ({ name, sales: total(current.filter((o) => o.channel === key)) })),
      recent: db.orders.slice(-5).reverse(),
      low_stock: db.products.filter((p) => p.active && p.stock <= 5).sort((a, b) => a.stock - b.stock),
    };
  }
  const setStatus = (db, o, status) => {
    if (status === 'cancelled') for (const l of o.items) { const p = db.products.find((x) => x.id === l.product_id); if (p) p.stock += l.qty; }
    o.status = status;
    o.events.push({ status, at: new Date().toISOString() });
  };

  return async function api(action, d = {}) {
    const passwordHash = d.password ? await hash(d.password) : null; // hash before loading data
    const db = await load();
    const me = db.users.find((u) => u.id === db.session) || null;
    const needUser = () => me || fail('Please sign in.', 401);
    const needAdmin = () => (needUser().role === 'admin' ? me : fail('Admins only.', 403));
    const done = (value) => { save(db); return structuredClone(value); };

    switch (action) {
      case 'me': return done(me ? publicUser(me) : null);
      case 'categories': return done(CATEGORIES);
      case 'products': return done(search(db, d, false));
      case 'product': {
        const p = db.products.find((x) => x.slug === d.slug && x.active);
        return p ? done(view(p)) : fail('Cookie not found.');
      }
      case 'cart.quote': return done(quote(db, d.items));
      case 'register': {
        const email = text(d.email, 'Email', 5, 120).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Invalid email.');
        if (db.users.some((u) => u.email === email)) fail('This email is already registered.');
        if (String(d.password || '').length < 8) fail('Password must be at least 8 characters.');
        const user = { id: db.users.length + 1, name: text(d.name, 'Name', 2, 80), email, role: 'user', password: passwordHash, joined_at: new Date().toISOString() };
        db.users.push(user); db.session = user.id;
        return done(publicUser(user));
      }
      case 'login': {
        const user = db.users.find((u) => u.email === String(d.email).trim().toLowerCase() && u.password === passwordHash);
        if (!user) fail('Wrong email or password.');
        db.session = user.id;
        return done(publicUser(user));
      }
      case 'logout': db.session = null; return done(true);
      case 'checkout': {
        needUser();
        const repeat = db.orders.find((o) => o.user_id === me.id && o.idem_key === d.idem_key);
        if (repeat) return done(repeat);
        const phone = String(d.phone ?? '').replace(/[\s().-]/g, '');
        if (!/^\+?\d{9,15}$/.test(phone)) fail('Invalid phone number.');
        if (!['cod', 'bank'].includes(d.payment_method)) fail('Choose a payment method.');
        const q = quote(db, d.items);
        if (!q.ok) fail(q.lines.filter((l) => l.issue).map((l) => `${l.name}: ${l.issue}`).join('; ') || 'Your cart is empty.');
        const now = new Date().toISOString();
        const order = {
          code: `SR${1001 + db.orders.length}`, idem_key: d.idem_key, user_id: me.id, email: me.email, status: 'pending',
          customer_name: text(d.name, 'Name', 2, 80), phone, address: text(d.address, 'Address', 8, 250),
          note: String(d.note ?? '').trim().slice(0, 300), payment_method: d.payment_method, channel: 'online',
          items: q.lines.map((l) => ({ product_id: l.id, name: l.name, image: l.image, price: l.price, qty: l.qty, line_total: l.line_total })),
          subtotal: q.subtotal, shipping_fee: q.shipping_fee, total: q.total, created_at: now, events: [{ status: 'pending', at: now }],
        };
        for (const l of q.lines) db.products.find((p) => p.id === l.id).stock -= l.qty;
        db.orders.push(order);
        return done(order);
      }
      case 'orders.mine': needUser(); return done(searchOrders(db, d, me.id));
      case 'orders.get': case 'orders.cancel': {
        needUser();
        const o = db.orders.find((x) => x.code === d.code && (x.user_id === me.id || (action === 'orders.get' && me.role === 'admin')));
        if (!o) fail('Order not found.');
        if (action === 'orders.cancel') {
          if (o.status !== 'pending') fail('Only pending orders can be cancelled.');
          setStatus(db, o, 'cancelled');
        }
        return done(o);
      }
      case 'admin.stats': { needAdmin(); return done(stats(db, d.range === 'month' ? 30 : 7)); }
      case 'admin.products': needAdmin(); return done(search(db, d, true));
      case 'admin.orders': needAdmin(); return done(searchOrders(db, d, null));
      case 'admin.setStatus': {
        needAdmin();
        const o = db.orders.find((x) => x.code === d.code);
        if (!o) fail('Order not found.');
        if (!NEXT[o.status].includes(d.status)) fail('That status change is not allowed.');
        setStatus(db, o, d.status);
        return done(o);
      }
      case 'admin.saveProduct': {
        needAdmin();
        const id = d.id ? +d.id : null;
        const slug = text(d.slug, 'Slug', 2, 60);
        if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) fail('Slug may only use lowercase letters, numbers and dashes.');
        if (db.products.some((p) => p.slug === slug && p.id !== id)) fail('This slug is already used.');
        const image = text(d.image, 'Image', 5, 500);
        if (!/^(\/img\/[\w.-]+|https:\/\/[^\s"'<>]+)$/.test(image)) fail('Image must be /img/... or an https:// link.');
        const data = {
          slug, image, name: text(d.name, 'Name', 2, 80), description: String(d.description ?? '').trim().slice(0, 400),
          category_id: int(d.category_id, 'Category', 1, CATEGORIES.length), price: int(d.price, 'Price (cents)', 50, 1000000),
          stock: int(d.stock, 'Stock', 0, 100000), featured: !!d.featured, active: !!d.active,
        };
        let p = db.products.find((x) => x.id === id);
        if (id && !p) fail('Product not found.');
        if (p && p.stock !== +d.expected_stock) fail(`Stock just changed (now ${p.stock}). Reload and try again.`);
        if (p) Object.assign(p, data); else db.products.push((p = { id: db.products.length + 1, ...data }));
        return done(view(p));
      }
      case 'admin.users': {
        needAdmin();
        const q = String(d.q || '').trim().toLowerCase();
        const list = db.users.filter((u) => !q || `${u.name} ${u.email}`.toLowerCase().includes(q)).map((u) => {
          const mine = db.orders.filter((o) => o.user_id === u.id && o.status !== 'cancelled');
          return { ...publicUser(u), orders: mine.length, spent: mine.reduce((n, o) => n + o.total, 0), last_order: mine.at(-1)?.created_at || null };
        }).sort((a, b) => (b.role === 'admin') - (a.role === 'admin') || b.spent - a.spent);
        return done(paginate(list, d, 10));
      }
      case 'admin.setRole': {
        needAdmin();
        if (+d.user_id === me.id) fail('You cannot change your own role.');
        const u = db.users.find((x) => x.id === +d.user_id);
        if (!u || !['user', 'admin'].includes(d.role)) fail('Invalid user or role.');
        u.role = d.role;
        return done(publicUser(u));
      }
      default: return fail('Unknown action.', 404);
    }
  };
}
