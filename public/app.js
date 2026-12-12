import { api, html, raw, money, toCents, when, toast, cart, state, STATUS, PAY } from './lib.js';
import { adminView } from './admin.js';

const view = document.querySelector('#view');
let renderId = 0;

export function renderNav() {
  const here = location.hash.split('?')[0] || '#/';
  const link = (href, label, cls = '') => html`<a href="${href}" class="${cls}" ${raw(here === href ? 'aria-current="page"' : '')}>${label}</a>`;
  const n = cart.count();
  const u = state.user;
  document.querySelector('#nav').innerHTML = html`
    ${link('#/', 'Trang chủ')}${link('#/shop', 'Cửa hàng')}
    ${u ? link('#/orders', 'Đơn của tôi') : ''}${u?.role === 'admin' ? link('#/admin', 'Quản trị') : ''}
    <span class="grow"></span>
    ${u ? html`<span class="small">Chào, ${u.name}</span><button class="link" data-act="logout">Đăng xuất</button>`
        : html`${link('#/login', 'Đăng nhập', 'small')}${link('#/register', 'Đăng ký', 'small')}`}
    <a href="#/cart" class="cartlink">Giỏ hàng${n ? html`<span class="badge">${n}</span>` : ''}</a>`;
}

const card = (p) => html`
  <article class="card">
    <a class="art" href="#/product/${p.slug}">
      ${p.stock === 0 ? html`<span class="tag out">Hết hàng</span>` : p.stock <= 5 ? html`<span class="tag">Còn ${p.stock}</span>` : ''}
      <img src="${p.image}" alt="${p.name}" loading="lazy"></a>
    <h3>${p.name}</h3><p>${p.description}</p><div class="price">${money(p.price)}</div>
    <button class="btn" data-act="add" data-id="${p.id}" data-stock="${p.stock}" ${raw(p.stock ? '' : 'disabled')}>${p.stock ? 'Thêm vào giỏ' : 'Hết hàng'}</button>
  </article>`;

const pager = (data, params, base) => data.pages < 2 ? '' : html`<nav class="pager" aria-label="Phân trang">
  ${Array.from({ length: data.pages }, (_, i) => i + 1).map((n) => n === data.page ? html`<span aria-current="page">${n}</span>`
    : html`<a href="${base}?${new URLSearchParams({ ...params, page: n })}">${n}</a>`)}</nav>`;

async function home() {
  const data = await api('products', { featured: true, per_page: 4 });
  const word = [['s'], ['u'], ['G', 'l'], ['A', 'xl'], ['R', 'xl'], ['', 'gap'], ['r', 'l'], ['a'], ['g'], ['e.']];
  return html`
    <h1 class="wordmark" aria-label="Sugar Rage">${word.map(([c, k]) => html`<span class="${k || ''}">${c}</span>`)}</h1>
    <section class="hero">
      <div class="hero-copy"><h1>Ngọt đến phát cuồng</h1><p>Cookie dẻo nhân chảy, nướng mới mỗi ngày.</p><a class="btn maroon" href="#/shop">Mua ngay</a></div>
      <div class="hero-art"><div class="plate"><img src="/img/biscoff.svg" alt="Cookie Biscoff"></div><img class="bow" src="/img/bow.svg" alt=""></div>
    </section>
    <div class="section-head"><h2>Nổi bật</h2><a class="link" href="#/shop">Xem tất cả</a></div>
    <div class="grid">${data.items.map(card)}</div>
    <div class="stripes"><div class="ribbon"><img src="/img/bow.svg" alt=""><div class="script">Thực đơn</div>
      ${state.categories.map((c) => html`<a href="#/shop?category=${c.slug}">${c.name}</a>`)}</div></div>`;
}

async function shop(_, q) {
  const params = Object.fromEntries(q);
  const data = await api('products', { ...params, min: toCents(params.min), max: toCents(params.max) });
  const opt = (value, label, current) => html`<option value="${value}" ${raw(value === (current || '') ? 'selected' : '')}>${label}</option>`;
  return html`
    <h1>Cửa hàng</h1>
    <form class="filters" data-form="filters">
      <label class="wide">Tìm bánh<input name="q" value="${params.q || ''}" placeholder="vd: matcha"></label>
      <label>Danh mục<select name="category">${opt('', 'Tất cả', params.category)}${state.categories.map((c) => opt(c.slug, c.name, params.category))}</select></label>
      <label>Giá từ ($)<input name="min" type="number" min="0" step="0.01" value="${params.min || ''}" placeholder="0"></label>
      <label>Đến ($)<input name="max" type="number" min="0" step="0.01" value="${params.max || ''}" placeholder="15"></label>
      <label>Sắp xếp<select name="sort">${opt('', 'Nổi bật', params.sort)}${opt('price_asc', 'Giá tăng dần', params.sort)}${opt('price_desc', 'Giá giảm dần', params.sort)}${opt('name', 'Tên A–Z', params.sort)}</select></label>
      <button class="btn maroon">Lọc</button>
    </form>
    <p>${data.total} loại bánh${Object.keys(params).some((k) => k !== 'page') ? html` · <a class="link" href="#/shop">Xoá bộ lọc</a>` : ''}</p>
    ${data.items.length ? html`<div class="grid">${data.items.map(card)}</div>` : html`<p class="empty">Không có bánh nào khớp bộ lọc.</p>`}
    ${pager(data, params, '#/shop')}`;
}

async function product(slug) {
  const p = await api('product', { slug });
  return html`<div class="detail">
    <div class="art"><img src="${p.image}" alt="${p.name}"></div>
    <div><a class="link" href="#/shop?category=${p.category}">${p.category_name}</a><h1>${p.name}</h1><p>${p.description}</p>
      <div class="price">${money(p.price)}</div><p>${p.stock ? `Còn ${p.stock} chiếc` : 'Tạm hết hàng'}</p>
      <button class="btn" data-act="add" data-id="${p.id}" data-stock="${p.stock}" ${raw(p.stock ? '' : 'disabled')}>Thêm vào giỏ</button></div></div>`;
}

const summary = (q) => html`
  <div class="row"><span>Tạm tính</span><span>${money(q.subtotal)}</span></div>
  <div class="row"><span>Phí giao hàng</span><span>${q.shipping_fee ? money(q.shipping_fee) : 'Miễn phí'}</span></div>
  <div class="row total"><span>Tổng cộng</span><span>${money(q.total)}</span></div>`;

async function cartView() {
  if (!cart.items().length) return html`<h1>Giỏ hàng</h1><p class="empty">Giỏ đang trống. <a class="link" href="#/shop">Đi chọn bánh</a></p>`;
  const q = await api('cart.quote', { items: cart.items() });
  return html`<h1>Giỏ hàng</h1><div class="split">
    <div class="panel">${q.lines.map((l) => html`<div class="line">
      <img class="thumb" src="${l.image || '/img/classic.svg'}" alt="">
      <div><b>${l.name}</b><div>${money(l.price)}</div>${l.issue ? html`<div class="issue">${l.issue}</div>` : ''}
        <span class="qty"><button data-act="qty" data-id="${l.id}" data-qty="${l.qty - 1}" aria-label="Giảm">−</button>
        <input type="number" min="1" max="50" value="${l.qty}" data-qtyinput="${l.id}" aria-label="Số lượng ${l.name}">
        <button data-act="qty" data-id="${l.id}" data-qty="${l.qty + 1}" aria-label="Tăng">+</button></span></div>
      <div><b>${money(l.line_total)}</b><br><button class="link" data-act="qty" data-id="${l.id}" data-qty="0">Xoá</button></div></div>`)}</div>
    <div class="panel">${summary(q)}
      <p>${q.subtotal && q.shipping_fee ? `Mua thêm ${money(2500 - q.subtotal)} để được miễn phí giao hàng.` : ''}</p>
      ${q.ok ? html`<a class="btn" href="#/checkout">Thanh toán</a>` : html`<p class="issue">Sửa các dòng báo lỗi để thanh toán.</p>`}</div></div>`;
}

async function checkout() {
  if (!state.user) return needLogin('#/checkout');
  if (!cart.items().length) return cartView();
  const q = await api('cart.quote', { items: cart.items() });
  if (!q.ok) return cartView();
  return html`<h1>Thanh toán</h1><div class="split">
    <form class="panel form" data-form="checkout">
      <label>Họ tên<input name="name" required minlength="2" maxlength="80" autocomplete="name" value="${state.user.name}"></label>
      <label>Số điện thoại<input name="phone" required type="tel" autocomplete="tel" placeholder="0901234567"></label>
      <label>Địa chỉ giao hàng<textarea name="address" required minlength="8" maxlength="250" rows="2" autocomplete="street-address"></textarea></label>
      <label>Ghi chú<textarea name="note" maxlength="300" rows="2"></textarea></label>
      <div><label><input type="radio" name="payment_method" value="cod" checked>${PAY.cod}</label>
        <label><input type="radio" name="payment_method" value="bank">${PAY.bank} (tiệm liên hệ gửi thông tin)</label></div>
      <p class="error" hidden></p><button class="btn">Đặt hàng</button></form>
    <div class="panel">${q.lines.map((l) => html`<div class="row"><span>${l.name} × ${l.qty}</span><span>${money(l.line_total)}</span></div>`)}<hr>${summary(q)}</div></div>`;
}

async function orders(_, q) {
  if (!state.user) return needLogin('#/orders');
  const params = Object.fromEntries(q);
  const data = await api('orders.mine', params);
  return html`<h1>Lịch sử đơn hàng</h1>
    ${data.items.length ? data.items.map((o) => html`<a class="panel row" href="#/order/${o.code}">
      <span><b>${o.code}</b> · ${when(o.created_at)}<br>${o.items.map((i) => `${i.name} × ${i.qty}`).join(', ')}</span>
      <span style="text-align:right"><span class="status ${o.status}">${STATUS[o.status]}</span><br><b>${money(o.total)}</b></span></a>`)
      : html`<p class="empty">Bạn chưa có đơn nào.</p>`}
    ${pager(data, params, '#/orders')}`;
}

async function order(code) {
  if (!state.user) return needLogin(`#/order/${code}`);
  const o = await api('orders.get', { code });
  return html`<h1>Đơn ${o.code} <span class="status ${o.status}">${STATUS[o.status]}</span></h1><div class="split">
    <div class="panel">${o.items.map((i) => html`<div class="line"><img class="thumb" src="${i.image}" alt="">
      <div><b>${i.name}</b><div>${money(i.price)} × ${i.qty}</div></div><b>${money(i.line_total)}</b></div>`)}${summary(o)}</div>
    <div><div class="panel"><h3>Tiến trình</h3><ul class="timeline">${o.events.map((e) => html`<li><b>${STATUS[e.status]}</b><br>${when(e.at)}</li>`)}</ul></div>
      <div class="panel"><h3>Giao đến</h3>${o.customer_name}<br>${o.phone}<br>${o.address}<br>${PAY[o.payment_method]}${o.note ? html`<p>Ghi chú: ${o.note}</p>` : ''}</div>
      ${o.status === 'pending' ? html`<button class="btn ghost" data-act="cancel" data-code="${o.code}">Huỷ đơn</button>` : ''}</div></div>`;
}

function needLogin(next) {
  state.next = next;
  return authForm('login', 'Đăng nhập để tiếp tục');
}

function authForm(mode, title) {
  const reg = mode === 'register';
  return html`<form class="panel form narrow" data-form="${mode}"><h2>${title || (reg ? 'Tạo tài khoản' : 'Đăng nhập')}</h2>
    ${reg ? html`<label>Họ tên<input name="name" required minlength="2" autocomplete="name"></label>` : ''}
    <label>Email<input name="email" type="email" required autocomplete="email"></label>
    <label>Mật khẩu<input name="password" type="password" required minlength="${reg ? 8 : 1}" autocomplete="${reg ? 'new-password' : 'current-password'}"></label>
    <p class="error" hidden></p><button class="btn maroon">${reg ? 'Đăng ký' : 'Đăng nhập'}</button>
    <a class="link" href="${reg ? '#/login' : '#/register'}">${reg ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Đăng ký'}</a></form>`;
}

const routes = { '': home, shop, product, cart: cartView, checkout, orders, order, login: () => authForm('login'), register: () => authForm('register'), admin: adminView };

export async function render({ keepScroll = false } = {}) {
  const [path, query] = location.hash.slice(2).split('?');
  const [name = '', arg] = (path || '').split('/');
  const id = ++renderId;
  renderNav();
  try {
    const out = await (Object.hasOwn(routes, name) ? routes[name] : home)(arg, new URLSearchParams(query));
    if (id !== renderId) return; // người dùng đã chuyển trang khác
    view.innerHTML = out;
  } catch (e) {
    if (id !== renderId) return;
    if (e.status === 401) { state.user = null; renderNav(); view.innerHTML = needLogin(location.hash); return; }
    view.innerHTML = html`<p class="error">${e.message}</p>`;
  }
  if (!keepScroll) window.scrollTo(0, 0);
}

// ---------- sự kiện ----------
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled || el.tagName === 'SELECT') return;
  const { act, id, code } = el.dataset;
  try {
    if (act === 'add') {
      const have = cart.qty(+id);
      if (have >= Math.min(+el.dataset.stock, 50)) return toast('Bạn đã lấy tối đa số bánh còn lại.');
      cart.set(+id, have + 1); renderNav(); toast('Đã thêm vào giỏ 🍪');
    } else if (act === 'qty') {
      cart.set(+id, +el.dataset.qty); await render({ keepScroll: true });
    } else if (act === 'logout') {
      await api('logout'); state.user = null; cart.clear(); location.hash = '#/'; render();
    } else if (act === 'cancel') {
      if (!confirm('Huỷ đơn này?')) return;
      el.disabled = true; await api('orders.cancel', { code }); toast('Đã huỷ đơn.'); render();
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
      // cùng một giỏ => cùng mã, bấm lại khi mạng lỗi không tạo đơn trùng
      const o = await api('checkout', { ...data, items: cart.items(), idem_key: cart.key() });
      cart.clear(); location.hash = `#/order/${o.code}`; toast('Đặt hàng thành công!');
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
