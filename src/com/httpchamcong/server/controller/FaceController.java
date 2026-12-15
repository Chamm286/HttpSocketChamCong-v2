package com.httpchamcong.server.controller;

import com.httpchamcong.dao.FaceAuditDAO;
import com.httpchamcong.dao.FaceProfileDAO;
import com.httpchamcong.model.FaceProfile;
import com.httpchamcong.model.User;
import com.httpchamcong.server.FaceAuthStore;
import com.httpchamcong.server.FaceRecognitionService;
import com.httpchamcong.server.HttpRequestParser;
import com.httpchamcong.server.HttpResponseBuilder;
import com.httpchamcong.util.JsonUtil;
import com.httpchamcong.util.SessionManager;

/**
 * API FaceID thật:
 *   POST /api/face/challenge       -> cấp challenge một lần (lưu MySQL)
 *   POST /api/face/verify          -> so khớp descriptor + liveness, cấp faceToken (lưu MySQL)
 *   GET  /api/face/status          -> trạng thái đăng ký + nơi lưu dữ liệu
 *   POST /api/face/reset           -> xóa mẫu khuôn mặt để đăng ký lại
 *   POST /api/face/desktop/start   -> tạo phiên quét camera cho Desktop Client
 *   GET  /api/face/desktop/context -> context cho trang quét trên trình duyệt
 *   POST /api/face/desktop/verify  -> xác thực khuôn mặt từ trang quét
 *   GET  /api/face/desktop/result  -> Desktop Client poll kết quả + faceToken
 *
 * Mọi challenge / token / session nằm trong MySQL; mỗi bước còn được ghi
 * vào face_verification_logs kèm metadata HTTP/1.1 để đối chiếu báo cáo.
 */
public class FaceController {

    private User auth(HttpRequestParser req) {
        return SessionManager.getUser(req.getBearerToken());
    }

    private String error(String message) {
        return "{\"error\":\"" + JsonUtil.escape(message) + "\"}";
    }

    private String action(String raw) {
        if (raw == null) return "";
        String a = raw.trim().toUpperCase();
        return ("CHECKIN".equals(a) || "CHECKOUT".equals(a)) ? a : "";
    }

    private boolean validImage(String image) {
        if (image == null || image.isBlank()) return false;
        if (image.length() > 600_000) return false;
        return image.startsWith("data:image/jpeg;base64,")
            || image.startsWith("data:image/png;base64,");
    }

    private boolean validFacePayload(double[] descriptor, double liveness, double detection) {
        return FaceRecognitionService.validDescriptor(descriptor)
            && liveness >= FaceAuthStore.LIVENESS_MIN
            && detection >= FaceAuthStore.DETECTION_MIN;
    }

    private FaceAuditDAO.Event audit(HttpRequestParser req, User user, String action,
                                     String event, String result, String message,
                                     int statusCode) {
        FaceAuditDAO.Event e = new FaceAuditDAO.Event();
        e.username = user == null ? null : user.getUsername();
        e.action = action;
        e.event = event;
        e.result = result;
        e.message = message;
        e.statusCode = statusCode;
        if (req != null) {
            e.httpMethod = req.getMethod();
            e.httpPath = req.getPath();
            e.httpVersion = req.getVersion();
            e.keepAlive = req.isKeepAlive();
            e.remoteAddr = req.getRemoteAddress();
            e.userAgent = req.getHeader("User-Agent");
            e.requestTrace = req.getRawRequestRedacted();
        }
        return e;
    }

    // ============================================================
    // STATUS
    // ============================================================
    public HttpResponseBuilder status(HttpRequestParser req) {
        User user = auth(req);
        if (user == null) return new HttpResponseBuilder().status(401).json(error("Chua dang nhap"));

        FaceProfile profile = FaceProfileDAO.find(user.getUsername());
        boolean enrolled = profile != null
            && FaceRecognitionService.validDescriptor(profile.getDescriptor());

        String body = "{"
            + "\"enrolled\":" + enrolled + ","
            + "\"threshold\":" + FaceRecognitionService.MATCH_THRESHOLD + ","
            + "\"livenessMin\":" + FaceAuthStore.LIVENESS_MIN + ","
            + "\"detectionMin\":" + FaceAuthStore.DETECTION_MIN + ","
            + "\"storage\":\"MySQL\","
            + "\"protocol\":\"HTTP/1.1 over TCP\","
            + "\"persistence\":\"face_profiles, face_challenges, face_tokens, face_sessions, face_verification_logs\","
            + "\"lastVerifiedAt\":\"" + JsonUtil.escape(profile == null ? "" : profile.getLastVerifiedAt()) + "\","
            + "\"message\":\"" + JsonUtil.escape(enrolled
                ? "Khuon mat da duoc dang ky"
                : "Lan quet dau tien se dang ky khuon mat cua ban") + "\""
            + "}";
        return new HttpResponseBuilder().status(200).json(body);
    }

    // ============================================================
    // CHALLENGE
    // ============================================================
    public HttpResponseBuilder challenge(HttpRequestParser req) {
        User user = auth(req);
        if (user == null) return new HttpResponseBuilder().status(401).json(error("Chua dang nhap"));

        String action = action(JsonUtil.getString(req.getBody(), "action"));
        if (action.isEmpty()) action = "CHECKIN";

        FaceAuthStore.Challenge challenge = FaceAuthStore.createChallenge(
            user.getUsername(), action,
            req.getRemoteAddress(), req.getHeader("User-Agent"));

        FaceAuditDAO.Event ev = audit(req, user, action, "CHALLENGE_ISSUED",
            challenge == null ? "FAIL" : "SUCCESS",
            challenge == null ? "Khong luu duoc challenge vao MySQL" : "Challenge mot lan da luu MySQL",
            challenge == null ? 500 : 200);
        if (challenge != null) ev.challengeId = challenge.id;
        FaceAuditDAO.log(ev);

        if (challenge == null) {
            return new HttpResponseBuilder().status(500)
                .json(error("Khong luu duoc challenge vao database"));
        }

        String body = "{"
            + "\"challengeId\":\"" + JsonUtil.escape(challenge.id) + "\","
            + "\"action\":\"" + action + "\","
            + "\"expiresIn\":" + (FaceAuthStore.TTL_MS / 1000) + ","
            + "\"livenessMin\":" + FaceAuthStore.LIVENESS_MIN + ","
            + "\"detectionMin\":" + FaceAuthStore.DETECTION_MIN + ","
            + "\"storage\":\"MySQL\","
            + "\"persisted\":true"
            + "}";
        return new HttpResponseBuilder().status(200).json(body);
    }

    // ============================================================
    // VERIFY / ENROLL
    // ============================================================
    public HttpResponseBuilder verify(HttpRequestParser req) {
        User user = auth(req);
        if (user == null) return new HttpResponseBuilder().status(401).json(error("Chua dang nhap"));

        String body = req.getBody();
        String challengeId = JsonUtil.getString(body, "challengeId");
        String action = action(JsonUtil.getString(body, "action"));
        if (action.isEmpty()) action = "CHECKIN";

        double[] descriptor = JsonUtil.getDoubleArray(body, "descriptor");
        Double livenessBoxed = JsonUtil.getDouble(body, "livenessScore");
        Double detectionBoxed = JsonUtil.getDouble(body, "detectionScore");
        double liveness = livenessBoxed == null ? 0 : livenessBoxed;
        double detection = detectionBoxed == null ? 0 : detectionBoxed;
        String image = JsonUtil.getString(body, "image");

        FaceAuthStore.Challenge challenge =
            FaceAuthStore.consumeChallenge(challengeId, user.getUsername(), action);
        if (challenge == null) {
            FaceAuditDAO.Event ev = audit(req, user, action, "VERIFY_FAIL", "FAIL",
                "Challenge khong hop le hoac da het han", 400);
            ev.challengeId = challengeId;
            FaceAuditDAO.log(ev);
            return new HttpResponseBuilder().status(400)
                .json(error("Challenge khong hop le hoac da het han"));
        }
        if (!validFacePayload(descriptor, liveness, detection)) {
            FaceAuditDAO.Event ev = audit(req, user, action, "VERIFY_FAIL", "FAIL",
                "Khuon mat chua dat nguong chat luong/liveness", 400);
            ev.challengeId = challengeId;
            ev.liveness = liveness;
            ev.detection = detection;
            FaceAuditDAO.log(ev);
            return new HttpResponseBuilder().status(400)
                .json(error("Khuon mat chua dat nguong chat luong/liveness"));
        }
        if (!validImage(image)) {
            FaceAuditDAO.Event ev = audit(req, user, action, "VERIFY_FAIL", "FAIL",
                "Anh khuon mat khong hop le hoac qua lon", 400);
            ev.challengeId = challengeId;
            ev.liveness = liveness;
            ev.detection = detection;
            FaceAuditDAO.log(ev);
            return new HttpResponseBuilder().status(400)
                .json(error("Anh khuon mat khong hop le hoac qua lon"));
        }

        FaceRecognitionService.Result result =
            FaceRecognitionService.verifyOrEnroll(user.getUsername(), descriptor, liveness, image);
        if (!result.verified) {
            FaceAuditDAO.Event ev = audit(req, user, action, "VERIFY_FAIL", "FAIL",
                result.message, 400);
            ev.challengeId = challengeId;
            ev.score = result.score;
            ev.distance = result.distance;
            ev.liveness = liveness;
            ev.detection = detection;
            FaceAuditDAO.log(ev);

            String fail = "{"
                + "\"verified\":false,"
                + "\"matched\":false,"
                + "\"distance\":" + String.format(java.util.Locale.US, "%.6f", result.distance) + ","
                + "\"score\":" + String.format(java.util.Locale.US, "%.6f", result.score) + ","
                + "\"message\":\"" + JsonUtil.escape(result.message) + "\""
                + "}";
            return new HttpResponseBuilder().status(400).json(fail);
        }

        String token = FaceAuthStore.issueFaceToken(
            user.getUsername(), action, result.score, liveness, image,
            req.getRemoteAddress(), req.getHeader("User-Agent"));
        if (token == null) {
            FaceAuditDAO.Event ev = audit(req, user, action, "TOKEN_ISSUED", "FAIL",
                "Khong luu duoc faceToken vao MySQL", 500);
            ev.challengeId = challengeId;
            ev.score = result.score;
            ev.distance = result.distance;
            ev.liveness = liveness;
            ev.detection = detection;
            FaceAuditDAO.log(ev);
            return new HttpResponseBuilder().status(500)
                .json(error("Khong luu duoc faceToken vao database"));
        }

        FaceAuditDAO.Event ev = audit(req, user, action, "VERIFY_SUCCESS", "SUCCESS",
            result.message, 200);
        ev.challengeId = challengeId;
        ev.score = result.score;
        ev.distance = result.distance;
        ev.liveness = liveness;
        ev.detection = detection;
        ev.faceToken = token;
        FaceAuditDAO.log(ev);

        String ok = "{"
            + "\"verified\":true,"
            + "\"matched\":true,"
            + "\"enrolled\":" + result.enrolled + ","
            + "\"distance\":" + String.format(java.util.Locale.US, "%.6f", result.distance) + ","
            + "\"score\":" + String.format(java.util.Locale.US, "%.6f", result.score) + ","
            + "\"liveness\":" + String.format(java.util.Locale.US, "%.6f", liveness) + ","
            + "\"faceToken\":\"" + JsonUtil.escape(token) + "\","
            + "\"expiresIn\":" + (FaceAuthStore.TTL_MS / 1000) + ","
            + "\"storage\":\"MySQL\","
            + "\"persisted\":true,"
            + "\"message\":\"" + JsonUtil.escape(result.message) + "\""
            + "}";
        return new HttpResponseBuilder().status(200).json(ok);
    }

    // ============================================================
    // RESET (tự đăng ký lại khuôn mặt)
    // ============================================================
    public HttpResponseBuilder reset(HttpRequestParser req) {
        User user = auth(req);
        if (user == null) return new HttpResponseBuilder().status(401).json(error("Chua dang nhap"));
        boolean deleted = FaceProfileDAO.delete(user.getUsername());

        FaceAuditDAO.Event ev = audit(req, user, null, "PROFILE_RESET",
            "SUCCESS", deleted ? "Da xoa mau khuon mat" : "Khong co mau khuon mat de xoa", 200);
        FaceAuditDAO.log(ev);

        String body = "{\"ok\":true,\"deleted\":" + deleted
            + ",\"storage\":\"MySQL\""
            + ",\"message\":\"" + JsonUtil.escape("Da xoa mau khuon mat. Lan quet tiep theo se dang ky lai.") + "\"}";
        return new HttpResponseBuilder().status(200).json(body);
    }

    // ============================================================
    // DESKTOP BRIDGE: Desktop Client mở trình duyệt để dùng camera thật
    // ============================================================
    public HttpResponseBuilder desktopStart(HttpRequestParser req) {
        User user = auth(req);
        if (user == null) return new HttpResponseBuilder().status(401).json(error("Chua dang nhap"));

        String action = action(JsonUtil.getString(req.getBody(), "action"));
        if (action.isEmpty()) {
            return new HttpResponseBuilder().status(400).json(error("action phai la CHECKIN hoac CHECKOUT"));
        }

        FaceAuthStore.DesktopSession session = FaceAuthStore.createDesktopSession(
            user.getUsername(), action,
            req.getRemoteAddress(), req.getHeader("User-Agent"));

        FaceAuditDAO.Event ev = audit(req, user, action, "DESKTOP_SESSION_START",
            session == null ? "FAIL" : "SUCCESS",
            session == null ? "Khong luu duoc phien FaceID vao MySQL" : "Da tao phien FaceID trong MySQL",
            session == null ? 500 : 200);
        if (session != null) {
            ev.sessionId = session.id;
            ev.challengeId = session.challengeId;
        }
        FaceAuditDAO.log(ev);

        if (session == null) {
            return new HttpResponseBuilder().status(500)
                .json(error("Khong luu duoc phien FaceID vao database"));
        }

        String body = "{"
            + "\"session\":\"" + JsonUtil.escape(session.id) + "\","
            + "\"action\":\"" + action + "\","
            + "\"scanUrl\":\"/face-scan.html?session=" + JsonUtil.escape(session.id) + "\","
            + "\"expiresIn\":" + (FaceAuthStore.TTL_MS / 1000) + ","
            + "\"storage\":\"MySQL\","
            + "\"persisted\":true"
            + "}";
        return new HttpResponseBuilder().status(200).json(body);
    }

    public HttpResponseBuilder desktopContext(HttpRequestParser req) {
        String id = req.getParams().get("session");
        FaceAuthStore.DesktopSession session = FaceAuthStore.getDesktopSession(id);
        if (session == null) {
            return new HttpResponseBuilder().status(404).json(error("Phien FaceID khong ton tai hoac da het han"));
        }
        long remaining = Math.max(0, FaceAuthStore.TTL_MS - (System.currentTimeMillis() - session.createdAt));
        String body = "{"
            + "\"session\":\"" + JsonUtil.escape(session.id) + "\","
            + "\"action\":\"" + JsonUtil.escape(session.action) + "\","
            + "\"status\":\"" + JsonUtil.escape(session.status) + "\","
            + "\"expiresIn\":" + (remaining / 1000) + ","
            + "\"storage\":\"MySQL\","
            + "\"persistence\":\"face_sessions, face_challenges, face_tokens, face_verification_logs\""
            + "}";
        return new HttpResponseBuilder().status(200).json(body);
    }

    public HttpResponseBuilder desktopVerify(HttpRequestParser req) {
        String body = req.getBody();
        String id = JsonUtil.getString(body, "session");
        FaceAuthStore.DesktopSession session = FaceAuthStore.getDesktopSession(id);
        if (session == null) {
            FaceAuditDAO.Event ev = audit(req, null, null, "DESKTOP_VERIFY_FAIL", "FAIL",
                "Phien FaceID khong ton tai hoac da het han", 404);
            ev.sessionId = id;
            FaceAuditDAO.log(ev);
            return new HttpResponseBuilder().status(404).json(error("Phien FaceID khong ton tai hoac da het han"));
        }
        if (!"WAITING".equals(session.status)) {
            FaceAuditDAO.Event ev = audit(req, null, session.action, "DESKTOP_VERIFY_FAIL", "FAIL",
                "Phien FaceID da duoc xu ly", 409);
            ev.username = session.username;
            ev.sessionId = session.id;
            ev.challengeId = session.challengeId;
            FaceAuditDAO.log(ev);
            return new HttpResponseBuilder().status(409).json(error("Phien FaceID da duoc xu ly"));
        }

        double[] descriptor = JsonUtil.getDoubleArray(body, "descriptor");
        Double livenessBoxed = JsonUtil.getDouble(body, "livenessScore");
        Double detectionBoxed = JsonUtil.getDouble(body, "detectionScore");
        double liveness = livenessBoxed == null ? 0 : livenessBoxed;
        double detection = detectionBoxed == null ? 0 : detectionBoxed;
        String image = JsonUtil.getString(body, "image");

        if (!validFacePayload(descriptor, liveness, detection)) {
            FaceAuthStore.errorDesktopSession(id, "Khuon mat chua dat nguong chat luong/liveness");
            FaceAuditDAO.Event ev = audit(req, null, session.action, "DESKTOP_VERIFY_FAIL", "FAIL",
                "Khuon mat chua dat nguong chat luong/liveness", 400);
            ev.username = session.username;
            ev.sessionId = session.id;
            ev.challengeId = session.challengeId;
            ev.liveness = liveness;
            ev.detection = detection;
            FaceAuditDAO.log(ev);
            return new HttpResponseBuilder().status(400)
                .json(error("Khuon mat chua dat nguong chat luong/liveness"));
        }
        if (!validImage(image)) {
            FaceAuthStore.errorDesktopSession(id, "Anh khuon mat khong hop le");
            FaceAuditDAO.Event ev = audit(req, null, session.action, "DESKTOP_VERIFY_FAIL", "FAIL",
                "Anh khuon mat khong hop le", 400);
            ev.username = session.username;
            ev.sessionId = session.id;
            ev.challengeId = session.challengeId;
            ev.liveness = liveness;
            ev.detection = detection;
            FaceAuditDAO.log(ev);
            return new HttpResponseBuilder().status(400).json(error("Anh khuon mat khong hop le"));
        }

        // Challenge nội bộ của phiên desktop chỉ dùng một lần.
        FaceAuthStore.Challenge challenge =
            FaceAuthStore.consumeChallenge(session.challengeId, session.username, session.action);
        if (challenge == null) {
            FaceAuthStore.errorDesktopSession(id, "Challenge da het han");
            FaceAuditDAO.Event ev = audit(req, null, session.action, "DESKTOP_VERIFY_FAIL", "FAIL",
                "Challenge da het han", 400);
            ev.username = session.username;
            ev.sessionId = session.id;
            ev.challengeId = session.challengeId;
            ev.liveness = liveness;
            ev.detection = detection;
            FaceAuditDAO.log(ev);
            return new HttpResponseBuilder().status(400).json(error("Challenge da het han"));
        }

        FaceRecognitionService.Result result =
            FaceRecognitionService.verifyOrEnroll(session.username, descriptor, liveness, image);
        if (!result.verified) {
            FaceAuthStore.errorDesktopSession(id, result.message);
            FaceAuditDAO.Event ev = audit(req, null, session.action, "DESKTOP_VERIFY_FAIL", "FAIL",
                result.message, 400);
            ev.username = session.username;
            ev.sessionId = session.id;
            ev.challengeId = session.challengeId;
            ev.score = result.score;
            ev.distance = result.distance;
            ev.liveness = liveness;
            ev.detection = detection;
            FaceAuditDAO.log(ev);

            String fail = "{"
                + "\"verified\":false,"
                + "\"distance\":" + String.format(java.util.Locale.US, "%.6f", result.distance) + ","
                + "\"message\":\"" + JsonUtil.escape(result.message) + "\""
                + "}";
            return new HttpResponseBuilder().status(400).json(fail);
        }

        String token = FaceAuthStore.issueFaceToken(
            session.username, session.action, result.score, liveness, image,
            req.getRemoteAddress(), req.getHeader("User-Agent"));
        if (token == null) {
            FaceAuthStore.errorDesktopSession(id, "Khong luu duoc faceToken");
            FaceAuditDAO.Event ev = audit(req, null, session.action, "DESKTOP_VERIFY_FAIL", "FAIL",
                "Khong luu duoc faceToken vao MySQL", 500);
            ev.username = session.username;
            ev.sessionId = session.id;
            ev.challengeId = session.challengeId;
            FaceAuditDAO.log(ev);
            return new HttpResponseBuilder().status(500)
                .json(error("Khong luu duoc faceToken vao database"));
        }
        if (!FaceAuthStore.completeDesktopSession(
                id, token, result.score, result.distance, result.message)) {
            FaceAuditDAO.Event ev = audit(req, null, session.action, "DESKTOP_VERIFY_FAIL", "FAIL",
                "Khong cap nhat duoc phien FaceID trong MySQL", 500);
            ev.username = session.username;
            ev.sessionId = session.id;
            ev.challengeId = session.challengeId;
            ev.faceToken = token;
            FaceAuditDAO.log(ev);
            return new HttpResponseBuilder().status(500)
                .json(error("Khong cap nhat duoc phien FaceID trong database"));
        }

        FaceAuditDAO.Event ev = audit(req, null, session.action, "DESKTOP_VERIFY_SUCCESS",
            "SUCCESS", result.message, 200);
        ev.username = session.username;
        ev.sessionId = session.id;
        ev.challengeId = session.challengeId;
        ev.score = result.score;
        ev.distance = result.distance;
        ev.liveness = liveness;
        ev.detection = detection;
        ev.faceToken = token;
        FaceAuditDAO.log(ev);

        String ok = "{"
            + "\"verified\":true,"
            + "\"enrolled\":" + result.enrolled + ","
            + "\"score\":" + String.format(java.util.Locale.US, "%.6f", result.score) + ","
            + "\"distance\":" + String.format(java.util.Locale.US, "%.6f", result.distance) + ","
            + "\"storage\":\"MySQL\","
            + "\"persisted\":true,"
            + "\"message\":\"" + JsonUtil.escape(result.message) + "\""
            + "}";
        return new HttpResponseBuilder().status(200).json(ok);
    }

    public HttpResponseBuilder desktopResult(HttpRequestParser req) {
        User user = auth(req);
        if (user == null) return new HttpResponseBuilder().status(401).json(error("Chua dang nhap"));

        String id = req.getParams().get("session");
        FaceAuthStore.DesktopSession session = FaceAuthStore.getDesktopSession(id);
        if (session == null || !session.username.equals(user.getUsername())) {
            return new HttpResponseBuilder().status(404)
                .json(error("Phien FaceID khong ton tai hoac khong thuoc nguoi dung"));
        }

        String body = "{"
            + "\"session\":\"" + JsonUtil.escape(session.id) + "\","
            + "\"status\":\"" + JsonUtil.escape(session.status) + "\","
            + "\"message\":\"" + JsonUtil.escape(session.message) + "\","
            + "\"score\":" + String.format(java.util.Locale.US, "%.6f", session.score) + ","
            + "\"distance\":" + String.format(java.util.Locale.US, "%.6f", session.distance) + ","
            + "\"storage\":\"MySQL\","
            + "\"faceToken\":\"" + JsonUtil.escape(session.faceToken == null ? "" : session.faceToken) + "\""
            + "}";
        return new HttpResponseBuilder().status(200).json(body);
    }
}
