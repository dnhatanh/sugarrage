import { UserError } from './db.js';
import { hashPassword, verifyPassword, safeEqual, sessionSecret, makeSession, readSession, sessionCookie } from './auth.js';

// action -> [hàm SQL, mức quyền]. Quyền admin còn được kiểm tra lại trong database.
const ACTIONS = {
  'categories': ['sr_category_list', 'public'],
  'products': ['sr_product_list', 'public'],
  'product': ['sr_product_get', 'public'],
  'cart.quote': ['sr_cart_quote', 'public'],
  'checkout': ['sr_checkout', 'user'],
  'orders.mine': ['sr_my_orders', 'user'],
  'orders.get': ['sr_order_get', 'user'],
  'orders.cancel': ['sr_order_cancel', 'user'],
  'admin.stats': ['sr_admin_stats', 'admin'],
  'admin.products': ['sr_admin_products', 'admin'],
  'admin.saveProduct': ['sr_admin_save_product', 'admin'],
  'admin.orders': ['sr_admin_orders', 'admin'],
  'admin.setStatus': ['sr_admin_set_status', 'admin'],
  'admin.users': ['sr_admin_users', 'admin'],
  'admin.setRole': ['sr_admin_set_role', 'admin'],
};

const text = (value, label, min, max) => {
  const s = typeof value === 'string' ? value.trim() : '';
  if (s.length < min || s.length > max) throw new UserError(`${label} cần từ ${min} đến ${max} ký tự.`);
  return s;
};
const integer = (value, label, min, max) => {
  const n = Number(value);
  if (value === '' || value === null || !Number.isInteger(n) || n < min || n > max) {
    throw new UserError(`${label} phải là số nguyên từ ${min} đến ${max}.`);
  }
  return n;
};
const emailOf = (value) => {
  const s = text(value, 'Email', 5, 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw new UserError('Email không hợp lệ.');
  return s;
};
const itemsOf = (value) => {
  if (!Array.isArray(value) || value.length > 50) throw new UserError('Giỏ hàng không hợp lệ.');
  return value.map((i) => ({ id: integer(i?.id, 'Mã bánh', 1, 1e12), qty: integer(i?.qty, 'Số lượng', 1, 50) }));
};

// Làm sạch dữ liệu đầu vào theo từng action.
function clean(action, d) {
  if (['products', 'admin.products', 'orders.mine', 'admin.orders', 'admin.users'].includes(action)) {
    const out = {};
    for (const k of ['q', 'category', 'sort', 'status']) if (d[k]) out[k] = String(d[k]).slice(0, 80);
    for (const k of ['min', 'max']) if (d[k] !== undefined && d[k] !== '') out[k] = integer(d[k], 'Giá', 0, 100000000);
    if (d.featured) out.featured = true;
    out.page = integer(d.page ?? 1, 'Trang', 1, 100000);
    if (d.per_page) out.per_page = integer(d.per_page, 'Số dòng', 1, 50);
    return out;
  }
  switch (action) {
    case 'categories': case 'admin.stats': return {};
    case 'product': return { slug: text(d.slug, 'Slug', 1, 80) };
    case 'cart.quote': return { items: itemsOf(d.items) };
    case 'checkout': {
      const phone = String(d.phone ?? '').replace(/[\s.-]/g, '');
      if (!/^(\+84|0)\d{9,10}$/.test(phone)) throw new UserError('Số điện thoại không hợp lệ.');
      if (!['cod', 'bank'].includes(d.payment_method)) throw new UserError('Chọn phương thức thanh toán.');
      const items = itemsOf(d.items);
      if (!items.length) throw new UserError('Giỏ hàng đang trống.');
      return {
        items, phone, payment_method: d.payment_method,
        name: text(d.name, 'Họ tên', 2, 80), address: text(d.address, 'Địa chỉ', 8, 250),
        note: String(d.note ?? '').trim().slice(0, 300), idem_key: text(d.idem_key, 'Mã phiên đặt hàng', 8, 64),
      };
    }
    case 'orders.get': case 'orders.cancel': return { code: text(d.code, 'Mã đơn', 4, 20) };
    case 'admin.setStatus': return { code: text(d.code, 'Mã đơn', 4, 20), status: text(d.status, 'Trạng thái', 4, 20) };
    case 'admin.setRole': return { user_id: integer(d.user_id, 'Người dùng', 1, 1e12), role: text(d.role, 'Quyền', 4, 5) };
    case 'admin.saveProduct': {
      const slug = text(d.slug, 'Slug', 2, 60);
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw new UserError('Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang.');
      const image = text(d.image, 'Ảnh', 5, 500);
      if (!/^(\/img\/[\w.-]+|https:\/\/[^\s"'<>]+)$/.test(image)) throw new UserError('Ảnh phải là /img/... hoặc link https://');
      const out = {
        slug, image, name: text(d.name, 'Tên bánh', 2, 80), description: String(d.description ?? '').trim().slice(0, 400),
        category_id: integer(d.category_id, 'Danh mục', 1, 100000), price: integer(d.price, 'Giá (cent)', 50, 1000000),
        stock: integer(d.stock, 'Tồn kho', 0, 100000), featured: !!d.featured, active: !!d.active,
      };
      if (d.id) { out.id = integer(d.id, 'Mã', 1, 1e12); out.expected_stock = integer(d.expected_stock, 'Tồn kho cũ', 0, 100000); }
      return out;
    }
    default: return {};
  }
}

export function createHandler({ db, env = process.env }) {
  const secret = sessionSecret(env);

  async function authAction(action, d, secure) {
    const email = emailOf(d.email);
    const password = typeof d.password === 'string' ? d.password : '';
    const adminEmail = env.ADMIN_EMAIL?.trim().toLowerCase();
    let user;
    if (action === 'register') {
      if (password.length < 8 || password.length > 100) throw new UserError('Mật khẩu cần từ 8 đến 100 ký tự.');
      if (email === adminEmail) throw new UserError('Email này đã được đăng ký.');
      user = await db('sr_register', { email, name: text(d.name, 'Họ tên', 2, 80), password_hash: await hashPassword(password) });
    } else if (email === adminEmail && env.ADMIN_PASSWORD && safeEqual(password, env.ADMIN_PASSWORD)) {
      user = await db('sr_ensure_admin', { email, password_hash: await hashPassword(password) });
    } else {
      const found = await db('sr_login_lookup', { email });
      if (found?.locked) throw new UserError('Sai quá nhiều lần. Thử lại sau 15 phút.');
      const ok = !!found && password.length <= 100 && await verifyPassword(password, found.password_hash);
      if (found) await db('sr_login_result', { id: found.id, ok });
      if (!ok) throw new UserError('Email hoặc mật khẩu không đúng.');
      const { password_hash, locked, ...rest } = found;
      user = rest;
    }
    return { data: user, cookie: sessionCookie(makeSession(user.id, secret), secure) };
  }

  return async function handler(req, res) {
    const send = (status, body) => {
      res.statusCode = status;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.setHeader('cache-control', 'no-store');
      res.end(JSON.stringify(body));
    };
    try {
      if (req.method !== 'POST') return send(405, { error: 'Chỉ hỗ trợ POST.' });
      if (!String(req.headers['content-type']).startsWith('application/json')) return send(415, { error: 'Sai định dạng.' });
      const origin = req.headers.origin;
      if (origin && new URL(origin).host !== req.headers.host) return send(403, { error: 'Nguồn không hợp lệ.' });
      if (!db || !secret) return send(503, { error: 'Cửa hàng chưa được kết nối database (thiếu SUPABASE_URL / SUPABASE_SECRET_KEY).' });

      let body;
      try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch { body = null; }
      const action = body?.action;
      const input = body?.data && typeof body.data === 'object' ? body.data : {};
      const secure = req.headers['x-forwarded-proto'] === 'https';
      const uid = readSession(req.headers.cookie, secret);

      if (action === 'register' || action === 'login') {
        const { data, cookie } = await authAction(action, input, secure);
        res.setHeader('set-cookie', cookie);
        return send(200, { data });
      }
      if (action === 'logout') {
        res.setHeader('set-cookie', sessionCookie('', secure));
        return send(200, { data: true });
      }
      if (action === 'me') return send(200, { data: uid ? await db('sr_me', { actor_id: uid }) : null });

      if (typeof action !== 'string' || !Object.hasOwn(ACTIONS, action)) return send(404, { error: 'Không có chức năng này.' });
      const [fn, level] = ACTIONS[action];
      if (level !== 'public') {
        const me = uid ? await db('sr_me', { actor_id: uid }) : null;
        if (!me) return send(401, { error: 'Vui lòng đăng nhập.' });
        if (level === 'admin' && me.role !== 'admin') return send(403, { error: 'Bạn không có quyền quản trị.' });
      }
      // actor_id luôn lấy từ phiên đăng nhập, không bao giờ lấy từ client
      return send(200, { data: await db(fn, { ...clean(action, input), actor_id: uid }) });
    } catch (err) {
      if (err instanceof UserError) return send(400, { error: err.message });
      console.error(err);
      return send(500, { error: 'Lỗi máy chủ, thử lại sau.' });
    }
  };
}
