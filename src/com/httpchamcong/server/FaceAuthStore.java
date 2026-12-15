package com.httpchamcong.server;

import com.httpchamcong.dao.FaceAuthDAO;

import java.util.UUID;

/**
 * Kho challenge / token một lần cho FaceID.
 *
 * Luồng:
 *  1. Client xin challenge ngắn hạn.
 *  2. Client quét camera, gửi descriptor + liveness + challenge.
 *  3. Server xác thực và cấp faceToken dùng một lần.
 *  4. /api/checkin hoặc /api/checkout tiêu thụ faceToken, không tin cờ faceVerified từ client.
 *
 * Toàn bộ challenge / token / desktop session được lưu trong MySQL qua
 * FaceAuthDAO. API public giữ nguyên để không phải sửa các controller cũ.
 */
public class FaceAuthStore {

    public static final long TTL_MS = 120_000;
    public static final int TTL_SECONDS = (int) (TTL_MS / 1000);
    public static final double LIVENESS_MIN = 0.60;
    public static final double DETECTION_MIN = 0.50;

    // Không có static initializer truy vấn DB: bảng FaceID được FaceAuthDAO.ensureSchema()
    // bảo đảm lazily khi có request FaceID đầu tiên — tức là chỉ sau khi server đã BẬT.

    public static class Challenge {
        public final String id;
        public final String username;
        public final String action;
        public final long createdAt;

        public Challenge(String id, String username, String action) {
            this(id, username, action, System.currentTimeMillis());
        }

        public Challenge(String id, String username, String action, long createdAt) {
            this.id = id;
            this.username = username;
            this.action = action;
            this.createdAt = createdAt;
        }
    }

    public static class Proof {
        public final String username;
        public final String action;
        public final double score;
        public final double liveness;
        public final String image;
        public final long createdAt;

        public Proof(String username, String action, double score, double liveness, String image) {
            this(username, action, score, liveness, image, System.currentTimeMillis());
        }

        public Proof(String username, String action, double score, double liveness,
                     String image, long createdAt) {
            this.username = username;
            this.action = action;
            this.score = score;
            this.liveness = liveness;
            this.image = image == null ? "" : image;
            this.createdAt = createdAt;
        }
    }

    public static class DesktopSession {
        public final String id;
        public final String username;
        public final String action;
        public final String challengeId;
        public final long createdAt;
        public volatile String status = "WAITING";
        public volatile String message = "";
        public volatile double score = 0;
        public volatile double distance = 1;
        public volatile String faceToken = null;

        public DesktopSession(String id, String username, String action, String challengeId) {
            this(id, username, action, challengeId, System.currentTimeMillis());
        }

        public DesktopSession(String id, String username, String action,
                              String challengeId, long createdAt) {
            this.id = id;
            this.username = username;
            this.action = action;
            this.challengeId = challengeId;
            this.createdAt = createdAt;
        }
    }

    // ============================================================
    // CHALLENGE
    // ============================================================
    public static Challenge createChallenge(String username, String action) {
        return createChallenge(username, action, null, null);
    }

    public static Challenge createChallenge(String username, String action,
                                            String clientIp, String userAgent) {
        String id = UUID.randomUUID().toString();
        boolean saved = FaceAuthDAO.createChallenge(
            id, username, action, TTL_SECONDS, clientIp, userAgent);
        if (!saved) return null;
        return new Challenge(id, username, action);
    }

    public static Challenge consumeChallenge(String id, String username, String action) {
        if (id == null) return null;
        FaceAuthDAO.ChallengeRow row = FaceAuthDAO.consumeChallenge(id, username, action);
        if (row == null) return null;
        return new Challenge(row.id, row.username, row.action, row.createdAt);
    }

    // ============================================================
    // TOKEN
    // ============================================================
    /** Trả về token id và lưu Proof tương ứng xuống MySQL. */
    public static String issueFaceToken(String username, String action, double score,
                                        double liveness, String image) {
        return issueFaceToken(username, action, score, liveness, image, null, null);
    }

    public static String issueFaceToken(String username, String action, double score,
                                        double liveness, String image,
                                        String clientIp, String userAgent) {
        String token = UUID.randomUUID().toString();
        boolean saved = FaceAuthDAO.createToken(
            token, username, action, score, liveness, image,
            TTL_SECONDS, clientIp, userAgent);
        return saved ? token : null;
    }

    public static Proof consumeToken(String username, String action, String token) {
        if (token == null || token.isBlank()) return null;
        FaceAuthDAO.TokenRow row = FaceAuthDAO.consumeToken(token, username, action);
        if (row == null) return null;
        return new Proof(row.username, row.action, row.score, row.liveness,
            row.image, row.createdAt);
    }

    // ============================================================
    // DESKTOP SESSION
    // ============================================================
    public static DesktopSession createDesktopSession(String username, String action) {
        return createDesktopSession(username, action, null, null);
    }

    public static DesktopSession createDesktopSession(String username, String action,
                                                      String clientIp, String userAgent) {
        Challenge challenge = createChallenge(username, action, clientIp, userAgent);
        if (challenge == null) return null;

        String id = UUID.randomUUID().toString();
        boolean saved = FaceAuthDAO.createSession(
            id, username, action, challenge.id, TTL_SECONDS, clientIp, userAgent);
        if (!saved) return null;
        return new DesktopSession(id, username, action, challenge.id);
    }

    public static DesktopSession getDesktopSession(String id) {
        if (id == null) return null;
        FaceAuthDAO.SessionRow row = FaceAuthDAO.getSession(id);
        if (row == null) return null;
        DesktopSession session = new DesktopSession(
            row.id, row.username, row.action, row.challengeId, row.createdAt);
        session.status = row.status;
        session.message = row.message;
        session.score = row.score;
        session.distance = row.distance;
        session.faceToken = row.faceToken;
        return session;
    }

    public static boolean errorDesktopSession(String id, String message) {
        DesktopSession session = getDesktopSession(id);
        if (session == null) return false;
        return FaceAuthDAO.errorSession(
            id, message == null ? "FaceID that bai" : message);
    }

    public static boolean completeDesktopSession(String id, String faceToken, double score,
                                                 double distance, String message) {
        if (id == null) return false;
        if (faceToken == null || faceToken.isBlank()) {
            return FaceAuthDAO.errorSession(id, "FaceID khong tao duoc token");
        }
        return FaceAuthDAO.completeSession(id, faceToken, score, distance, message);
    }
}
