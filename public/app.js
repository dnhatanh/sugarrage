import { api, html, raw, money, toCents, when, toast, cart, state, resetDemo, STATUS, PAY } from './lib.js';
import { DEMO_ACCOUNTS } from './mock-api.js';
import { adminView } from './admin.js';

const view = document.querySelector('#view');
let renderId = 0;

export function renderNav() {
  const here = location.hash.split('?')[0] || '#/';
  const link = (href, label, cls = '') => html`<a href="${href}" class="${cls}" ${raw(here === href ? 'aria-current="page"' : '')}>${label}</a>`;
  const n = cart.count();
  const u = state.user;
  document.querySelector('#nav').innerHTML = html`
    ${link('#/', 'Home')}${link('#/shop', 'Shop')}
    ${u ? link('#/orders', 'My orders') : ''}${u?.role === 'admin' ? link('#/admin', 'Admin') : ''}
    <span class="grow"></span>
    ${u ? html`<span class="small">Hi, ${u.name}</span><button class="link" data-act="logout">Sign out</button>`
        : html`${link('#/login', 'Sign in', 'small')}${link('#/register', 'Sign up', 'small')}`}
    <a href="#/cart" class="cartlink">Cart${n ? html`<span class="badge">${n}</span>` : ''}</a>`;
}

const card = (p) => html`
  <article class="card">
    <a class="art" href="#/product/${p.slug}">
      ${p.stock === 0 ? html`<span class="tag out">Sold out</span>` : p.stock <= 5 ? html`<span class="tag">${p.stock} left</span>` : ''}
      <img src="${p.image}" alt="${p.name}" loading="lazy"></a>
    <h3>${p.name}</h3><p>${p.description}</p><div class="price">${money(p.price)}</div>
    <button class="btn" data-act="add" data-id="${p.id}" data-stock="${p.stock}" ${raw(p.stock ? '' : 'disabled')}>${p.stock ? 'Add to cart' : 'Sold out'}</button>
  </article>`;

const pager = (data, params, base) => data.pages < 2 ? '' : html`<nav class="pager" aria-label="Pagination">
  ${Array.from({ length: data.pages }, (_, i) => i + 1).map((n) => n === data.page ? html`<span aria-current="page">${n}</span>`
    : html`<a href="${base}?${new URLSearchParams({ ...params, page: n })}">${n}</a>`)}</nav>`;

async function home() {
  const data = await api('products', { featured: true, per_page: 4 });
  const word = [['s'], ['u'], ['G', 'l'], ['A', 'xl'], ['R', 'xl'], ['', 'gap'], ['r', 'l'], ['a'], ['g'], ['e.']];
  return html`
    <h1 class="wordmark" aria-label="Sugar Rage">${word.map(([c, k]) => html`<span class="${k || ''}">${c}</span>`)}</h1>
    <section class="hero">
      <div class="hero-copy"><h1>Worth the rage</h1><p>Chewy, gooey cookies baked fresh every day.</p><a class="btn maroon" href="#/shop">Shop now</a></div>
      <div class="hero-art"><div class="plate"><img src="/img/biscoff.svg" alt="Biscoff cookie"></div><img class="bow" src="/img/bow.svg" alt=""></div>
    </section>
    <div class="section-head"><h2>Featured</h2><a class="link" href="#/shop">View all</a></div>
    <div class="grid">${data.items.map(card)}</div>
    <div class="stripes"><div class="ribbon"><img src="/img/bow.svg" alt=""><div class="script">Menu</div>
      ${state.categories.map((c) => html`<a href="#/shop?category=${c.slug}">${c.name}</a>`)}</div></div>`;
}

async function shop(_, q) {
  const params = Object.fromEntries(q);
  const data = await api('products', { ...params, min: toCents(params.min), max: toCents(params.max) });
  const opt = (value, label, current) => html`<option value="${value}" ${raw(value === (current || '') ? 'selected' : '')}>${label}</option>`;
  return html`
    <h1>Shop</h1>
    <form class="filters" data-form="filters">
      <label class="wide">Search<input name="q" value="${params.q || ''}" placeholder="e.g. matcha"></label>
      <label>Category<select name="category">${opt('', 'All', params.category)}${state.categories.map((c) => opt(c.slug, c.name, params.category))}</select></label>
      <label>Min price ($)<input name="min" type="number" min="0" step="0.01" value="${params.min || ''}" placeholder="0"></label>
      <label>Max price ($)<input name="max" type="number" min="0" step="0.01" value="${params.max || ''}" placeholder="15"></label>
      <label>Sort by<select name="sort">${opt('', 'Featured', params.sort)}${opt('price_asc', 'Price: low to high', params.sort)}${opt('price_desc', 'Price: high to low', params.sort)}${opt('name', 'Name A–Z', params.sort)}</select></label>
      <button class="btn maroon">Filter</button>
    </form>
    <p>${data.total} cookies${Object.keys(params).some((k) => k !== 'page') ? html` · <a class="link" href="#/shop">Clear filters</a>` : ''}</p>
    ${data.items.length ? html`<div class="grid">${data.items.map(card)}</div>` : html`<p class="empty">No cookies match these filters.</p>`}
    ${pager(data, params, '#/shop')}`;
}

async function product(slug) {
  const p = await api('product', { slug });
  return html`<div class="detail">
    <div class="art"><img src="${p.image}" alt="${p.name}"></div>
    <div><a class="link" href="#/shop?category=${p.category}">${p.category_name}</a><h1>${p.name}</h1><p>${p.description}</p>
      <div class="price">${money(p.price)}</div><p>${p.stock ? `${p.stock} in stock` : 'Out of stock'}</p>
      <button class="btn" data-act="add" data-id="${p.id}" data-stock="${p.stock}" ${raw(p.stock ? '' : 'disabled')}>Add to cart</button></div></div>`;
}

const summary = (q) => html`
  <div class="row"><span>Subtotal</span><span>${money(q.subtotal)}</span></div>
  <div class="row"><span>Delivery</span><span>${q.shipping_fee ? money(q.shipping_fee) : 'Free'}</span></div>
  <div class="row total"><span>Total</span><span>${money(q.total)}</span></div>`;

async function cartView() {
  if (!cart.items().length) return html`<h1>Your cart</h1><p class="empty">Your cart is empty. <a class="link" href="#/shop">Browse cookies</a></p>`;
  const q = await api('cart.quote', { items: cart.items() });
  return html`<h1>Your cart</h1><div class="split">
    <div class="panel">${q.lines.map((l) => html`<div class="line">
      <img class="thumb" src="${l.image || '/img/classic.svg'}" alt="">
      <div><b>${l.name}</b><div>${money(l.price)}</div>${l.issue ? html`<div class="issue">${l.issue}</div>` : ''}
        <span class="qty"><button data-act="qty" data-id="${l.id}" data-qty="${l.qty - 1}" aria-label="Decrease">−</button>
        <input type="number" min="1" max="50" value="${l.qty}" data-qtyinput="${l.id}" aria-label="Quantity of ${l.name}">
        <button data-act="qty" data-id="${l.id}" data-qty="${l.qty + 1}" aria-label="Increase">+</button></span></div>
      <div><b>${money(l.line_total)}</b><br><button class="link" data-act="qty" data-id="${l.id}" data-qty="0">Remove</button></div></div>`)}</div>
    <div class="panel">${summary(q)}
      <p>${q.subtotal && q.shipping_fee ? `Add ${money(2500 - q.subtotal)} more for free delivery.` : ''}</p>
      ${q.ok ? html`<a class="btn" href="#/checkout">Checkout</a>` : html`<p class="issue">Fix the highlighted items to check out.</p>`}</div></div>`;
}

async function checkout() {
  if (!state.user) return needLogin('#/checkout');
  if (!cart.items().length) return cartView();
  const q = await api('cart.quote', { items: cart.items() });
  if (!q.ok) return cartView();
  return html`<h1>Checkout</h1><div class="split">
    <form class="panel form" data-form="checkout">
      <label>Full name<input name="name" required minlength="2" maxlength="80" autocomplete="name" value="${state.user.name}"></label>
      <label>Phone<input name="phone" required type="tel" autocomplete="tel" placeholder="555 010 2030"></label>
      <label>Delivery address<textarea name="address" required minlength="8" maxlength="250" rows="2" autocomplete="street-address"></textarea></label>
      <label>Note<textarea name="note" maxlength="300" rows="2"></textarea></label>
      <div><label><input type="radio" name="payment_method" value="cod" checked>${PAY.cod}</label>
        <label><input type="radio" name="payment_method" value="bank">${PAY.bank} (demo only, no real payment)</label></div>
      <p class="error" hidden></p><button class="btn">Place order</button></form>
    <div class="panel">${q.lines.map((l) => html`<div class="row"><span>${l.name} × ${l.qty}</span><span>${money(l.line_total)}</span></div>`)}<hr>${summary(q)}</div></div>`;
}

async function orders(_, q) {
  if (!state.user) return needLogin('#/orders');
  const params = Object.fromEntries(q);
  const data = await api('orders.mine', params);
  return html`<h1>Order history</h1>
    ${data.items.length ? data.items.map((o) => html`<a class="panel row" href="#/order/${o.code}">
      <span><b>${o.code}</b> · ${when(o.created_at)}<br>${o.items.map((i) => `${i.name} × ${i.qty}`).join(', ')}</span>
      <span style="text-align:right"><span class="status ${o.status}">${STATUS[o.status]}</span><br><b>${money(o.total)}</b></span></a>`)
      : html`<p class="empty">No orders yet.</p>`}
    ${pager(data, params, '#/orders')}`;
}

async function order(code) {
  if (!state.user) return needLogin(`#/order/${code}`);
  const o = await api('orders.get', { code });
  return html`<h1>Order ${o.code} <span class="status ${o.status}">${STATUS[o.status]}</span></h1><div class="split">
    <div class="panel">${o.items.map((i) => html`<div class="line"><img class="thumb" src="${i.image}" alt="">
      <div><b>${i.name}</b><div>${money(i.price)} × ${i.qty}</div></div><b>${money(i.line_total)}</b></div>`)}${summary(o)}</div>
    <div><div class="panel"><h3>Progress</h3><ul class="timeline">${o.events.map((e) => html`<li><b>${STATUS[e.status]}</b><br>${when(e.at)}</li>`)}</ul></div>
      <div class="panel"><h3>Deliver to</h3>${o.customer_name}<br>${o.phone}<br>${o.address}<br>${PAY[o.payment_method]}${o.note ? html`<p>Note: ${o.note}</p>` : ''}</div>
      ${o.status === 'pending' ? html`<button class="btn ghost" data-act="cancel" data-code="${o.code}">Cancel order</button>` : ''}</div></div>`;
}

function needLogin(next) {
  state.next = next;
  return authForm('login', 'Sign in to continue');
}

function authForm(mode, title) {
  const reg = mode === 'register';
  return html`<form class="panel form narrow" data-form="${mode}"><h2>${title || (reg ? 'Create account' : 'Sign in')}</h2>
    ${reg ? html`<label>Full name<input name="name" required minlength="2" autocomplete="name"></label>` : ''}
    <label>Email<input name="email" type="email" required autocomplete="email"></label>
    <label>Password<input name="password" type="password" required minlength="${reg ? 8 : 1}" autocomplete="${reg ? 'new-password' : 'current-password'}"></label>
    <p class="error" hidden></p><button class="btn maroon">${reg ? 'Sign up' : 'Sign in'}</button>
    <a class="link" href="${reg ? '#/login' : '#/register'}">${reg ? 'Have an account? Sign in' : 'New here? Create an account'}</a>
    ${reg ? html`<small>Demo site: please do not use a real password.</small>`
      : html`<div class="demo"><small>Demo accounts</small>${DEMO_ACCOUNTS.map((a) => html`<button type="button" class="btn ghost sm" data-act="demo" data-email="${a.email}">Sign in as ${a.label}</button>`)}</div>`}</form>`;
}

const routes = { '': home, shop, product, cart: cartView, checkout, orders, order, login: () => authForm('login'), register: () => authForm('register'), admin: adminView };

export async function render({ keepScroll = false } = {}) {
  const [path, query] = location.hash.slice(2).split('?');
  const [name = '', arg] = (path || '').split('/');
  const id = ++renderId;
  renderNav();
  try {
    const out = await (Object.hasOwn(routes, name) ? routes[name] : home)(arg, new URLSearchParams(query));
    if (id !== renderId) return; // the user already moved on
    view.innerHTML = out;
  } catch (e) {
    if (id !== renderId) return;
    if (e.status === 401) { state.user = null; renderNav(); view.innerHTML = needLogin(location.hash); return; }
    view.innerHTML = html`<p class="error">${e.message}</p>`;
  }
  if (!keepScroll) window.scrollTo(0, 0);
}

// ---------- events ----------
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled || el.tagName === 'SELECT') return;
  const { act, id, code } = el.dataset;
  try {
    if (act === 'add') {
      const have = cart.qty(+id);
      if (have >= Math.min(+el.dataset.stock, 50)) return toast('That is all we have left.');
      cart.set(+id, have + 1); renderNav(); toast('Added to cart 🍪');
    } else if (act === 'qty') {
      cart.set(+id, +el.dataset.qty); await render({ keepScroll: true });
    } else if (act === 'demo') {
      const account = DEMO_ACCOUNTS.find((a) => a.email === el.dataset.email);
      const form = el.closest('form');
      form.email.value = account.email; form.password.value = account.password; form.requestSubmit();
    } else if (act === 'reset') {
      if (confirm('Reset all demo data?')) resetDemo();
    } else if (act === 'logout') {
      await api('logout'); state.user = null; cart.clear(); location.hash = '#/'; render();
    } else if (act === 'cancel') {
      if (!confirm('Cancel this order?')) return;
      el.disabled = true; await api('orders.cancel', { code }); toast('Order cancelled.'); render();
    }
  } catch (err) { toast(err.message); el.disabled = false; }
});

document.addEventListener('change', (e) => {
  const id = e.target.dataset.qtyinput;
  if (id) { cart.set(+id, Math.floor(+e.target.value) || 1); render({ keepScroll: true }); }
});

document.addEventListener('submit', async (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form || !['filters', 'login', 'register', 'checkout'].includes(form.dataset.form)) return;
  e.preventDefault();
  const kind = form.dataset.form;
  const data = Object.fromEntries(new FormData(form));
  if (kind === 'filters') {
    location.hash = `#/shop?${new URLSearchParams(Object.entries(data).filter(([, v]) => v !== ''))}`;
    return;
  }
  const button = form.querySelector('button');
  const error = form.querySelector('.error');
  button.disabled = true; error.hidden = true;
  try {
    if (kind === 'checkout') {
      // same cart => same key, so a double click cannot create two orders
      const o = await api('checkout', { ...data, items: cart.items(), idem_key: cart.key() });
      cart.clear(); location.hash = `#/order/${o.code}`; toast('Order placed!');
    } else {
      state.user = await api(kind, data);
      const next = state.next || '#/'; state.next = null;
      if (location.hash === next) render(); else location.hash = next;
    }
  } catch (err) { error.textContent = err.message; error.hidden = false; button.disabled = false; }
});

window.addEventListener('hashchange', () => render());

try {
  [state.user, state.categories] = await Promise.all([api('me'), api('categories')]);
} catch (e) { console.warn(e.message); }
render();
