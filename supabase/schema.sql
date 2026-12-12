-- Sugar Rage: chạy toàn bộ file này trong Supabase > SQL Editor (chạy lại được, không mất dữ liệu).
-- Tiền lưu bằng cent USD (350 = $3.50).
-- Mọi nghiệp vụ nằm trong các hàm sr_*(jsonb). Chỉ server (secret key) được gọi.

create table if not exists sr_users (
  id bigint generated always as identity primary key,
  name text not null,
  email text not null unique,
  password_hash text not null,
  role text not null default 'user' check (role in ('user','admin')),
  failed_attempts int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists sr_categories (
  id int generated always as identity primary key,
  slug text not null unique,
  name text not null,
  sort int not null default 0
);
create table if not exists sr_products (
  id bigint generated always as identity primary key,
  slug text not null unique,
  name text not null,
  description text not null default '',
  category_id int not null references sr_categories(id),
  price int not null check (price between 50 and 1000000),
  stock int not null default 0 check (stock >= 0),
  image text not null default '/img/classic.svg',
  featured boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists sr_orders (
  id bigint generated always as identity primary key,
  code text not null unique,
  user_id bigint not null references sr_users(id),
  status text not null default 'pending' check (status in ('pending','confirmed','shipping','delivered','cancelled')),
  customer_name text not null,
  phone text not null,
  address text not null,
  note text not null default '',
  payment_method text not null check (payment_method in ('cod','bank')),
  subtotal int not null,
  shipping_fee int not null,
  total int not null,
  idem_key text not null,
  created_at timestamptz not null default now(),
  unique (user_id, idem_key)
);
create table if not exists sr_order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references sr_orders(id) on delete cascade,
  product_id bigint not null references sr_products(id),
  name text not null,
  image text not null,
  price int not null,
  qty int not null check (qty > 0),
  line_total int not null
);
create table if not exists sr_order_events (
  id bigint generated always as identity primary key,
  order_id bigint not null references sr_orders(id) on delete cascade,
  status text not null,
  actor_id bigint references sr_users(id),
  created_at timestamptz not null default now()
);
create index if not exists sr_orders_user_idx on sr_orders(user_id, id desc);
create index if not exists sr_items_order_idx on sr_order_items(order_id);
create index if not exists sr_events_order_idx on sr_order_events(order_id);

-- ---------- tiện ích ----------
create or replace function sr_fail(msg text) returns void language plpgsql as $$
begin raise exception using errcode = 'P0001', message = msg; end $$;

create or replace function sr_user_json(u sr_users) returns jsonb language sql as $$
  select jsonb_build_object('id', u.id, 'name', u.name, 'email', u.email, 'role', u.role, 'created_at', u.created_at) $$;

create or replace function sr_require_admin(p jsonb) returns void language plpgsql as $$
begin
  if not exists (select 1 from sr_users where id = (p->>'actor_id')::bigint and role = 'admin') then
    perform sr_fail('Bạn không có quyền quản trị.');
  end if;
end $$;

create or replace function sr_product_json(x sr_products) returns jsonb language sql stable as $$
  select jsonb_build_object('id', x.id, 'slug', x.slug, 'name', x.name, 'description', x.description,
    'price', x.price, 'stock', x.stock, 'image', x.image, 'featured', x.featured, 'active', x.active,
    'category_id', x.category_id, 'category', c.slug, 'category_name', c.name)
  from sr_categories c where c.id = x.category_id $$;

create or replace function sr_page(p jsonb, def int) returns table(page int, per int) language sql as $$
  select greatest(coalesce((p->>'page')::int, 1), 1), least(greatest(coalesce((p->>'per_page')::int, def), 1), 50) $$;

-- phí ship $2.00, miễn phí từ $25.00
create or replace function sr_shipping(subtotal int) returns int language sql immutable as $$
  select case when subtotal = 0 or subtotal >= 2500 then 0 else 200 end $$;

-- ---------- tài khoản ----------
create or replace function sr_register(p jsonb) returns jsonb language plpgsql as $$
declare u sr_users;
begin
  insert into sr_users(name, email, password_hash)
  values (p->>'name', lower(p->>'email'), p->>'password_hash')
  on conflict (email) do nothing returning * into u;
  if u.id is null then perform sr_fail('Email này đã được đăng ký.'); end if;
  return sr_user_json(u);
end $$;

create or replace function sr_ensure_admin(p jsonb) returns jsonb language plpgsql as $$
declare u sr_users;
begin
  insert into sr_users(name, email, password_hash, role)
  values ('Quản trị viên', lower(p->>'email'), p->>'password_hash', 'admin')
  on conflict (email) do update set password_hash = excluded.password_hash, role = 'admin',
    failed_attempts = 0, locked_until = null
  returning * into u;
  return sr_user_json(u);
end $$;

create or replace function sr_login_lookup(p jsonb) returns jsonb language sql as $$
  select coalesce((select sr_user_json(u) || jsonb_build_object('password_hash', u.password_hash,
      'locked', coalesce(u.locked_until > now(), false))
    from sr_users u where u.email = lower(p->>'email')), 'null'::jsonb) $$;

create or replace function sr_login_result(p jsonb) returns jsonb language plpgsql as $$
begin
  if (p->>'ok')::boolean then
    update sr_users set failed_attempts = 0, locked_until = null where id = (p->>'id')::bigint;
  else
    update sr_users set
      failed_attempts = case when failed_attempts >= 7 then 0 else failed_attempts + 1 end,
      locked_until = case when failed_attempts >= 7 then now() + interval '15 minutes' else locked_until end
    where id = (p->>'id')::bigint;
  end if;
  return 'true'::jsonb;
end $$;

create or replace function sr_me(p jsonb) returns jsonb language sql as $$
  select coalesce((select sr_user_json(u) from sr_users u where u.id = (p->>'actor_id')::bigint), 'null'::jsonb) $$;

-- ---------- sản phẩm ----------
create or replace function sr_category_list(p jsonb) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name) order by c.sort, c.id), '[]'::jsonb)
  from sr_categories c $$;

create or replace function sr_product_search(p jsonb, include_hidden boolean) returns jsonb language plpgsql as $$
declare pg int; per int; total int; items jsonb;
  q text := nullif(trim(coalesce(p->>'q', '')), '');
  cat text := nullif(p->>'category', '');
  lo int := nullif(p->>'min', '')::int;
  hi int := nullif(p->>'max', '')::int;
  srt text := coalesce(p->>'sort', 'featured');
  feat boolean := coalesce((p->>'featured')::boolean, false);
begin
  select s.page, s.per into pg, per from sr_page(p, 8) s;
  with m as (
    select x.* from sr_products x join sr_categories c on c.id = x.category_id
    where (include_hidden or x.active)
      and (q is null or position(lower(q) in lower(x.name || ' ' || x.description)) > 0)
      and (cat is null or c.slug = cat)
      and (lo is null or x.price >= lo)
      and (hi is null or x.price <= hi)
      and (not feat or x.featured)
  ), pick as (
    select m.*, row_number() over (order by
      case when srt = 'price_asc' then m.price end asc,
      case when srt = 'price_desc' then m.price end desc,
      case when srt = 'name' then m.name end asc,
      case when srt = 'featured' then m.featured end desc,
      case when srt = 'stock' then m.stock end asc,
      m.id desc) as rn
    from m
  )
  select (select count(*) from m),
         coalesce((select jsonb_agg(sr_product_json(x) order by k.rn)
            from (select * from pick order by rn limit per offset (pg - 1) * per) k
            join sr_products x on x.id = k.id), '[]'::jsonb)
  into total, items;
  return jsonb_build_object('items', items, 'total', total, 'page', pg, 'pages', greatest(ceil(total::numeric / per)::int, 1));
end $$;

create or replace function sr_product_list(p jsonb) returns jsonb language sql as $$ select sr_product_search(p, false) $$;

create or replace function sr_product_get(p jsonb) returns jsonb language plpgsql as $$
declare x sr_products;
begin
  select * into x from sr_products where slug = p->>'slug' and active;
  if x.id is null then perform sr_fail('Không tìm thấy bánh này.'); end if;
  return sr_product_json(x);
end $$;

-- ---------- giỏ hàng & đơn hàng ----------
create or replace function sr_cart_quote(p jsonb) returns jsonb language plpgsql as $$
declare r record; x sr_products; lines jsonb := '[]'; sub int := 0; ok boolean := true; issue text;
begin
  if jsonb_array_length(coalesce(p->'items', '[]')) > 50 then perform sr_fail('Giỏ hàng quá nhiều dòng.'); end if;
  for r in select (e->>'id')::bigint as id, sum((e->>'qty')::int)::int as qty
           from jsonb_array_elements(coalesce(p->'items', '[]')) e group by 1 order by 1 loop
    select * into x from sr_products where id = r.id;
    issue := null;
    if x.id is null or not x.active then issue := 'Sản phẩm không còn bán';
    elsif x.stock = 0 then issue := 'Đã hết hàng';
    elsif r.qty < 1 or r.qty > 50 then issue := 'Số lượng phải từ 1 đến 50';
    elsif r.qty > x.stock then issue := 'Chỉ còn ' || x.stock || ' chiếc';
    end if;
    if issue is null then sub := sub + x.price * r.qty; else ok := false; end if;
    lines := lines || jsonb_build_object('id', r.id, 'qty', r.qty, 'name', coalesce(x.name, 'Sản phẩm đã xoá'),
      'slug', x.slug, 'image', x.image, 'price', coalesce(x.price, 0), 'stock', coalesce(x.stock, 0),
      'line_total', case when issue is null then x.price * r.qty else 0 end, 'issue', issue);
  end loop;
  return jsonb_build_object('lines', lines, 'subtotal', sub, 'shipping_fee', sr_shipping(sub),
    'total', sub + sr_shipping(sub), 'ok', ok and jsonb_array_length(lines) > 0);
end $$;

create or replace function sr_order_json(o sr_orders) returns jsonb language sql stable as $$
  select jsonb_build_object('code', o.code, 'status', o.status, 'customer_name', o.customer_name, 'phone', o.phone,
    'address', o.address, 'note', o.note, 'payment_method', o.payment_method, 'subtotal', o.subtotal,
    'shipping_fee', o.shipping_fee, 'total', o.total, 'created_at', o.created_at,
    'email', (select email from sr_users where id = o.user_id),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'image', i.image, 'price', i.price,
        'qty', i.qty, 'line_total', i.line_total) order by i.id), '[]'::jsonb) from sr_order_items i where i.order_id = o.id),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('status', e.status, 'at', e.created_at) order by e.id), '[]'::jsonb)
        from sr_order_events e where e.order_id = o.id)) $$;

create or replace function sr_checkout(p jsonb) returns jsonb language plpgsql as $$
declare uid bigint := (p->>'actor_id')::bigint; o sr_orders; q jsonb; l jsonb; bad text;
begin
  if not exists (select 1 from sr_users where id = uid) then perform sr_fail('Vui lòng đăng nhập lại.'); end if;
  -- chống bấm đặt hàng 2 lần
  perform pg_advisory_xact_lock(hashtextextended(uid::text || ':' || (p->>'idem_key'), 0));
  select * into o from sr_orders where user_id = uid and idem_key = p->>'idem_key';
  if o.id is not null then return sr_order_json(o); end if;

  -- khoá tồn kho theo thứ tự id để 2 người không mua trùng chiếc cuối
  perform 1 from sr_products
    where id in (select (e->>'id')::bigint from jsonb_array_elements(coalesce(p->'items', '[]')) e)
    order by id for update;
  q := sr_cart_quote(p);
  if not (q->>'ok')::boolean then
    select string_agg((x->>'name') || ': ' || (x->>'issue'), '; ') into bad
      from jsonb_array_elements(q->'lines') x where x->>'issue' is not null;
    perform sr_fail(coalesce(bad, 'Giỏ hàng đang trống.'));
  end if;

  insert into sr_orders(code, user_id, customer_name, phone, address, note, payment_method, subtotal, shipping_fee, total, idem_key)
  values ('SR' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8)), uid, p->>'name', p->>'phone',
    p->>'address', coalesce(p->>'note', ''), p->>'payment_method', (q->>'subtotal')::int, (q->>'shipping_fee')::int,
    (q->>'total')::int, p->>'idem_key')
  returning * into o;
  for l in select * from jsonb_array_elements(q->'lines') loop
    insert into sr_order_items(order_id, product_id, name, image, price, qty, line_total)
    values (o.id, (l->>'id')::bigint, l->>'name', l->>'image', (l->>'price')::int, (l->>'qty')::int, (l->>'line_total')::int);
    update sr_products set stock = stock - (l->>'qty')::int where id = (l->>'id')::bigint;
  end loop;
  insert into sr_order_events(order_id, status, actor_id) values (o.id, 'pending', uid);
  return sr_order_json(o);
end $$;

create or replace function sr_order_search(p jsonb, only_user bigint) returns jsonb language plpgsql as $$
declare pg int; per int; total int; items jsonb;
  st text := nullif(p->>'status', '');
  q text := nullif(lower(trim(coalesce(p->>'q', ''))), '');
begin
  select s.page, s.per into pg, per from sr_page(p, 8) s;
  with m as (
    select o.id from sr_orders o
    where (only_user is null or o.user_id = only_user) and (st is null or o.status = st)
      and (q is null or position(q in lower(o.code || ' ' || o.customer_name || ' ' || o.phone)) > 0)
  )
  select (select count(*) from m),
    coalesce((select jsonb_agg(sr_order_json(o) order by o.id desc) from sr_orders o
      where o.id in (select id from m order by id desc limit per offset (pg - 1) * per)), '[]'::jsonb)
  into total, items;
  return jsonb_build_object('items', items, 'total', total, 'page', pg, 'pages', greatest(ceil(total::numeric / per)::int, 1));
end $$;

create or replace function sr_my_orders(p jsonb) returns jsonb language sql as $$
  select sr_order_search(p, coalesce((p->>'actor_id')::bigint, -1)) $$;

create or replace function sr_order_get(p jsonb) returns jsonb language plpgsql as $$
declare o sr_orders;
begin
  select * into o from sr_orders where code = p->>'code';
  if o.id is null or (o.user_id is distinct from (p->>'actor_id')::bigint
      and not exists (select 1 from sr_users where id = (p->>'actor_id')::bigint and role = 'admin')) then
    perform sr_fail('Không tìm thấy đơn hàng.');
  end if;
  return sr_order_json(o);
end $$;

create or replace function sr_apply_status(oid bigint, next text, actor bigint) returns void language plpgsql as $$
begin
  if next = 'cancelled' then
    perform 1 from sr_products where id in (select product_id from sr_order_items where order_id = oid) order by id for update;
    update sr_products x set stock = x.stock + i.qty
      from (select product_id, sum(qty)::int as qty from sr_order_items where order_id = oid group by product_id) i
      where x.id = i.product_id;
  end if;
  update sr_orders set status = next where id = oid;
  insert into sr_order_events(order_id, status, actor_id) values (oid, next, actor);
end $$;

create or replace function sr_order_cancel(p jsonb) returns jsonb language plpgsql as $$
declare o sr_orders;
begin
  select * into o from sr_orders where code = p->>'code' and user_id = (p->>'actor_id')::bigint for update;
  if o.id is null then perform sr_fail('Không tìm thấy đơn hàng.'); end if;
  if o.status <> 'pending' then perform sr_fail('Chỉ huỷ được đơn đang chờ xác nhận.'); end if;
  perform sr_apply_status(o.id, 'cancelled', o.user_id);
  select * into o from sr_orders where id = o.id;
  return sr_order_json(o);
end $$;

-- ---------- quản trị ----------
create or replace function sr_admin_stats(p jsonb) returns jsonb language plpgsql as $$
begin
  perform sr_require_admin(p);
  return jsonb_build_object(
    'revenue', (select coalesce(sum(total), 0) from sr_orders where status = 'delivered'),
    'open_value', (select coalesce(sum(total), 0) from sr_orders where status in ('pending','confirmed','shipping')),
    'orders', (select count(*) from sr_orders),
    'by_status', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from sr_orders group by status) s),
    'customers', (select count(*) from sr_users where role = 'user'),
    'low_stock', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'stock', stock) order by stock, id), '[]'::jsonb)
                    from sr_products where active and stock <= 5));
end $$;

create or replace function sr_admin_products(p jsonb) returns jsonb language plpgsql as $$
begin perform sr_require_admin(p); return sr_product_search(p, true); end $$;

create or replace function sr_admin_save_product(p jsonb) returns jsonb language plpgsql as $$
declare x sr_products; pid bigint := nullif(p->>'id', '')::bigint;
begin
  perform sr_require_admin(p);
  if exists (select 1 from sr_products where slug = p->>'slug' and id is distinct from pid) then
    perform sr_fail('Đường dẫn (slug) đã tồn tại.'); end if;
  if not exists (select 1 from sr_categories where id = (p->>'category_id')::int) then
    perform sr_fail('Danh mục không hợp lệ.'); end if;
  if pid is null then
    insert into sr_products(slug, name, description, category_id, price, stock, image, featured, active)
    values (p->>'slug', p->>'name', coalesce(p->>'description', ''), (p->>'category_id')::int, (p->>'price')::int,
      (p->>'stock')::int, p->>'image', (p->>'featured')::boolean, (p->>'active')::boolean)
    returning * into x;
  else
    select * into x from sr_products where id = pid for update;
    if x.id is null then perform sr_fail('Không tìm thấy sản phẩm.'); end if;
    if x.stock <> (p->>'expected_stock')::int then
      perform sr_fail('Tồn kho vừa thay đổi (còn ' || x.stock || '). Tải lại trang rồi sửa tiếp.'); end if;
    update sr_products set slug = p->>'slug', name = p->>'name', description = coalesce(p->>'description', ''),
      category_id = (p->>'category_id')::int, price = (p->>'price')::int, stock = (p->>'stock')::int,
      image = p->>'image', featured = (p->>'featured')::boolean, active = (p->>'active')::boolean
    where id = pid returning * into x;
  end if;
  return sr_product_json(x);
end $$;

create or replace function sr_admin_orders(p jsonb) returns jsonb language plpgsql as $$
begin perform sr_require_admin(p); return sr_order_search(p, null); end $$;

create or replace function sr_admin_set_status(p jsonb) returns jsonb language plpgsql as $$
declare o sr_orders; next text := p->>'status';
begin
  perform sr_require_admin(p);
  select * into o from sr_orders where code = p->>'code' for update;
  if o.id is null then perform sr_fail('Không tìm thấy đơn hàng.'); end if;
  if not ((o.status = 'pending' and next in ('confirmed','cancelled'))
       or (o.status = 'confirmed' and next in ('shipping','cancelled'))
       or (o.status = 'shipping' and next in ('delivered','cancelled'))) then
    perform sr_fail('Không thể chuyển trạng thái này (đơn có thể vừa được cập nhật).');
  end if;
  perform sr_apply_status(o.id, next, (p->>'actor_id')::bigint);
  select * into o from sr_orders where id = o.id;
  return sr_order_json(o);
end $$;

create or replace function sr_admin_users(p jsonb) returns jsonb language plpgsql as $$
declare pg int; per int; total int; items jsonb;
begin
  perform sr_require_admin(p);
  select s.page, s.per into pg, per from sr_page(p, 10) s;
  select count(*) into total from sr_users;
  select coalesce(jsonb_agg(sr_user_json(u) order by u.id), '[]'::jsonb) into items from sr_users u
    where u.id in (select id from sr_users order by id limit per offset (pg - 1) * per);
  return jsonb_build_object('items', items, 'total', total, 'page', pg, 'pages', greatest(ceil(total::numeric / per)::int, 1));
end $$;

create or replace function sr_admin_set_role(p jsonb) returns jsonb language plpgsql as $$
declare u sr_users;
begin
  perform sr_require_admin(p);
  if (p->>'user_id')::bigint = (p->>'actor_id')::bigint then perform sr_fail('Không thể tự đổi quyền của mình.'); end if;
  if p->>'role' not in ('user','admin') then perform sr_fail('Quyền không hợp lệ.'); end if;
  update sr_users set role = p->>'role' where id = (p->>'user_id')::bigint returning * into u;
  if u.id is null then perform sr_fail('Không tìm thấy người dùng.'); end if;
  return sr_user_json(u);
end $$;

-- ---------- bảo mật: khoá toàn bộ với khách, chỉ service_role ----------
alter table sr_users enable row level security;
alter table sr_categories enable row level security;
alter table sr_products enable row level security;
alter table sr_orders enable row level security;
alter table sr_order_items enable row level security;
alter table sr_order_events enable row level security;

do $$
declare f record;
begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then return; end if;
  for f in select oid::regprocedure as sig from pg_proc where proname like 'sr\_%' and pronamespace = 'public'::regnamespace loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
  revoke all on sr_users, sr_categories, sr_products, sr_orders, sr_order_items, sr_order_events from anon, authenticated;
  grant all on sr_users, sr_categories, sr_products, sr_orders, sr_order_items, sr_order_events to service_role;
end $$;

notify pgrst, 'reload schema';

-- ---------- dữ liệu mẫu ----------
insert into sr_categories(slug, name, sort) values
  ('classic', 'Cổ điển', 1), ('chocolate', 'Chocolate', 2), ('stuffed', 'Nhân chảy', 3), ('special', 'Đặc biệt', 4)
on conflict (slug) do nothing;

insert into sr_products(slug, name, description, category_id, price, stock, image, featured)
select v.slug, v.name, v.d, c.id, v.price, v.stock, '/img/' || v.slug || '.svg', v.feat
from (values
  ('classic','Choco Chip Cổ Điển','Bơ nâu, đường muscovado và chip chocolate đậm','classic',350,40,true),
  ('sea-salt','Bơ Nâu Muối Biển','Rìa giòn, ruột dẻo, rắc một nhúm muối biển','classic',375,25,false),
  ('oatmeal','Yến Mạch Nho Khô','Yến mạch nướng thơm quế và nho khô mọng','classic',350,18,false),
  ('double-choco','Double Chocolate','Cốt cacao đậm với hai loại chip chocolate','chocolate',425,30,true),
  ('white-choco','Đêm Tuyết','Cốt chocolate đen điểm chip chocolate trắng','chocolate',425,22,false),
  ('choco-hazelnut','Chocolate Hạt Phỉ','Hạt phỉ rang giòn trên nền chocolate sữa','chocolate',475,4,false),
  ('biscoff','Biscoff Bơ Đậu Phộng','Nhân Biscoff, sốt bơ đậu phộng phủ trên mặt','stuffed',550,20,true),
  ('red-velvet','Red Velvet Cream Cheese','Vỏ red velvet mềm, nhân phô mai kem','stuffed',525,15,true),
  ('matcha','Matcha Nhân Trắng','Matcha thơm, nhân chocolate trắng tan chảy','stuffed',525,0,false),
  ('strawberry','Dâu Kem Phô Mai','Kem phô mai cuộn xoáy và dâu sấy','special',550,12,true),
  ('confetti','Tiệc Sinh Nhật','Cốm đường bảy màu và vani ngọt ngào','special',400,35,false),
  ('rage-box','Rage Mega Cookie','Chiếc cookie khổng lồ đủ topping cho cả nhóm','special',1295,8,false)
) as v(slug, name, d, cat, price, stock, feat)
join sr_categories c on c.slug = v.cat
on conflict (slug) do nothing;
