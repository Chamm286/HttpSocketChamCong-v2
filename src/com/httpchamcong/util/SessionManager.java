package com.httpchamcong.util;

import com.httpchamcong.model.User;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Quản lý token đăng nhập trong bộ nhớ server.
 *
 * Token có TTL 12 giờ (theo yêu cầu bảo mật). Token hết hạn sẽ bị xóa và
 * getUser() trả null — client phải đăng nhập lại.
 */
public class SessionManager {

    public static final long TTL_MS = 12L * 60 * 60 * 1000; // 12 giờ

    private static final class Session {
        final User user;
        final long expiresAt;

        Session(User user, long expiresAt) {
            this.user = user;
            this.expiresAt = expiresAt;
        }
    }

    private static final Map<String, Session> sessions = new ConcurrentHashMap<>();

    public static void createSession(String token, User user) {
        if (token == null || token.isEmpty() || user == null) return;
        sessions.put(token, new Session(user, System.currentTimeMillis() + TTL_MS));
    }

    public static User getUser(String token) {
        if (token == null || token.isEmpty()) return null;
        Session s = sessions.get(token);
        if (s == null) return null;
        if (System.currentTimeMillis() >= s.expiresAt) {
            sessions.remove(token, s);
            return null;
        }
        return s.user;
    }

    public static void remove(String token) {
        if (token != null) sessions.remove(token);
    }

    /** Dọn token hết hạn (có thể gọi định kỳ từ server). */
    public static void cleanupExpired() {
        long now = System.currentTimeMillis();
        sessions.entrySet().removeIf(e -> now >= e.getValue().expiresAt);
    }

    public static int activeSessions() {
        cleanupExpired();
        return sessions.size();
    }
}
