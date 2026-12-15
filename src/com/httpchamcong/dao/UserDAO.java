package com.httpchamcong.dao;

import com.httpchamcong.model.User;
import com.httpchamcong.util.PasswordUtil;

import java.sql.*;
import java.util.ArrayList;
import java.util.List;

public class UserDAO {

    /** Tìm user theo username + password (đăng nhập). */
    public static User findUser(String username, String password) {
        User u = findByUsername(username);
        if (u == null) {
            System.out.println("[AUTH] User khong ton tai: " + username);
            return null;
        }
        if (!PasswordUtil.verify(password, u.getPassword())) {
            System.out.println("[AUTH] Sai mat khau cho user: " + username);
            return null;
        }

        // Nâng cấp dữ liệu cũ (plaintext / tham số hash cũ) sang PBKDF2 mới.
        if (PasswordUtil.needsRehash(u.getPassword())) {
            String upgraded = PasswordUtil.hash(password);
            if (updatePassword(username, upgraded)) {
                System.out.println("[AUTH] Da nang cap mat khau sang PBKDF2 cho: " + username);
            }
        }
        return u;
    }

    private static String safeString(ResultSet rs, String column) {
        try {
            String v = rs.getString(column);
            return v == null ? "" : v;
        } catch (SQLException e) {
            return "";
        }
    }

    private static User mapUser(ResultSet rs) throws SQLException {
        return new User(
            rs.getString("username"),
            rs.getString("password"),
            rs.getString("full_name"),
            rs.getString("role"),
            safeString(rs, "department"),
            safeString(rs, "phone"),
            safeString(rs, "avatar_url"),
            safeString(rs, "email")
        );
    }

    /** Tìm user theo username. */
    public static User findByUsername(String username) {
        if (username == null || username.isBlank()) return null;
        String sql = "SELECT * FROM users WHERE username = ?";
        try (Connection conn = DBConnection.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, username);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) return mapUser(rs);
            }
        } catch (SQLException e) { e.printStackTrace(); }
        return null;
    }

    /** Tìm user theo email (dùng cho kiểm tra trùng khi đăng ký). */
    public static User findByEmail(String email) {
        if (email == null || email.isBlank()) return null;
        String sql = "SELECT * FROM users WHERE LOWER(email) = LOWER(?)";
        try (Connection conn = DBConnection.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, email);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) return mapUser(rs);
            }
        } catch (SQLException e) { e.printStackTrace(); }
        return null;
    }

    /** Lấy tất cả users. */
    public static List<User> loadAll() {
        List<User> list = new ArrayList<>();
        String sql = "SELECT * FROM users ORDER BY username";
        try (Connection conn = DBConnection.getConnection();
             Statement st = conn.createStatement();
             ResultSet rs = st.executeQuery(sql)) {
            while (rs.next()) list.add(mapUser(rs));
        } catch (SQLException e) { e.printStackTrace(); }
        return list;
    }

    /** Thêm user mới (mật khẩu được băm tự động nếu chưa băm). */
    public static boolean insert(User u) {
        return insertReturningId(u) > 0;
    }

    /**
     * Thêm user và trả về khóa tự tăng (users.id).
     * Trả về -1 nếu thất bại (bao gồm trùng username/email).
     */
    public static long insertReturningId(User u) {
        String sql = "INSERT INTO users " +
                     "(username, password, full_name, role, department, phone, avatar_url, email) " +
                     "VALUES (?, ?, ?, ?, ?, ?, ?, ?)";
        String storedPassword = PasswordUtil.isHashed(u.getPassword())
            ? u.getPassword()
            : PasswordUtil.hash(u.getPassword());

        try (Connection conn = DBConnection.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            ps.setString(1, u.getUsername());
            ps.setString(2, storedPassword);
            ps.setString(3, u.getFullName());
            ps.setString(4, u.getRole());
            ps.setString(5, emptyToNull(u.getDepartment()));
            ps.setString(6, emptyToNull(u.getPhone()));
            ps.setString(7, emptyToNull(u.getAvatarUrl()));
            ps.setString(8, emptyToNull(u.getEmail()));

            if (ps.executeUpdate() <= 0) return -1;
            try (ResultSet keys = ps.getGeneratedKeys()) {
                if (keys.next()) return keys.getLong(1);
            }
            return 1;
        } catch (SQLIntegrityConstraintViolationException duplicate) {
            return -1;
        } catch (SQLException e) {
            e.printStackTrace();
            return -1;
        }
    }

    /** Cập nhật mật khẩu (tự băm nếu chưa băm). */
    public static boolean updatePassword(String username, String newPassword) {
        String stored = PasswordUtil.isHashed(newPassword)
            ? newPassword
            : PasswordUtil.hash(newPassword);
        String sql = "UPDATE users SET password = ? WHERE username = ?";
        try (Connection conn = DBConnection.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, stored);
            ps.setString(2, username);
            return ps.executeUpdate() > 0;
        } catch (SQLException e) { e.printStackTrace(); return false; }
    }

    /** Cập nhật đầy đủ thông tin user (không đổi mật khẩu/email). */
    public static boolean update(User u) {
        String sql = "UPDATE users SET full_name = ?, role = ?, " +
                     "department = ?, phone = ?, avatar_url = ? WHERE username = ?";
        try (Connection conn = DBConnection.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, u.getFullName());
            ps.setString(2, u.getRole());
            ps.setString(3, emptyToNull(u.getDepartment()));
            ps.setString(4, emptyToNull(u.getPhone()));
            ps.setString(5, emptyToNull(u.getAvatarUrl()));
            ps.setString(6, u.getUsername());
            return ps.executeUpdate() > 0;
        } catch (SQLException e) { e.printStackTrace(); return false; }
    }

    /** Xóa user. */
    public static boolean delete(String username) {
        String sql = "DELETE FROM users WHERE username = ?";
        try (Connection conn = DBConnection.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, username);
            return ps.executeUpdate() > 0;
        } catch (SQLException e) { e.printStackTrace(); return false; }
    }

    private static String emptyToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
