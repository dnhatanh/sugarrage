# Sugar Rage 🍪

Web bán cookie: giao diện HTML/CSS/JS thuần, API là một Vercel Function, dữ liệu trên Supabase (Postgres). Không cần cài thư viện nào.

## Chức năng
- Danh sách sản phẩm: tìm kiếm, lọc theo danh mục và khoảng giá, sắp xếp, phân trang
- Giỏ hàng, checkout (COD / chuyển khoản), server tự tính tổng tiền và phí ship bằng USD ($2.00, miễn phí từ $25.00)
- Tồn kho: trừ khi đặt, hoàn lại khi huỷ, không bán vượt số lượng
- Trạng thái đơn: Chờ xác nhận → Đã xác nhận → Đang giao → Đã giao (hoặc Đã huỷ)
- Lịch sử đơn hàng; khách huỷ được đơn đang chờ
- Phân quyền `user` / `admin`: thống kê, quản lý đơn, sản phẩm, tồn kho, người dùng

## Đưa lên Vercel
1. Trong Vercel: **project → Storage → Create Database → Supabase**, kết nối vào project (tự thêm `SUPABASE_URL` và key).
2. Mở Supabase → **SQL Editor**, dán toàn bộ `supabase/schema.sql` và bấm **Run** (tạo bảng và 12 bánh mẫu).
3. Vercel → **Settings → Environment Variables**: thêm `ADMIN_EMAIL` và `ADMIN_PASSWORD` (mật khẩu mạnh).
4. **Redeploy**, rồi đăng nhập bằng cặp email/mật khẩu trên để có quyền admin.

Đổi `ADMIN_PASSWORD` không tự xoá mật khẩu cũ đã lưu; đăng nhập một lần bằng mật khẩu mới để cập nhật.

## Chạy và test trên máy
Cần Node 22 và PostgreSQL.

    npm test                                   # test API trên Postgres tạm (Linux)
    DATABASE_URL=postgres://... npm run dev    # nạp supabase/schema.sql trước

## Cấu trúc
    public/     giao diện          api/index.js   Vercel Function
    lib/        API, đăng nhập     supabase/      bảng và nghiệp vụ SQL
    scripts/    server local, vẽ ảnh cookie       test/   test API
