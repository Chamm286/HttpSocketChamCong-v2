-- ============================================================
-- Migration: bổ sung cột/id phục vụ ĐĂNG KÝ tài khoản
-- Dùng khi database chamcong_db đã được import từ phiên bản cũ
-- (chưa có users.id, users.email, role EMPLOYEE).
--
-- Cách chạy:
--   mysql -h 127.0.0.1 -P 3307 -u root chamcong_db < database/migration_register.sql
--
-- Lưu ý: chỉ chạy 1 lần. Nếu cột đã tồn tại, bỏ qua lỗi "Duplicate column".
-- Mật khẩu cũ dạng plaintext sẽ được tự động nâng cấp lên PBKDF2
-- ngay lần đăng nhập đầu tiên (xem UserDAO.findUser).
-- ============================================================

USE chamcong_db;

ALTER TABLE users
    ADD COLUMN id BIGINT NOT NULL AUTO_INCREMENT UNIQUE FIRST,
    ADD COLUMN email VARCHAR(120) NULL AFTER full_name,
    MODIFY COLUMN role ENUM('ADMIN', 'USER', 'EMPLOYEE') NOT NULL DEFAULT 'EMPLOYEE';

ALTER TABLE users
    ADD UNIQUE KEY uq_users_email (email);

-- Kiểm tra kết quả
SHOW COLUMNS FROM users;
