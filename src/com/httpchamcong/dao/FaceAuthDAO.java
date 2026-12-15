package com.httpchamcong.dao;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Timestamp;
import java.sql.Types;

/**
 * Lưu toàn bộ trạng thái FaceID vào MySQL.
 *
 * Trước đây challenge / faceToken / desktop session chỉ nằm trong
 * ConcurrentHashMap (mất khi restart server). Lớp này giữ nguyên API của
 * FaceAuthStore nhưng đưa dữ liệu xuống 3 bảng:
 *
 *   face_challenges        — challenge một lần
 *   face_tokens            — faceToken một lần + descriptor/score/liveness/ảnh
 *   face_sessions          — phiên quét camera của Desktop Client
 *
 * Bảng face_verification_logs do FaceAuditDAO quản lý.
 *
 * Các bảng được tạo tự động bằng CREATE TABLE IF NOT EXISTS nên không sửa
 * cấu trúc các bảng cũ (users, chamcong, face_profiles, ...).
 */
public class FaceAuthDAO {

    private static volatile boolean schemaReady = false;

    public static class ChallengeRow {
        public final String id;
        public final String username;
        public final String action;
        public final long createdAt;

        ChallengeRow(String id, String username, String action, long createdAt) {
            this.id = id;
            this.username = username;
            this.action = action;
            this.createdAt = createdAt;
        }
    }

    public static class TokenRow {
        public final String username;
        public final String action;
        public final double score;
        public final double liveness;
        public final String image;
        public final long createdAt;

        TokenRow(String username, String action, double score, double liveness,
                 String image, long createdAt) {
            this.username = username;
            this.action = action;
            this.score = score;
            this.liveness = liveness;
            this.image = image == null ? "" : image;
            this.createdAt = createdAt;
        }
    }

    public static class SessionRow {
        public final String id;
        public final String username;
        public final String action;
        public final String challengeId;
        public final String status;
        public final String message;
        public final double score;
        public final double distance;
        public final String faceToken;
        public final long createdAt;

        SessionRow(String id, String username, String action, String challengeId,
                   String status, String message, double score, double distance,
                   String faceToken, long createdAt) {
            this.id = id;
            this.username = username;
            this.action = action;
            this.challengeId = challengeId;
            this.status = status == null ? "WAITING" : status;
            this.message = message == null ? "" : message;
            this.score = score;
            this.distance = distance;
            this.faceToken = faceToken;
            this.createdAt = createdAt;
        }
    }

    private static final String DDL_CHALLENGES =
        "CREATE TABLE IF NOT EXISTS face_challenges (" +
        " id VARCHAR(36) NOT NULL," +
        " username VARCHAR(50) NOT NULL," +
        " action VARCHAR(16) NOT NULL," +
        " status VARCHAR(16) NOT NULL DEFAULT 'WAITING'," +
        " created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP," +
        " expires_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP," +
        " consumed_at TIMESTAMP NULL," +
        " client_ip VARCHAR(64) NULL," +
        " user_agent VARCHAR(255) NULL," +
        " PRIMARY KEY (id)," +
        " INDEX idx_face_challenge_user (username, action)," +
        " INDEX idx_face_challenge_expiry (expires_at)" +
        ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";

    private static final String DDL_TOKENS =
        "CREATE TABLE IF NOT EXISTS face_tokens (" +
        " token VARCHAR(36) NOT NULL," +
        " username VARCHAR(50) NOT NULL," +
        " action VARCHAR(16) NOT NULL," +
        " score DOUBLE NULL," +
        " liveness DOUBLE NULL," +
        " image MEDIUMTEXT NULL," +
        " status VARCHAR(16) NOT NULL DEFAULT 'ISSUED'," +
        " created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP," +
        " expires_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP," +
        " consumed_at TIMESTAMP NULL," +
        " client_ip VARCHAR(64) NULL," +
        " user_agent VARCHAR(255) NULL," +
        " PRIMARY KEY (token)," +
        " INDEX idx_face_token_user (username, action)," +
        " INDEX idx_face_token_expiry (expires_at)" +
        ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";

    private static final String DDL_SESSIONS =
        "CREATE TABLE IF NOT EXISTS face_sessions (" +
        " id VARCHAR(36) NOT NULL," +
        " username VARCHAR(50) NOT NULL," +
        " action VARCHAR(16) NOT NULL," +
        " challenge_id VARCHAR(36) NULL," +
        " status VARCHAR(16) NOT NULL DEFAULT 'WAITING'," +
        " message VARCHAR(512) NULL," +
        " score DOUBLE NULL," +
        " distance DOUBLE NULL," +
        " face_token VARCHAR(36) NULL," +
        " created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP," +
        " expires_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP," +
        " completed_at TIMESTAMP NULL," +
        " client_ip VARCHAR(64) NULL," +
        " user_agent VARCHAR(255) NULL," +
        " PRIMARY KEY (id)," +
        " INDEX idx_face_session_user (username, action)," +
        " INDEX idx_face_session_expiry (expires_at)" +
        ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";

    public static void ensureSchema() {
        if (schemaReady) return;
        synchronized (FaceAuthDAO.class) {
            if (schemaReady) return;
            try (Connection conn = DBConnection.getConnection();
                 Statement st = conn.createStatement()) {
                st.executeUpdate(DDL_CHALLENGES);
                st.executeUpdate(DDL_TOKENS);
                st.executeUpdate(DDL_SESSIONS);
                schemaReady = true;
            } catch (SQLException e) {
                System.err.println("[FACE-DB] Khong the tao bang FaceID: " + e.getMessage());
            }
        }
    }

    // ============================================================
    // CHALLENGE
    // ============================================================
    public static boolean createChallenge(String id, String username, String action,
                                          int ttlSeconds, String clientIp, String userAgent) {
        ensureSchema();
        String sql = "INSERT INTO face_challenges " +
            "(id, username, action, status, expires_at, client_ip, user_agent) " +
            "VALUES (?, ?, ?, 'WAITING', DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ? SECOND), ?, ?)";
        try (Connection conn = DBConnection.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, id);
            ps.setString(2, username);
            ps.setString(3, action);
            ps.setInt(4, ttlSeconds);
            setNullableString(ps, 5, clientIp, 64);
            setNullableString(ps, 6, userAgent, 255);
            return ps.executeUpdate() > 0;
        } catch (SQLException e) {
            System.err.println("[FACE-DB] createChallenge: " + e.getMessage());
            return false;
        }
    }

    public static ChallengeRow consumeChallenge(String id, String username, String action) {
        ensureSchema();
        String update = "UPDATE face_challenges " +
            "SET status = 'CONSUMED', consumed_at = CURRENT_TIMESTAMP " +
            "WHERE id = ? AND username = ? AND action = ? " +
            "AND status = 'WAITING' AND expires_at > CURRENT_TIMESTAMP";
        String select = "SELECT id, username, action, created_at " +
            "FROM face_challenges WHERE id = ?";
        try (Connection conn = DBConnection.getConnection()) {
            conn.setAutoCommit(false);
            try {
                try (PreparedStatement ps = conn.prepareStatement(update)) {
                    ps.setString(1, id);
                    ps.setString(2, username);
                    ps.setString(3, action);
                    if (ps.executeUpdate() == 0) {
                        conn.rollback();
                        return null;
                    }
                }
                ChallengeRow row = null;
                try (PreparedStatement ps = conn.prepareStatement(select)) {
                    ps.setString(1, id);
                    try (ResultSet rs = ps.executeQuery()) {
                        if (rs.next()) {
                            row = new ChallengeRow(
                                rs.getString("id"),
                                rs.getString("username"),
                                rs.getString("action"),
                                millis(rs.getTimestamp("created_at")));
                        }
                    }
                }
                if (row == null) {
                    conn.rollback();
                    return null;
                }
                conn.commit();
                return row;
            } catch (SQLException e) {
                conn.rollback();
                throw e;
            }
        } catch (SQLException e) {
            System.err.println("[FACE-DB] consumeChallenge: " + e.getMessage());
            return null;
        }
    }

    // ============================================================
    // FACE TOKEN
    // ============================================================
    public static boolean createToken(String token, String username, String action,
                                      double score, double liveness, String image,
                                      int ttlSeconds, String clientIp, String userAgent) {
        ensureSchema();
        String sql = "INSERT INTO face_tokens " +
            "(token, username, action, score, liveness, image, status, expires_at, " +
            "client_ip, user_agent) " +
            "VALUES (?, ?, ?, ?, ?, ?, 'ISSUED', " +
            "DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ? SECOND), ?, ?)";
        try (Connection conn = DBConnection.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, token);
            ps.setString(2, username);
            ps.setString(3, action);
            ps.setDouble(4, score);
            ps.setDouble(5, liveness);
            setNullableString(ps, 6, image, Integer.MAX_VALUE);
            ps.setInt(7, ttlSeconds);
            setNullableString(ps, 8, clientIp, 64);
            setNullableString(ps, 9, userAgent, 255);
            return ps.executeUpdate() > 0;
        } catch (SQLException e) {
            System.err.println("[FACE-DB] createToken: " + e.getMessage());
            return false;
        }
    }

    public static TokenRow consumeToken(String token, String username, String action) {
        ensureSchema();
        String update = "UPDATE face_tokens " +
            "SET status = 'CONSUMED', consumed_at = CURRENT_TIMESTAMP " +
            "WHERE token = ? AND username = ? AND action = ? " +
            "AND status = 'ISSUED' AND expires_at > CURRENT_TIMESTAMP";
        String select = "SELECT username, action, score, liveness, image, created_at " +
            "FROM face_tokens WHERE token = ?";
        try (Connection conn = DBConnection.getConnection()) {
            conn.setAutoCommit(false);
            try {
                try (PreparedStatement ps = conn.prepareStatement(update)) {
                    ps.setString(1, token);
                    ps.setString(2, username);
                    ps.setString(3, action);
                    if (ps.executeUpdate() == 0) {
                        conn.rollback();
                        return null;
                    }
                }
                TokenRow row = null;
                try (PreparedStatement ps = conn.prepareStatement(select)) {
                    ps.setString(1, token);
                    try (ResultSet rs = ps.executeQuery()) {
                        if (rs.next()) {
                            row = new TokenRow(
                                rs.getString("username"),
                                rs.getString("action"),
                                nullSafe(rs.getDouble("score")),
                                nullSafe(rs.getDouble("liveness")),
                                rs.getString("image"),
                                millis(rs.getTimestamp("created_at")));
                        }
                    }
                }
                if (row == null) {
                    conn.rollback();
                    return null;
                }
                conn.commit();
                return row;
            } catch (SQLException e) {
                conn.rollback();
                throw e;
            }
        } catch (SQLException e) {
            System.err.println("[FACE-DB] consumeToken: " + e.getMessage());
            return null;
        }
    }

    // ============================================================
    // DESKTOP SESSION
    // ============================================================
    public static boolean createSession(String id, String username, String action,
                                        String challengeId, int ttlSeconds,
                                        String clientIp, String userAgent) {
        ensureSchema();
        String sql = "INSERT INTO face_sessions " +
            "(id, username, action, challenge_id, status, expires_at, client_ip, user_agent) " +
            "VALUES (?, ?, ?, ?, 'WAITING', " +
            "DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ? SECOND), ?, ?)";
        try (Connection conn = DBConnection.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, id);
            ps.setString(2, username);
            ps.setString(3, action);
            ps.setString(4, challengeId);
            ps.setInt(5, ttlSeconds);
            setNullableString(ps, 6, clientIp, 64);
            setNullableString(ps, 7, userAgent, 255);
            return ps.executeUpdate() > 0;
        } catch (SQLException e) {
            System.err.println("[FACE-DB] createSession: " + e.getMessage());
            return false;
        }
    }

    public static SessionRow getSession(String id) {
        ensureSchema();
        String sql = "SELECT id, username, action, challenge_id, status, message, " +
            "score, distance, face_token, created_at FROM face_sessions " +
            "WHERE id = ? AND expires_at > CURRENT_TIMESTAMP";
        try (Connection conn = DBConnection.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, id);
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) return null;
                return new SessionRow(
                    rs.getString("id"),
                    rs.getString("username"),
                    rs.getString("action"),
                    rs.getString("challenge_id"),
                    rs.getString("status"),
                    rs.getString("message"),
                    nullSafe(rs.getDouble("score")),
                    nullSafe(rs.getDouble("distance")),
                    rs.getString("face_token"),
                    millis(rs.getTimestamp("created_at")));
            }
        } catch (SQLException e) {
            System.err.println("[FACE-DB] getSession: " + e.getMessage());
            return null;
        }
    }

    public static boolean completeSession(String id, String faceToken, double score,
                                          double distance, String message) {
        ensureSchema();
        String sql = "UPDATE face_sessions SET status = 'DONE', message = ?, " +
            "score = ?, distance = ?, face_token = ?, completed_at = CURRENT_TIMESTAMP " +
            "WHERE id = ?";
        try (Connection conn = DBConnection.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            setNullableString(ps, 1, message, 512);
            ps.setDouble(2, score);
            ps.setDouble(3, distance);
            setNullableString(ps, 4, faceToken, 36);
            ps.setString(5, id);
            return ps.executeUpdate() > 0;
        } catch (SQLException e) {
            System.err.println("[FACE-DB] completeSession: " + e.getMessage());
            return false;
        }
    }

    public static boolean errorSession(String id, String message) {
        ensureSchema();
        String sql = "UPDATE face_sessions SET status = 'ERROR', message = ?, " +
            "completed_at = CURRENT_TIMESTAMP WHERE id = ?";
        try (Connection conn = DBConnection.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            setNullableString(ps, 1, message, 512);
            ps.setString(2, id);
            return ps.executeUpdate() > 0;
        } catch (SQLException e) {
            System.err.println("[FACE-DB] errorSession: " + e.getMessage());
            return false;
        }
    }

    // ============================================================
    // Helpers
    // ============================================================
    private static void setNullableString(PreparedStatement ps, int index,
                                          String value, int maxLength) throws SQLException {
        if (value == null) {
            ps.setNull(index, Types.VARCHAR);
            return;
        }
        String v = value;
        if (maxLength > 0 && v.length() > maxLength) {
            v = v.substring(0, maxLength);
        }
        ps.setString(index, v);
    }

    private static long millis(Timestamp ts) {
        return ts == null ? System.currentTimeMillis() : ts.getTime();
    }

    private static double nullSafe(double value) {
        // Double.NaN chỉ xuất hiện nếu dữ liệu bất thường; đưa về 0 để JSON hợp lệ.
        return Double.isNaN(value) || Double.isInfinite(value) ? 0.0 : value;
    }
}
