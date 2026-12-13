import { api, html, raw, money, toCents, when, toast, state, STATUS, PAY } from './lib.js';
import { CHANNELS } from './mock-api.js';

const NEXT = { pending: ['confirmed', 'cancelled'], confirmed: ['shipping', 'cancelled'], shipping: ['delivered', 'cancelled'] };
const ACTION = { confirmed: 'Confirm', shipping: 'Ship', delivered: 'Delivered', cancelled: 'Cancel' };
const IMAGES = ['strawberry-shortcake', 'pink-sugar', 'sea-salt-chunk', 'candy-gem', 'vanilla-drizzle', 'vanilla-swirl', 'caramel-stripe', 'cinnamon-roll', 'tiramisu', 'pb-jam', 'hazelnut-crunch'].map((n) => `/img/${n}.webp`);
// one fixed colour per category, checked for colour-blind separation
const SLICES = ['#ab2b1f', '#d98a1f', '#7a3f9a', '#e0709c'];
let products = [];

const ICONS = {
  overview: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10',
  orders: 'M6 4h12v17H6zM9 4V3h6v1M9 11l2 2 4-4',
  products: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  customers: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  sales: 'M12 3v18M16 7H10a3 3 0 000 6h4a3 3 0 010 6H8',
  rate: 'M3 12h4l3-7 4 14 3-7h4',
  bell: 'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4',
};
const icon = (name) => html`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
const day = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const dollars = (cents) => `$${Math.round(cents / 100).toLocaleString('en-US')}`;
const badge = (status) => html`<span class="status ${status}">${STATUS[status]}</span>`;
const pager = (d, params, base) => {
  if (d.pages < 2) return '';
  const shown = [...new Set([1, d.page - 1, d.page, d.page + 1, d.pages])].filter((n) => n >= 1 && n <= d.pages);
  return html`<nav class="pager" aria-label="Pagination">${shown.map((n, i) => html`${i && n - shown[i - 1] > 1 ? raw('<i>…</i>') : ''}<a href="${base}?${new URLSearchParams({ ...params, page: n })}" ${raw(n === d.page ? 'aria-current="page"' : '')}>${n}</a>`)}</nav>`;
};
const opt = (value, label, current) => html`<option value="${value}" ${raw(String(value) === String(current ?? '') ? 'selected' : '')}>${label}</option>`;

// ---------- charts ----------
const niceMax = (v) => { const step = 10 ** Math.floor(Math.log10(Math.max(v, 1))); return [1, 2, 2.5, 4, 5, 8, 10].map((m) => m * step).find((m) => m >= v); };

function lineChart(series, label) {
  const W = 640, H = 250, L = 58, R = 26, T = 12, B = 28;
  const max = niceMax(Math.max(...series.flatMap((s) => [s.current, s.previous]), 100));
  const x = (i) => L + (i * (W - L - R)) / (series.length - 1);
  const y = (v) => H - B - (v / max) * (H - T - B);
  // smooth curve with flat tangents, so it never overshoots the real values
  const path = (key) => series.map((s, i) => {
    if (!i) return `M${x(0)} ${y(s[key])}`;
    const mid = (x(i - 1) + x(i)) / 2;
    return `C${mid} ${y(series[i - 1][key])} ${mid} ${y(s[key])} ${x(i)} ${y(s[key])}`;
  }).join('');
  const every = Math.ceil(series.length / 7);
  const col = (W - L - R) / (series.length - 1);
  return html`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">
    ${[0, 0.25, 0.5, 0.75, 1].map((f) => html`<line class="gridline" x1="${L}" x2="${W - R}" y1="${y(max * f)}" y2="${y(max * f)}"/><text x="${L - 8}" y="${y(max * f) + 4}" text-anchor="end">${dollars(max * f)}</text>`)}
    ${series.map((s, i) => i % every ? '' : html`<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${day(s.date)}</text>`)}
    <path class="line-prev" d="${path('previous')}"/><path class="line-now" d="${path('current')}"/>
    ${series.map((s, i) => html`<g class="hit" data-tip="${day(s.date)}: ${money(s.current)} (before: ${money(s.previous)})">
      <rect x="${x(i) - col / 2}" y="${T}" width="${col}" height="${H - T - B}"/><line x1="${x(i)}" x2="${x(i)}" y1="${T}" y2="${H - B}"/>
      <circle class="dot-prev" cx="${x(i)}" cy="${y(s.previous)}" r="4"/><circle class="dot-now" cx="${x(i)}" cy="${y(s.current)}" r="4.5"/></g>`)}
  </svg>`;
}

function donut(parts) {
  const total = parts.reduce((n, p) => n + p.units, 0) || 1;
  const R = 62, C = 2 * Math.PI * R;
  let start = 0;
  return html`<div class="donut"><svg viewBox="0 0 160 160" role="img" aria-label="Share of cookies sold by category">
    ${parts.map((p, i) => {
      const len = (p.units / total) * C, at = start;
      start += len;
      return html`<circle class="hit" data-tip="${p.name}: ${p.units} cookies" cx="80" cy="80" r="${R}" fill="none" stroke="${SLICES[i]}" stroke-width="28"
        stroke-dasharray="${Math.max(len - 2, 0)} ${C}" stroke-dashoffset="${-at}" transform="rotate(-90 80 80)"/>`;
    })}
    <text x="80" y="78" text-anchor="middle" class="big">${total.toLocaleString('en-US')}</text><text x="80" y="96" text-anchor="middle">cookies sold</text></svg>
    <ul>${parts.map((p, i) => html`<li><i style="background:${SLICES[i]}"></i>${p.name}<b>${Math.round((p.units / total) * 100)}%</b></li>`)}</ul></div>`;
}

function bars(items) {
  const max = niceMax(Math.max(...items.map((c) => c.sales), 100));
  return html`<div class="bars">${items.map((c) => html`<div class="bar hit" data-tip="${c.name}: ${money(c.sales)}">
    <div class="col"><b>${dollars(c.sales)}</b><span style="height:${((c.sales / max) * 100).toFixed(1)}%"></span></div><small>${c.name}</small></div>`)}</div>`;
}

// ---------- pages ----------
async function overview(params) {
  const range = params.range === 'month' ? 'month' : 'week';
  const s = await api('admin.stats', { range });
  const versus = range === 'week' ? 'last week' : 'previous 30 days';
  const delta = (now, before) => {
    if (!before) return html`<small>No earlier data</small>`;
    const pct = ((now - before) / before) * 100;
    return html`<small class="${pct >= 0 ? 'up' : 'down'}">${pct >= 0 ? '↑' : '↓'} ${Math.abs(pct).toFixed(1)}% <em>vs ${versus}</em></small>`;
  };
  const kpi = (label, value, key, name) => html`<article class="kpi"><div><span>${label}</span><b>${value}</b>${delta(s.now[key], s.before[key])}</div><i>${icon(name)}</i></article>`;
  const period = range === 'week' ? 'This week' : 'Last 30 days';
  return html`
    <div class="page-head"><div><h1>Welcome back, ${state.user.name.split(' ')[0]}!</h1><p>Here’s what’s happening with your store today.</p></div>
      <div class="range"><span>${day(s.series[0].date)} – ${day(s.series.at(-1).date)}, ${new Date().getFullYear()}</span>
        <a href="#/admin" ${raw(range === 'week' ? 'aria-current="page"' : '')}>7 days</a><a href="#/admin?range=month" ${raw(range === 'month' ? 'aria-current="page"' : '')}>30 days</a></div></div>
    <div class="kpis">${kpi('Total sales', dollars(s.now.sales), 'sales', 'sales')}${kpi('Total orders', s.now.orders.toLocaleString('en-US'), 'orders', 'orders')}
      ${kpi('Active customers', s.now.customers.toLocaleString('en-US'), 'customers', 'customers')}${kpi('Conversion rate', `${s.now.conversion.toFixed(2)}%`, 'conversion', 'rate')}</div>
    <div class="dash">
      <section class="box wide"><header><h2>Sales overview</h2><div class="legend-row"><span><i class="now"></i>${period}</span><span><i class="prev"></i>Before</span></div></header>
        ${lineChart(s.series, `Daily sales, ${period.toLowerCase()} compared with ${versus}`)}
        <details><summary>View as table</summary><div class="table"><table><thead><tr><th>Day</th><th>${period}</th><th>Before</th></tr></thead><tbody>
          ${s.series.map((d) => html`<tr><td>${day(d.date)}</td><td>${money(d.current)}</td><td>${money(d.previous)}</td></tr>`)}</tbody></table></div></details></section>
      <section class="box"><header><h2>Top categories</h2></header>${donut(s.categories)}
        ${s.best ? html`<a class="best" href="#/admin/products"><img src="${s.best.image}" alt=""><span><b>${s.best.name}</b>Best seller<em>${s.best.units} sold ${period.toLowerCase()}</em></span></a>` : ''}</section>
      <section class="box wide"><header><h2>Recent orders</h2><a class="more" href="#/admin/orders">View all</a></header>
        <div class="table"><table><thead><tr><th>Order ID</th><th>Customer</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead><tbody>
          ${s.recent.map((o) => html`<tr><td><a href="#/order/${o.code}"><b>#${o.code}</b></a></td><td>${o.customer_name}</td><td>${day(o.created_at)}</td><td>${money(o.total)}</td><td>${badge(o.status)}</td></tr>`)}</tbody></table></div></section>
      <section class="box"><header><h2>Sales by channel</h2><span class="note">${period}</span></header>${bars(s.channels)}</section>
      <section class="box wide"><header><h2>Orders by status</h2><span class="note">All time</span></header>
        <div class="chips">${Object.keys(STATUS).map((k) => html`<a href="#/admin/orders?status=${k}">${badge(k)}<b>${s.by_status[k] || 0}</b></a>`)}</div></section>
      <section class="box"><header><h2>Low stock</h2><a class="more" href="#/admin/products?sort=stock">Restock</a></header>
        ${s.low_stock.length ? s.low_stock.map((p) => html`<div class="stock-row"><img src="${p.image}" alt=""><span>${p.name}</span><b class="${p.stock ? 'warn' : 'out'}">${p.stock ? `⚠ ${p.stock} left` : '✕ Sold out'}</b></div>`) : html`<p>Stock looks good.</p>`}</section>
    </div>`;
}

async function orders(params) {
  const d = await api('admin.orders', { ...params, per_page: 10 });
  return html`<div class="page-head"><div><h1>Orders</h1><p>${d.total} orders</p></div></div>
    <form class="filters admin-filters" data-admin="orderfilter">
      <label class="wide">Search code, name, phone or email<input name="q" value="${params.q || ''}"></label>
      <label>Status<select name="status">${opt('', 'All', params.status)}${Object.entries(STATUS).map(([k, v]) => opt(k, v, params.status))}</select></label>
      <button class="btn maroon">Filter</button></form>
    <section class="box"><div class="table"><table><thead><tr><th>Order ID</th><th>Customer</th><th>Items</th><th>Channel</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>
    ${d.items.map((o) => html`<tr><td><a href="#/order/${o.code}"><b>#${o.code}</b></a><br><small>${when(o.created_at)}</small></td>
      <td>${o.customer_name}<br><small>${o.phone}<br>${o.address}</small></td>
      <td class="items">${o.items.map((i) => `${i.name} × ${i.qty}`).join(', ')}${o.note ? html`<br><small>Note: ${o.note}</small>` : ''}</td>
      <td>${CHANNELS[o.channel]}<br><small>${PAY[o.payment_method]}</small></td><td><b>${money(o.total)}</b></td><td>${badge(o.status)}</td>
      <td class="actions">${(NEXT[o.status] || []).map((n) => html`<button class="btn sm ${n === 'cancelled' ? 'ghost' : ''}" data-admin="status" data-code="${o.code}" data-status="${n}">${ACTION[n]}</button>`)}</td></tr>`)}
    </tbody></table></div>${d.items.length ? '' : html`<p class="empty">No orders match.</p>`}</section>
    ${pager(d, params, '#/admin/orders')}`;
}

async function productPage(params) {
  const d = await api('admin.products', { ...params, per_page: 20 });
  products = d.items;
  return html`<div class="page-head"><div><h1>Products & stock</h1><p>${d.total} cookies</p></div><button type="button" class="btn maroon" data-admin="edit" data-id="">+ Add cookie</button></div>
    <form class="filters admin-filters" data-admin="productfilter"><label class="wide">Search<input name="q" value="${params.q || ''}"></label>
      <label>Sort by<select name="sort">${opt('', 'Featured', params.sort)}${opt('stock', 'Lowest stock first', params.sort)}</select></label>
      <button class="btn maroon">Filter</button></form>
    <div id="editor"></div>
    <section class="box"><div class="table"><table><thead><tr><th>Cookie</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th></th></tr></thead><tbody>
    ${d.items.map((p) => html`<tr><td class="with-img"><img src="${p.image}" alt="">${p.name}</td><td>${p.category_name}</td><td>${money(p.price)}</td><td class="${p.stock <= 5 ? 'issue' : ''}">${p.stock}</td>
      <td>${p.active ? 'On sale' : 'Hidden'}</td><td><button class="btn sm" data-admin="edit" data-id="${p.id}">Edit</button></td></tr>`)}</tbody></table></div></section>
    ${pager(d, params, '#/admin/products')}`;
}

const editor = (p) => html`<form class="box form" data-admin="save"><h2>${p.id ? `Edit: ${p.name}` : 'New cookie'}</h2>
  <input type="hidden" name="id" value="${p.id || ''}"><input type="hidden" name="expected_stock" value="${p.stock ?? ''}">
  <label>Name<input name="name" required maxlength="80" value="${p.name || ''}"></label>
  <label>Slug<input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" value="${p.slug || ''}"></label>
  <label>Description<textarea name="description" maxlength="400" rows="2">${p.description || ''}</textarea></label>
  <label>Category<select name="category_id">${state.categories.map((c) => opt(c.id, c.name, p.category_id))}</select></label>
  <label>Price ($)<input name="price" type="number" required min="0.5" max="10000" step="0.01" value="${p.price ? (p.price / 100).toFixed(2) : ''}"></label>
  <label>Stock<input name="stock" type="number" required min="0" step="1" value="${p.stock ?? 0}"></label>
  <label>Image (/img/... or https://)<input name="image" required list="imgs" value="${p.image || IMAGES[0]}"></label>
  <datalist id="imgs">${IMAGES.map((i) => html`<option value="${i}"></option>`)}</datalist>
  <label><input type="checkbox" name="featured" ${raw(p.featured ? 'checked' : '')}>Featured</label>
  <label><input type="checkbox" name="active" ${raw(p.active === false ? '' : 'checked')}>On sale (untick to hide)</label>
  <p class="error" hidden></p><div><button class="btn maroon">Save</button> <button type="button" class="btn ghost" data-admin="close">Close</button></div></form>`;

async function customers(params) {
  const d = await api('admin.users', params);
  return html`<div class="page-head"><div><h1>Customers</h1><p>${d.total} accounts, biggest spenders first</p></div></div>
    <form class="filters admin-filters" data-admin="customerfilter"><label class="wide">Search name or email<input name="q" value="${params.q || ''}"></label><span></span><button class="btn maroon">Filter</button></form>
    <section class="box"><div class="table"><table><thead><tr><th>Customer</th><th>Orders</th><th>Total spent</th><th>Last order</th><th>Joined</th><th>Role</th></tr></thead><tbody>
    ${d.items.map((u) => html`<tr><td><b>${u.name}</b><br><small>${u.email}</small></td><td>${u.orders}</td><td>${money(u.spent)}</td>
      <td>${u.last_order ? day(u.last_order) : '—'}</td><td>${u.joined_at ? day(u.joined_at) : '—'}</td><td>${u.id === state.user.id ? 'admin (you)'
      : html`<select data-role="${u.id}" aria-label="Role of ${u.email}">${opt('user', 'user', u.role)}${opt('admin', 'admin', u.role)}</select>`}</td></tr>`)}
    </tbody></table></div></section>${pager(d, params, '#/admin/customers')}`;
}

const PAGES = { '': ['Overview', 'overview', overview], orders: ['Orders', 'orders', orders], products: ['Products & stock', 'products', productPage], customers: ['Customers', 'customers', customers] };

export async function adminView(tab = '', q) {
  if (state.user?.role !== 'admin') return html`<p class="error">This page is for admins only. <a class="link" href="#/login">Sign in</a></p>`;
  const key = Object.hasOwn(PAGES, tab || '') ? tab || '' : '';
  const body = await PAGES[key][2](Object.fromEntries(q));
  const { by_status } = await api('admin.stats');
  const waiting = by_status.pending || 0;
  return html`<div class="admin">
    <aside class="side">
      <a class="side-logo" href="#/admin">sugar rage</a>
      <nav>${Object.entries(PAGES).map(([k, [label, name]]) => html`<a href="#/admin${k ? `/${k}` : ''}" ${raw(k === key ? 'aria-current="page"' : '')}>${icon(name)}${label}${k === 'orders' && waiting ? html`<em>${waiting}</em>` : ''}</a>`)}</nav>
      <div class="promo"><h3>Bake more sweet moments</h3><p>Keep this week’s flavors in stock.</p><a class="btn maroon sm" href="#/admin/products?sort=stock">Check stock</a><img src="/img/strawberry-shortcake.webp" alt=""></div>
      <div class="me"><b>${state.user.name[0]}</b><span>${state.user.name}<small>Store owner</small></span></div>
      <div class="side-links"><a href="#/">View store</a><button data-act="logout">Sign out</button><button data-act="reset">Reset demo data</button></div>
    </aside>
    <div class="board">
      <div class="topbar"><form data-admin="orderfilter" role="search">${icon('search')}<input name="q" placeholder="Search orders or customers…" aria-label="Search orders"></form>
        <a class="bell" href="#/admin/orders?status=pending" aria-label="${waiting} pending orders">${icon('bell')}${waiting ? html`<em>${waiting}</em>` : ''}</a></div>
      ${body}
      <p class="fake">Demo store: every customer, order and figure here is invented.</p>
    </div><div id="tip" role="tooltip" hidden></div></div>`;
}

const rerender = async () => (await import('./app.js')).render({ keepScroll: true });

// hover (or tap) details for the charts
const tip = (e) => {
  const box = document.querySelector('#tip');
  if (!box) return;
  const hit = e.target.closest?.('[data-tip]');
  box.hidden = !hit;
  if (!hit) return;
  box.textContent = hit.dataset.tip;
  box.style.left = `${Math.max(8, Math.min(e.clientX + 14, window.innerWidth - box.offsetWidth - 8))}px`;
  box.style.top = `${e.clientY - 40}px`;
};
document.addEventListener('pointermove', tip);
document.addEventListener('pointerdown', tip);

document.addEventListener('click', async (e) => {
  const el = e.target.closest('button[data-admin]');
  if (!el) return;
  const { admin, id, code, status } = el.dataset;
  if (admin === 'edit') {
    const box = document.querySelector('#editor');
    box.innerHTML = editor(products.find((p) => String(p.id) === id) || {});
    box.scrollIntoView({ behavior: 'smooth' });
  } else if (admin === 'close') {
    document.querySelector('#editor').innerHTML = '';
  } else if (admin === 'status') {
    if (status === 'cancelled' && !confirm(`Cancel order ${code}? Stock will be restored.`)) return;
    el.disabled = true;
    try { await api('admin.setStatus', { code, status }); toast('Order updated.'); } catch (err) { toast(err.message); }
    rerender();
  }
});

document.addEventListener('change', async (e) => {
  const uid = e.target.dataset.role;
  if (!uid) return;
  try { await api('admin.setRole', { user_id: +uid, role: e.target.value }); toast('Role changed.'); } catch (err) { toast(err.message); rerender(); }
});

const FILTERS = { orderfilter: '#/admin/orders', productfilter: '#/admin/products', customerfilter: '#/admin/customers' };
document.addEventListener('submit', async (e) => {
  const form = e.target.closest('form[data-admin]');
  if (!form) return;
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  const kind = form.dataset.admin;
  if (kind !== 'save') {
    location.hash = `${FILTERS[kind]}?${new URLSearchParams(Object.entries(data).filter(([, v]) => v !== ''))}`;
    return;
  }
  const error = form.querySelector('.error');
  const button = form.querySelector('button');
  button.disabled = true; error.hidden = true;
  try {
    await api('admin.saveProduct', { ...data, price: toCents(data.price), featured: !!data.featured, active: !!data.active });
    toast('Saved.'); await rerender();
  } catch (err) { error.textContent = err.message; error.hidden = false; button.disabled = false; }
});
