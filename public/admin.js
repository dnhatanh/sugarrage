import { api, html, raw, money, toCents, when, toast, state, STATUS, PAY } from './lib.js';

const NEXT = { pending: ['confirmed', 'cancelled'], confirmed: ['shipping', 'cancelled'], shipping: ['delivered', 'cancelled'] };
const ACTION = { confirmed: 'Xác nhận', shipping: 'Giao hàng', delivered: 'Đã giao xong', cancelled: 'Huỷ đơn' };
const IMAGES = ['classic', 'sea-salt', 'oatmeal', 'double-choco', 'white-choco', 'choco-hazelnut', 'biscoff', 'red-velvet', 'matcha', 'strawberry', 'confetti', 'rage-box'].map((n) => `/img/${n}.svg`);
let products = [];

const tabs = (current) => html`<div class="tabs">${[['', 'Tổng quan'], ['orders', 'Đơn hàng'], ['products', 'Sản phẩm'], ['users', 'Người dùng']]
  .map(([k, label]) => html`<a href="#/admin${k ? `/${k}` : ''}" ${raw(current === k ? 'aria-current="page"' : '')}>${label}</a>`)}</div>`;
const pager = (d, params, base) => d.pages < 2 ? '' : html`<nav class="pager">${Array.from({ length: d.pages }, (_, i) => i + 1)
  .map((n) => html`<a href="${base}?${new URLSearchParams({ ...params, page: n })}" ${raw(n === d.page ? 'aria-current="page"' : '')}>${n}</a>`)}</nav>`;
const opt = (value, label, current) => html`<option value="${value}" ${raw(String(value) === String(current ?? '') ? 'selected' : '')}>${label}</option>`;

async function overview() {
  const s = await api('admin.stats');
  return html`<div class="stats">
    <div class="stat">Doanh thu (đã giao)<b>${money(s.revenue)}</b></div>
    <div class="stat">Đang xử lý<b>${money(s.open_value)}</b></div>
    <div class="stat">Tổng đơn<b>${s.orders}</b></div>
    <div class="stat">Khách hàng<b>${s.customers}</b></div></div>
    <div class="split"><div class="panel"><h3>Đơn theo trạng thái</h3>${Object.entries(STATUS).map(([k, v]) => html`<a class="row" href="#/admin/orders?status=${k}"><span class="status ${k}">${v}</span><b>${s.by_status[k] || 0}</b></a>`)}</div>
    <div class="panel"><h3>Sắp hết hàng (≤ 5)</h3>${s.low_stock.length ? s.low_stock.map((p) => html`<div class="row"><span>${p.name}</span><b class="${p.stock ? '' : 'issue'}">${p.stock}</b></div>`) : 'Kho đang đủ.'}</div></div>`;
}

async function orders(params) {
  const d = await api('admin.orders', params);
  return html`<form class="filters" data-admin="orderfilter">
      <label class="wide">Tìm mã đơn, tên, SĐT<input name="q" value="${params.q || ''}"></label>
      <label>Trạng thái<select name="status">${opt('', 'Tất cả', params.status)}${Object.entries(STATUS).map(([k, v]) => opt(k, v, params.status))}</select></label>
      <button class="btn maroon">Lọc</button></form>
    <p>${d.total} đơn</p>
    ${d.items.map((o) => html`<div class="panel"><div class="row"><span><a href="#/order/${o.code}"><b>${o.code}</b></a> · ${when(o.created_at)}</span><span class="status ${o.status}">${STATUS[o.status]}</span></div>
      <div>${o.customer_name} · ${o.phone} · ${o.email}<br>${o.address} · ${PAY[o.payment_method]}${o.note ? html`<br>Ghi chú: ${o.note}` : ''}</div>
      <div>${o.items.map((i) => `${i.name} × ${i.qty}`).join(', ')}</div>
      <div class="row"><b>${money(o.total)}</b><span>${(NEXT[o.status] || []).map((n) => html` <button class="btn sm ${n === 'cancelled' ? 'ghost' : ''}" data-admin="status" data-code="${o.code}" data-status="${n}">${ACTION[n]}</button>`)}</span></div></div>`)}
    ${pager(d, params, '#/admin/orders')}`;
}

async function productPage(params) {
  const d = await api('admin.products', { ...params, per_page: 10 });
  products = d.items;
  return html`<form class="filters" data-admin="productfilter"><label class="wide">Tìm bánh<input name="q" value="${params.q || ''}"></label>
      <label>Sắp xếp<select name="sort">${opt('', 'Nổi bật', params.sort)}${opt('stock', 'Tồn kho thấp trước', params.sort)}</select></label>
      <button class="btn maroon">Lọc</button><button type="button" class="btn" data-admin="edit" data-id="">+ Thêm bánh</button></form>
    <div id="editor"></div>
    <div class="table"><table><thead><tr><th>Bánh</th><th>Danh mục</th><th>Giá</th><th>Tồn</th><th>Trạng thái</th><th></th></tr></thead><tbody>
    ${d.items.map((p) => html`<tr><td>${p.name}</td><td>${p.category_name}</td><td>${money(p.price)}</td><td class="${p.stock <= 5 ? 'issue' : ''}">${p.stock}</td>
      <td>${p.active ? 'Đang bán' : 'Đã ẩn'}</td><td><button class="btn sm" data-admin="edit" data-id="${p.id}">Sửa</button></td></tr>`)}</tbody></table></div>
    ${pager(d, params, '#/admin/products')}`;
}

const editor = (p) => html`<form class="panel form" data-admin="save"><h3>${p.id ? `Sửa: ${p.name}` : 'Thêm bánh mới'}</h3>
  <input type="hidden" name="id" value="${p.id || ''}"><input type="hidden" name="expected_stock" value="${p.stock ?? ''}">
  <label>Tên<input name="name" required maxlength="80" value="${p.name || ''}"></label>
  <label>Đường dẫn (slug, không dấu)<input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" value="${p.slug || ''}"></label>
  <label>Mô tả<textarea name="description" maxlength="400" rows="2">${p.description || ''}</textarea></label>
  <label>Danh mục<select name="category_id">${state.categories.map((c) => opt(c.id, c.name, p.category_id))}</select></label>
  <label>Giá ($)<input name="price" type="number" required min="0.5" max="10000" step="0.01" value="${p.price ? (p.price / 100).toFixed(2) : ''}"></label>
  <label>Tồn kho<input name="stock" type="number" required min="0" step="1" value="${p.stock ?? 0}"></label>
  <label>Ảnh (/img/... hoặc https://)<input name="image" required list="imgs" value="${p.image || IMAGES[0]}"></label>
  <datalist id="imgs">${IMAGES.map((i) => html`<option value="${i}"></option>`)}</datalist>
  <label><input type="checkbox" name="featured" ${raw(p.featured ? 'checked' : '')}>Nổi bật</label>
  <label><input type="checkbox" name="active" ${raw(p.active === false ? '' : 'checked')}>Đang bán (bỏ chọn để ẩn)</label>
  <p class="error" hidden></p><div><button class="btn maroon">Lưu</button> <button type="button" class="btn ghost" data-admin="close">Đóng</button></div></form>`;

async function users(params) {
  const d = await api('admin.users', params);
  return html`<div class="table"><table><thead><tr><th>Tên</th><th>Email</th><th>Quyền</th></tr></thead><tbody>
    ${d.items.map((u) => html`<tr><td>${u.name}</td><td>${u.email}</td><td>${u.id === state.user.id ? 'admin (bạn)'
      : html`<select data-role="${u.id}" aria-label="Quyền của ${u.email}">${opt('user', 'user', u.role)}${opt('admin', 'admin', u.role)}</select>`}</td></tr>`)}
    </tbody></table></div>${pager(d, params, '#/admin/users')}`;
}

export async function adminView(tab = '', q) {
  if (state.user?.role !== 'admin') return html`<p class="error">Trang này chỉ dành cho quản trị viên. <a class="link" href="#/login">Đăng nhập</a></p>`;
  const params = Object.fromEntries(q);
  const page = { '': overview, orders, products: productPage, users }[tab] || overview;
  return html`<h1>Quản trị</h1>${tabs(tab)}${await page(params)}`;
}

const rerender = async () => (await import('./app.js')).render({ keepScroll: true });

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
    if (status === 'cancelled' && !confirm(`Huỷ đơn ${code}? Tồn kho sẽ được hoàn lại.`)) return;
    el.disabled = true;
    try { await api('admin.setStatus', { code, status }); toast('Đã cập nhật đơn.'); } catch (err) { toast(err.message); }
    rerender();
  }
});

document.addEventListener('change', async (e) => {
  const uid = e.target.dataset.role;
  if (!uid) return;
  try { await api('admin.setRole', { user_id: +uid, role: e.target.value }); toast('Đã đổi quyền.'); } catch (err) { toast(err.message); rerender(); }
});

document.addEventListener('submit', async (e) => {
  const form = e.target.closest('form[data-admin]');
  if (!form) return;
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  const kind = form.dataset.admin;
  if (kind !== 'save') {
    const base = kind === 'orderfilter' ? '#/admin/orders' : '#/admin/products';
    location.hash = `${base}?${new URLSearchParams(Object.entries(data).filter(([, v]) => v !== ''))}`;
    return;
  }
  const error = form.querySelector('.error');
  const button = form.querySelector('button');
  button.disabled = true; error.hidden = true;
  try {
    await api('admin.saveProduct', { ...data, price: toCents(data.price), featured: !!data.featured, active: !!data.active });
    toast('Đã lưu.'); await rerender();
  } catch (err) { error.textContent = err.message; error.hidden = false; button.disabled = false; }
});
