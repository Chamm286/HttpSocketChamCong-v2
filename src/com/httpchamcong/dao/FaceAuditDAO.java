package com.httpchamcong.dao;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.sql.Types;

/**
 * Ghi nhật ký FaceID + metadata giao thức HTTP/1.1 vào MySQL.
 *
 * Mỗi lần cấp challenge, xác thực khuôn mặt, cấp/thu hồi faceToken hoặc
 * chấm công đều để lại một dòng trong face_verification_logs. Nhờ đó toàn bộ
 * dữ liệu FaceID nằm trong database, kể cả request HTTP thô (đã che token,
 * descriptor và ảnh) để đối chiếu với báo cáo Lập trình mạng.
 */
public class FaceAuditDAO {

    public static class Event {
        public String username;
        public String action;
        public String event;
        public String result;          // SUCCESS | FAIL | INFO
        public String message;
        public Double score;
        public Double distance;
        public Double liveness;
        public Double detection;
        public String challengeId;
        public String sessionId;
        public String faceToken;
        public String httpMethod;
        public String httpPath;
        public String httpVersion;
        public Integer statusCode;
        public String remoteAddr;
        public String userAgent;
        public Boolean keepAlive;
        public String requestTrace;
    }

    private static final String DDL =
        "CREATE TABLE IF NOT EXISTS face_verification_logs (" +
        " id BIGINT NOT NULL AUTO_INCREMENT," +
        " username VARCHAR(50) NULL," +
        " action VARCHAR(16) NULL," +
        " event VARCHAR(48) NOT NULL," +
        " result VARCHAR(16) NOT NULL DEFAULT 'INFO'," +
        " message VARCHAR(512) NULL," +
        " score DOUBLE NULL," +
        " distance DOUBLE NULL," +
        " liveness DOUBLE NULL," +
        " detection DOUBLE NULL," +
        " challenge_id VARCHAR(36) NULL," +
        " session_id VARCHAR(36) NULL," +
        " face_token VARCHAR(36) NULL," +
        " http_method VARCHAR(10) NULL," +
        " http_path VARCHAR(255) NULL," +
        " http_version VARCHAR(10) NULL," +
        " status_code INT NULL," +
        " remote_addr VARCHAR(64) NULL," +
        " user_agent VARCHAR(255) NULL," +
        " keep_alive TINYINT(1) NULL," +
        " request_trace MEDIUMTEXT NULL," +
        " created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP," +
        " PRIMARY KEY (id)," +
        " INDEX idx_face_log_user (username, created_at)," +
        " INDEX idx_face_log_event (event, created_at)" +
        ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";

    private static volatile boolean schemaReady = false;

    public static void ensureSchema() {
        if (schemaReady) return;
        synchronized (FaceAuditDAO.class) {
            if (schemaReady) return;
            try (Connection conn = DBConnection.getConnection();
                 PreparedStatement ps = conn.prepareStatement(DDL)) {
                ps.executeUpdate();
                schemaReady = true;
            } catch (SQLException e) {
                System.err.println("[FACE-DB] Khong the tao face_verification_logs: " + e.getMessage());
            }
        }
    }

    public static boolean log(Event e) {
        if (e == null) return false;
        ensureSchema();
        String sql = "INSERT INTO face_verification_logs " +
            "(username, action, event, result, message, score, distance, liveness, detection, " +
            "challenge_id, session_id, face_token, http_method, http_path, http_version, " +
            "status_code, remote_addr, user_agent, keep_alive, request_trace) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        try (Connection conn = DBConnection.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            setString(ps, 1, e.username, 50);
            setString(ps, 2, e.action, 16);
            setString(ps, 3, e.event == null ? "UNKNOWN" : e.event, 48);
            setString(ps, 4, e.result == null ? "INFO" : e.result, 16);
            setString(ps, 5, e.message, 512);
            setDouble(ps, 6, e.score);
            setDouble(ps, 7, e.distance);
            setDouble(ps, 8, e.liveness);
            setDouble(ps, 9, e.detection);
            setString(ps, 10, e.challengeId, 36);
            setString(ps, 11, e.sessionId, 36);
            setString(ps, 12, e.faceToken, 36);
            setString(ps, 13, e.httpMethod, 10);
            setString(ps, 14, e.httpPath, 255);
            setString(ps, 15, e.httpVersion, 10);
            if (e.statusCode == null) ps.setNull(16, Types.INTEGER);
            else ps.setInt(16, e.statusCode);
            setString(ps, 17, e.remoteAddr, 64);
            setString(ps, 18, e.userAgent, 255);
            if (e.keepAlive == null) ps.setNull(19, Types.TINYINT);
            else ps.setBoolean(19, e.keepAlive);
            setString(ps, 20, e.requestTrace, 8192);
            return ps.executeUpdate() > 0;
        } catch (SQLException ex) {
            System.err.println("[FACE-DB] log " + e.event + ": " + ex.getMessage());
            return false;
        }
    }

    private static void setString(PreparedStatement ps, int index, String value,
                                  int maxLength) throws SQLException {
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

    private static void setDouble(PreparedStatement ps, int index, Double value)
            throws SQLException {
        if (value == null) ps.setNull(index, Types.DOUBLE);
        else ps.setDouble(index, value);
    }
}
