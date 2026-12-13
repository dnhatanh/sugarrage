import { api, html, raw, money, toCents, when, toast, cart, state, resetDemo, STATUS, PAY } from './lib.js';
import { DEMO_ACCOUNTS } from './mock-api.js';
import { adminView } from './admin.js';

const view = document.querySelector('#view');
let renderId = 0;

export function renderNav() {
  const n = cart.count();
  const u = state.user;
  document.querySelector('#nav').innerHTML = html`
    <button class="menu-btn" data-act="menu" aria-expanded="false" aria-controls="drawer"><i></i><span>Menu</span></button>
    <a href="#/" class="logo" aria-label="Sugar Rage home">sugar rage</a>
    <div class="nav-right"><a href="#/shop" class="btn maroon order-now">Order Now</a>
      <a href="#/cart" class="cartlink">Cart${n ? html`<span class="badge">${n}</span>` : ''}</a></div>`;
  document.querySelector('#drawer-links').innerHTML = html`
    ${u ? html`<p>Hi, ${u.name}</p><button class="link" data-act="logout">Sign out</button>`
        : html`<a href="#/login">Sign in</a><a href="#/register">Sign up</a>`}
    <hr><a href="#/">Home</a><a href="#/shop">Order</a>
    ${u ? html`<a href="#/orders">My orders</a>` : ''}${u?.role === 'admin' ? html`<a href="#/admin">Admin</a>` : ''}
    ${[['flavors', "This week's flavors"], ['locations', 'Locations'], ['catering', 'Catering'], ['rewards', 'Rewards'], ['faq', 'FAQ']]
      .map(([to, label]) => html`<button data-act="jump" data-to="${to}">${label}</button>`)}`;
}

function toggleMenu(open) {
  document.body.classList.toggle('menu-open', open);
  document.querySelector('#drawer').inert = !open;
  document.querySelector('.menu-btn')?.setAttribute('aria-expanded', String(open));
}

const TONES = {
  'strawberry-shortcake': '#f28c8c', 'pink-sugar': '#ffbacd', 'sea-salt-chunk': '#6b3d2a', 'candy-gem': '#2f8fbf',
  'vanilla-drizzle': '#4e3832', 'vanilla-swirl': '#a9b8e8', 'caramel-stripe': '#d98a3d', 'cookie-butter': '#8a3b1c',
  'cinnamon-roll': '#e3bd8b', tiramisu: '#a77b63', 'pb-jam': '#7a1f45', 'hazelnut-crunch': '#1f8f6b',
};
// colors come only from the fixed table above
const tone = (p) => raw(`style="background:${Object.hasOwn(TONES, p.slug) ? TONES[p.slug] : '#6e1028'}"`);

const card = (p) => html`
  <article class="card">
    <a class="art" href="#/product/${p.slug}" ${tone(p)}>
      ${p.stock === 0 ? html`<span class="tag out">Sold out</span>` : p.stock <= 5 ? html`<span class="tag">${p.stock} left</span>` : ''}
      <img src="${p.image}" alt="${p.name}" loading="lazy"></a>
    <h3>${p.name}</h3><p>${p.description}</p><div class="price">${money(p.price)}</div>
    <button class="btn" data-act="add" data-id="${p.id}" data-stock="${p.stock}" ${raw(p.stock ? '' : 'disabled')}>${p.stock ? 'Add to cart' : 'Sold out'}</button>
  </article>`;

const pager = (data, params, base) => data.pages < 2 ? '' : html`<nav class="pager" aria-label="Pagination">
  ${Array.from({ length: data.pages }, (_, i) => i + 1).map((n) => n === data.page ? html`<span aria-current="page">${n}</span>`
    : html`<a href="${base}?${new URLSearchParams({ ...params, page: n })}">${n}</a>`)}</nav>`;

const week = () => {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const end = new Date(d);
  end.setDate(d.getDate() + 6);
  const f = (x) => x.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  return `Week of ${f(d)} – ${f(end)}`;
};

const logoLetters = () => [...'sugar rage'].map((c, i) => c === ' ' ? html`<span class="space"></span>` : html`<span style="--i:${i}" aria-hidden="true">${c}</span>`);

const intro = () => html`
  <section class="intro">
    <h1 class="brand-big" aria-label="Sugar Rage">${logoLetters()}</h1>
    <p class="intro-tag">Warm, gooey cookies you will rage for.</p>
    <div class="stage">
      <svg class="arc" viewBox="0 0 800 200" aria-hidden="true"><path id="arc-path" d="M50 196 Q400 -36 750 196" fill="none"/>
        <text><textPath href="#arc-path" startOffset="50%" text-anchor="middle">Sea Salt Chunk Cookie</textPath></text></svg>
      <video class="spin" autoplay muted loop playsinline preload="auto" poster="/video/hero-poster.jpg" aria-label="A sea salt chunk cookie spinning">
        <source src="/video/hero.webm" type="video/webm"><source src="/video/hero.mp4" type="video/mp4"></video>
      ${[1, 2, 3, 4, 5, 6].map((n) => html`<i class="spark s${n}" aria-hidden="true">✦</i>`)}
    </div>
    <div class="intro-cta"><a class="btn cream" href="#/shop">Order now</a><button class="btn outline" data-act="jump" data-to="flavors">This week’s flavors</button></div>
    <button class="video-toggle" data-act="video" aria-label="Pause video">❚❚</button>
  </section>
  <div class="marquee" aria-hidden="true"><div>${Array(8).fill(html`<span>Baked fresh daily ✦ Free delivery over $25 ✦ Worth the rage ✦&nbsp;</span>`)}</div></div>`;

// start the hero video and reveal sections on scroll
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
let observer;
function enhance() {
  const video = view.querySelector('video.spin');
  if (video) {
    video.muted = true; // required for autoplay
    if (calm.matches) { video.autoplay = false; video.pause(); setToggle(true); } else video.play().catch(() => setToggle(true));
  }
  observer?.disconnect();
  if (calm.matches || !('IntersectionObserver' in window)) return;
  observer = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); observer.unobserve(e.target); }
  }), { threshold: 0.08 });
  view.querySelectorAll('.block, .carousel').forEach((el) => { el.classList.add('reveal'); observer.observe(el); });
}
function setToggle(paused) {
  const b = view.querySelector('.video-toggle');
  if (b) { b.textContent = paused ? '▶' : '❚❚'; b.setAttribute('aria-label', paused ? 'Play video' : 'Pause video'); }
}

const FAQS = [
  ['How much is delivery?', 'Delivery is $2.00 and free on orders of $25.00 or more.'],
  ['Can I cancel an order?', 'Yes, while it is still pending. Open the order from My orders and choose Cancel.'],
  ['How do I follow my order?', 'Each order shows its progress: pending, confirmed, shipping, delivered.'],
  ['Is this a real shop?', 'No. Sugar Rage is a demo: no cookies are baked and no money is charged.'],
];

const slide = (cls, tag, title, text, images) => html`<article class="slide ${cls}">
  <div><span class="pill">${tag}</span><h2>${title}</h2><p>${text}</p><a class="btn maroon" href="#/shop">Order now</a></div>
  <div class="pics">${images.map((n) => html`<img src="/img/${n}.webp" alt="">`)}</div></article>`;

async function home() {
  const data = await api('products', { featured: true, per_page: 6 });
  return html`
    ${intro()}
    <section class="carousel" aria-label="Promotions">
      <div class="slides">
        ${slide('yellow', 'New this week', 'Worth the rage', 'Chewy, gooey cookies baked fresh every day.', ['hazelnut-crunch'])}
        ${slide('pink', 'Curated boxes', 'Share the sweet', 'Mix your favourites and make someone’s day.', ['strawberry-shortcake', 'tiramisu', 'pb-jam'])}
        ${slide('wine', 'Delivery', 'Free over $25', 'Fill the box and we bring it to your door.', ['cinnamon-roll', 'candy-gem'])}
      </div>
      <div class="arrows"><button data-act="slide" data-dir="-1" aria-label="Previous">‹</button><button data-act="slide" data-dir="1" aria-label="Next">›</button></div>
    </section>

    <section class="block center" id="flavors">
      <span class="pill">${week()}</span><h1>This Week’s Flavors</h1><p>New and returning flavors drop each week. Try them before they’re gone!</p>
      <div class="grid three">${data.items.map(card)}</div>
      <a class="btn maroon big" href="#/shop">See the full lineup</a>
    </section>

    <section class="block feature">
      <div class="collage"><img src="/img/caramel-stripe.webp" alt=""><img src="/img/vanilla-swirl.webp" alt=""><img src="/img/sea-salt-chunk.webp" alt=""><img src="/img/pink-sugar.webp" alt=""></div>
      <div class="feature-copy"><span class="pill">Baked Fresh Daily</span><h2>From our oven, to your home.</h2><p>Nothing beats a warm box of cookies shared with the people you love.</p><a class="btn" href="#/shop">Order now</a></div>
    </section>

    <section class="block duo">
      <article class="tile pink" id="catering"><h2>Sugar Rage Catering</h2><p>Birthdays, offices and weddings: build a big box for your whole crowd.</p><a class="btn maroon" href="#/shop">Order catering</a></article>
      <article class="tile yellow" id="rewards"><h2>Sugar Rage Rewards</h2><p>Collect crumbs with every order and climb from Bronze to Pink. (Preview only.)</p><a class="btn maroon" href="${state.user ? '#/orders' : '#/register'}">${state.user ? 'See my orders' : 'Join now'}</a></article>
    </section>

    <section class="block stripes center" id="locations">
      <div class="ribbon"><img src="/img/bow.svg" alt=""><div class="script">Find us</div>
        <p><b>Downtown</b><br>12 Sweet Street · 9am–10pm</p><p><b>Riverside</b><br>48 River Road · 10am–9pm</p><p><b>Old Town</b><br>7 Baker Lane · 9am–8pm</p></div>
    </section>

    <section class="block faq" id="faq"><h2>FAQs</h2>${FAQS.map(([q, a]) => html`<details><summary>${q}</summary><p>${a}</p></details>`)}</section>`;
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
    <div class="art" ${tone(p)}><img src="${p.image}" alt="${p.name}"></div>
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
  toggleMenu(false);
  try {
    const out = await (Object.hasOwn(routes, name) ? routes[name] : home)(arg, new URLSearchParams(query));
    if (id !== renderId) return; // the user already moved on
    view.innerHTML = out;
    enhance();
  } catch (e) {
    if (id !== renderId) return;
    if (e.status === 401) { state.user = null; renderNav(); view.innerHTML = needLogin(location.hash); return; }
    view.innerHTML = html`<p class="error">${e.message}</p>`;
  }
  const target = state.jump && document.getElementById(state.jump);
  state.jump = null;
  if (target) target.scrollIntoView(); else if (!keepScroll) window.scrollTo(0, 0);
}

// ---------- events ----------
document.addEventListener('click', async (e) => {
  if (e.target.closest('#drawer a') || e.target.id === 'scrim') toggleMenu(false);
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled || el.tagName === 'SELECT') return;
  const { act, id, code } = el.dataset;
  try {
    if (act === 'menu') {
      toggleMenu(!document.body.classList.contains('menu-open'));
    } else if (act === 'close') {
      toggleMenu(false);
    } else if (act === 'jump') {
      toggleMenu(false);
      const target = document.getElementById(el.dataset.to);
      if (target) target.scrollIntoView({ behavior: 'smooth' });
      else { state.jump = el.dataset.to; location.hash = '#/'; }
    } else if (act === 'video') {
      const video = view.querySelector('video.spin');
      if (video.paused) video.play(); else video.pause();
      setToggle(video.paused);
    } else if (act === 'slide') {
      const strip = document.querySelector('.slides');
      strip.scrollBy({ left: +el.dataset.dir * strip.firstElementChild.offsetWidth, behavior: 'smooth' });
    } else if (act === 'add') {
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
// the cookie drifts with the mouse pointer
window.addEventListener('pointermove', (e) => {
  const stage = e.pointerType === 'mouse' && !calm.matches && view.querySelector('.stage');
  if (!stage) return;
  stage.style.setProperty('--x', (e.clientX / window.innerWidth - 0.5).toFixed(3));
  stage.style.setProperty('--y', (e.clientY / window.innerHeight - 0.5).toFixed(3));
});
window.addEventListener('keydown', (e) => e.key === 'Escape' && toggleMenu(false));

try {
  [state.user, state.categories] = await Promise.all([api('me'), api('categories')]);
} catch (e) { console.warn(e.message); }
render();
