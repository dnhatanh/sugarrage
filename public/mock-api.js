// Fake backend for the demo: everything runs in the browser, nothing is sent to a server.
// Money is stored in US cents.
export const KEY = 'sr_demo_v2';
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
  ['cookie-butter', 'Cookie Butter Skillet', 'Spiced cookie butter mousse, a biscuit and lots of drizzle', 4, 1295, 8, true],
  ['cinnamon-roll', 'Cinnamon Roll', 'Cinnamon sugar swirls with vanilla glaze', 1, 400, 22, true],
  ['tiramisu', 'Tiramisu', 'Cocoa cookie, mascarpone swirl and a dusting of cocoa', 3, 525, 15, true],
  ['pb-jam', 'Peanut Butter & Jam', 'Peanut butter cream spiralled with raspberry jam', 4, 525, 12, false],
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

async function seed() {
  const products = PRODUCTS.map(([slug, name, description, category_id, price, stock, featured], i) =>
    ({ id: i + 1, slug, name, description, category_id, price, stock, featured, active: true, image: `/img/${slug}.webp` }));
  const people = [['Admin', DEMO_ACCOUNTS[1], 'admin'], ['Jane Baker', DEMO_ACCOUNTS[0], 'user'], ['Mike Carter', { email: 'mike@sugarrage.demo', password: 'user1234' }, 'user']];
  const users = [];
  for (const [name, account, role] of people) users.push({ id: users.length + 1, name, email: account.email, role, password: await hash(account.password) });

  const statuses = ['delivered', 'delivered', 'cancelled', 'delivered', 'delivered', 'delivered', 'shipping', 'delivered', 'confirmed', 'pending', 'pending'];
  const orders = statuses.map((status, i) => {
    const user = users[i % 5 === 3 ? 2 : 1];
    const items = [products[i % 12], products[(i + 5) % 12]].map((p, j) => ({ product_id: p.id, name: p.name, image: p.image, price: p.price, qty: 1 + ((i + j) % 3) }));
    items.forEach((l) => (l.line_total = l.price * l.qty));
    const subtotal = items.reduce((n, l) => n + l.line_total, 0);
    const at = Date.now() - (statuses.length - i) * 86400000;
    return {
      code: `SR${1001 + i}`, user_id: user.id, email: user.email, status, customer_name: user.name, phone: '555 010 2030',
      address: '12 Sweet Street, Springfield', note: '', payment_method: i % 3 ? 'cod' : 'bank', items, subtotal,
      shipping_fee: shipping(subtotal), total: subtotal + shipping(subtotal), created_at: new Date(at).toISOString(),
      events: PATH[status].map((s, k) => ({ status: s, at: new Date(at + k * 3600000).toISOString() })),
    };
  });
  return { users, products, orders, session: null };
}

export function createBackend(storage) {
  let memory = null; // used when the browser blocks storage

  async function load() {
    try {
      const saved = JSON.parse(storage.getItem(KEY));
      if (saved?.products && saved.users && saved.orders) return saved;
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
      && (!q || `${o.code} ${o.customer_name} ${o.phone}`.toLowerCase().includes(q))).reverse(), d, 8);
  };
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
        const user = { id: db.users.length + 1, name: text(d.name, 'Name', 2, 80), email, role: 'user', password: passwordHash };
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
          note: String(d.note ?? '').trim().slice(0, 300), payment_method: d.payment_method,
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
      case 'admin.stats': {
        needAdmin();
        const sum = (keep) => db.orders.filter((o) => keep.includes(o.status)).reduce((n, o) => n + o.total, 0);
        const by_status = {};
        for (const o of db.orders) by_status[o.status] = (by_status[o.status] || 0) + 1;
        return done({
          revenue: sum(['delivered']), open_value: sum(['pending', 'confirmed', 'shipping']), orders: db.orders.length, by_status,
          customers: db.users.filter((u) => u.role === 'user').length,
          low_stock: db.products.filter((p) => p.active && p.stock <= 5).sort((a, b) => a.stock - b.stock),
        });
      }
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
      case 'admin.users': needAdmin(); return done(paginate(db.users.map(publicUser), d, 10));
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
