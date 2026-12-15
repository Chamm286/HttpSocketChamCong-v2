package com.httpchamcong.server.controller;

import com.httpchamcong.dao.ChamCongDAO;
import com.httpchamcong.dao.FaceAuditDAO;
import com.httpchamcong.dao.UserDAO;
import com.httpchamcong.model.ChamCong;
import com.httpchamcong.model.User;
import com.httpchamcong.server.FaceAuthStore;
import com.httpchamcong.server.HttpRequestParser;
import com.httpchamcong.server.HttpResponseBuilder;
import com.httpchamcong.util.JsonUtil;
import com.httpchamcong.util.SessionManager;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

public class ChamCongController {

    private static final DateTimeFormatter TIME_FMT =
        DateTimeFormatter.ofPattern("HH:mm:ss");

    private User auth(HttpRequestParser req) {
        String token = req.getBearerToken();
        return SessionManager.getUser(token);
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

    // ============ TODAY STATUS ============
    /**
     * GET /api/attendance/today
     * Trả về trạng thái chấm công hôm nay của user đang đăng nhập.
     * status: NOT_CHECKED_IN | WORKING | COMPLETED
     */
    public HttpResponseBuilder today(HttpRequestParser req) {
        User u = auth(req);
        if (u == null)
            return new HttpResponseBuilder().status(401)
                .header("WWW-Authenticate", "Bearer")
                .json("{\"error\":\"Chua dang nhap\"}");

        ChamCong c = ChamCongDAO.findToday(u.getUsername());
        return new HttpResponseBuilder().status(200)
            .json(attendanceJson(c, null, LocalTime.now()));
    }

    // ============ CHECK-IN ============
    /**
     * POST /api/checkin
     * - Nếu hôm nay chưa có bản ghi: INSERT giờ hiện tại (do server quyết định).
     * - Nếu đã có bản ghi: 400 Bad Request.
     */
    public HttpResponseBuilder checkIn(HttpRequestParser req) {
        User u = auth(req);
        if (u == null)
            return new HttpResponseBuilder().status(401)
                .header("WWW-Authenticate", "Bearer")
                .json("{\"error\":\"Chua dang nhap\"}");

        // GPS lấy từ trình duyệt; FaceID chỉ được chấp nhận qua faceToken do
        // /api/face/verify cấp. Server không tin cờ faceVerified do client gửi.
        Double lat = JsonUtil.getDouble(req.getBody(), "lat");
        if (lat == null) lat = JsonUtil.getDouble(req.getBody(), "checkinLat");
        Double lng = JsonUtil.getDouble(req.getBody(), "lng");
        if (lng == null) lng = JsonUtil.getDouble(req.getBody(), "checkinLng");
        String note = JsonUtil.getString(req.getBody(), "note");
        String faceToken = JsonUtil.getString(req.getBody(), "faceToken");
        String password = JsonUtil.getString(req.getBody(), "password");

        // 1) Validate GPS trước khi tiêu thụ faceToken.
        if (lat != null && (lat < -90 || lat > 90)) {
            FaceAuditDAO.Event ev = audit(req, u, "CHECKIN", "CHECKIN", "FAIL",
                "Vi do GPS khong hop le", 400);
            FaceAuditDAO.log(ev);
            return new HttpResponseBuilder().status(400)
                .json("{\"error\":\"Vi do GPS khong hop le\"}");
        }
        if (lng != null && (lng < -180 || lng > 180)) {
            FaceAuditDAO.Event ev = audit(req, u, "CHECKIN", "CHECKIN", "FAIL",
                "Kinh do GPS khong hop le", 400);
            FaceAuditDAO.log(ev);
            return new HttpResponseBuilder().status(400)
                .json("{\"error\":\"Kinh do GPS khong hop le\"}");
        }

        // 2) Validate trạng thái trùng (đọc MySQL) trước khi tiêu thụ faceToken.
        ChamCong today = ChamCongDAO.findToday(u.getUsername());
        if (today != null && today.getCheckIn() != null && !today.getCheckIn().isEmpty()) {
            FaceAuditDAO.Event ev = audit(req, u, "CHECKIN", "CHECKIN", "FAIL",
                "Hom nay da check-in roi", 400);
            FaceAuditDAO.log(ev);
            return new HttpResponseBuilder().status(400)
                .json("{\"error\":\"Hom nay da check-in roi\"}");
        }

        // 3) Xác thực FaceID (faceToken một lần) hoặc mật khẩu dự phòng.
        //    Mật khẩu chỉ được chấp nhận khi server tự xác minh với UserDAO;
        //    server không tin bất kỳ cờ faceVerified nào do client gửi lên.
        FaceAuthStore.Proof proof = null;
        String authMethod;
        if (faceToken != null && !faceToken.isBlank()) {
            proof = FaceAuthStore.consumeToken(u.getUsername(), "CHECKIN", faceToken);
            if (proof == null) {
                FaceAuditDAO.Event ev = audit(req, u, "CHECKIN", "CHECKIN", "FAIL",
                    "Can xac thuc FaceID truoc khi check-in", 400);
                FaceAuditDAO.log(ev);
                return new HttpResponseBuilder().status(400)
                    .json("{\"error\":\"Can xac thuc FaceID truoc khi check-in\"}");
            }
            authMethod = "FACEID";
        } else {
            if (password == null || password.isBlank()) {
                FaceAuditDAO.Event ev = audit(req, u, "CHECKIN", "CHECKIN", "FAIL",
                    "Can xac thuc FaceID hoac mat khau truoc khi check-in", 400);
                FaceAuditDAO.log(ev);
                return new HttpResponseBuilder().status(400)
                    .json("{\"error\":\"Can xac thuc FaceID hoac mat khau truoc khi check-in\"}");
            }
            if (UserDAO.findUser(u.getUsername(), password) == null) {
                FaceAuditDAO.Event ev = audit(req, u, "CHECKIN", "CHECKIN", "FAIL",
                    "Mat khau xac nhan khong dung", 400);
                FaceAuditDAO.log(ev);
                return new HttpResponseBuilder().status(400)
                    .json("{\"error\":\"Mat khau xac nhan khong dung\"}");
            }
            authMethod = "PASSWORD";
        }

        // Giờ do server ghi nhận, client không gửi giờ lên.
        String time = LocalTime.now().format(TIME_FMT);
        String savedNote = note;
        if ("PASSWORD".equals(authMethod)) {
            String marker = "Xac thuc bang mat khau du phong";
            savedNote = note == null || note.isBlank() ? marker : note + " | " + marker;
        }
        Double faceScore = proof == null ? null : proof.score;
        Double liveness = proof == null ? null : proof.liveness;
        String faceImage = proof == null ? null : proof.image;
        boolean faceVerified = proof != null;
        if (!ChamCongDAO.checkIn(u.getUsername(), time, lat, lng, faceVerified,
                faceScore, liveness, faceImage, savedNote)) {
            FaceAuditDAO.Event ev = audit(req, u, "CHECKIN", "CHECKIN", "FAIL",
                "Hom nay da check-in roi", 400);
            ev.score = faceScore;
            ev.liveness = liveness;
            FaceAuditDAO.log(ev);
            return new HttpResponseBuilder().status(400)
                .json("{\"error\":\"Hom nay da check-in roi\"}");
        }

        FaceAuditDAO.Event ev = audit(req, u, "CHECKIN", "CHECKIN", "SUCCESS",
            faceVerified
                ? "Check-in thanh cong, face image/score/liveness da luu MySQL"
                : "Check-in thanh cong bang mat khau du phong (server da xac minh)",
            200);
        ev.score = faceScore;
        ev.liveness = liveness;
        FaceAuditDAO.log(ev);

        ChamCong saved = ChamCongDAO.findToday(u.getUsername());
        if (saved == null) {
            return new HttpResponseBuilder().status(500)
                .json("{\"error\":\"Khong doc duoc ban ghi vua tao\"}");
        }

        return new HttpResponseBuilder().status(200)
            .json(attendanceJson(saved, "Check-in thanh cong", LocalTime.now(), authMethod));
    }

    // ============ CHECK-OUT ============
    /**
     * POST /api/checkout
     * - Phải đã check-in và check_out đang NULL.
     * - UPDATE giờ ra, sau đó tính tổng thời gian làm từ dữ liệu DB.
     * - Nếu chưa check-in hoặc đã check-out: 400 Bad Request.
     */
    public HttpResponseBuilder checkOut(HttpRequestParser req) {
        User u = auth(req);
        if (u == null)
            return new HttpResponseBuilder().status(401)
                .header("WWW-Authenticate", "Bearer")
                .json("{\"error\":\"Chua dang nhap\"}");

        String faceToken = JsonUtil.getString(req.getBody(), "faceToken");
        String password = JsonUtil.getString(req.getBody(), "password");

        // 1) Validate trạng thái từ MySQL trước khi tiêu thụ faceToken.
        ChamCong today = ChamCongDAO.findToday(u.getUsername());
        if (today == null || today.getCheckIn() == null || today.getCheckIn().isEmpty()) {
            FaceAuditDAO.Event ev = audit(req, u, "CHECKOUT", "CHECKOUT", "FAIL",
                "Chua check-in hom nay", 400);
            FaceAuditDAO.log(ev);
            return new HttpResponseBuilder().status(400)
                .json("{\"error\":\"Chua check-in hom nay\"}");
        }
        if (today.getCheckOut() != null && !today.getCheckOut().isEmpty()) {
            FaceAuditDAO.Event ev = audit(req, u, "CHECKOUT", "CHECKOUT", "FAIL",
                "Hom nay da check-out roi", 400);
            FaceAuditDAO.log(ev);
            return new HttpResponseBuilder().status(400)
                .json("{\"error\":\"Hom nay da check-out roi\"}");
        }

        // 2) Xác thực FaceID (faceToken một lần) hoặc mật khẩu dự phòng.
        FaceAuthStore.Proof proof = null;
        String authMethod;
        if (faceToken != null && !faceToken.isBlank()) {
            proof = FaceAuthStore.consumeToken(u.getUsername(), "CHECKOUT", faceToken);
            if (proof == null) {
                FaceAuditDAO.Event ev = audit(req, u, "CHECKOUT", "CHECKOUT", "FAIL",
                    "Can xac thuc FaceID truoc khi check-out", 400);
                FaceAuditDAO.log(ev);
                return new HttpResponseBuilder().status(400)
                    .json("{\"error\":\"Can xac thuc FaceID truoc khi check-out\"}");
            }
            authMethod = "FACEID";
        } else {
            if (password == null || password.isBlank()) {
                FaceAuditDAO.Event ev = audit(req, u, "CHECKOUT", "CHECKOUT", "FAIL",
                    "Can xac thuc FaceID hoac mat khau truoc khi check-out", 400);
                FaceAuditDAO.log(ev);
                return new HttpResponseBuilder().status(400)
                    .json("{\"error\":\"Can xac thuc FaceID hoac mat khau truoc khi check-out\"}");
            }
            if (UserDAO.findUser(u.getUsername(), password) == null) {
                FaceAuditDAO.Event ev = audit(req, u, "CHECKOUT", "CHECKOUT", "FAIL",
                    "Mat khau xac nhan khong dung", 400);
                FaceAuditDAO.log(ev);
                return new HttpResponseBuilder().status(400)
                    .json("{\"error\":\"Mat khau xac nhan khong dung\"}");
            }
            authMethod = "PASSWORD";
        }

        Double faceScore = proof == null ? null : proof.score;
        Double liveness = proof == null ? null : proof.liveness;
        String faceImage = proof == null ? null : proof.image;
        boolean faceVerified = proof != null;
        String time = LocalTime.now().format(TIME_FMT);
        if (!ChamCongDAO.checkOut(u.getUsername(), time, faceVerified,
                faceScore, liveness, faceImage)) {
            FaceAuditDAO.Event ev = audit(req, u, "CHECKOUT", "CHECKOUT", "FAIL",
                "Chua check-in hoac da check-out", 400);
            ev.score = faceScore;
            ev.liveness = liveness;
            FaceAuditDAO.log(ev);
            return new HttpResponseBuilder().status(400)
                .json("{\"error\":\"Chua check-in hoac da check-out\"}");
        }

        FaceAuditDAO.Event ev = audit(req, u, "CHECKOUT", "CHECKOUT", "SUCCESS",
            faceVerified
                ? "Check-out thanh cong, face image/score/liveness da luu MySQL"
                : "Check-out thanh cong bang mat khau du phong (server da xac minh)",
            200);
        ev.score = faceScore;
        ev.liveness = liveness;
        FaceAuditDAO.log(ev);

        ChamCong saved = ChamCongDAO.findToday(u.getUsername());
        if (saved == null || saved.getCheckOut() == null) {
            return new HttpResponseBuilder().status(500)
                .json("{\"error\":\"Khong doc duoc ban ghi sau khi check-out\"}");
        }

        return new HttpResponseBuilder().status(200)
            .json(attendanceJson(saved, "Check-out thanh cong", LocalTime.now(), authMethod));
    }

    /**
     * Build JSON chấm công từ đúng dữ liệu DB.
     * Không hardcode giờ vào/ra; workedMinutes được tính từ checkIn/checkOut.
     */
    private String attendanceJson(ChamCong c, String message, LocalTime serverTime) {
        return attendanceJson(c, message, serverTime, null);
    }

    private String attendanceJson(ChamCong c, String message, LocalTime serverTime,
                                  String authMethod) {
        String date = c != null && c.getDate() != null
            ? c.getDate()
            : LocalDate.now().toString();
        String checkIn = c == null || c.getCheckIn() == null ? "" : c.getCheckIn();
        String checkOut = c == null || c.getCheckOut() == null ? "" : c.getCheckOut();

        String status;
        if (checkIn.isEmpty()) {
            status = "NOT_CHECKED_IN";
        } else if (checkOut.isEmpty()) {
            status = "WORKING";
        } else {
            status = "COMPLETED";
        }

        long workedMinutes = workedMinutes(c);
        String now = (serverTime == null ? LocalTime.now() : serverTime).format(TIME_FMT);

        StringBuilder sb = new StringBuilder("{");
        if (message != null) {
            sb.append("\"msg\":\"").append(JsonUtil.escape(message)).append("\",");
        }
        sb.append("\"time\":\"").append(JsonUtil.escape(now)).append("\",")
          .append("\"date\":\"").append(JsonUtil.escape(date)).append("\",")
          .append("\"checkIn\":\"").append(JsonUtil.escape(checkIn)).append("\",")
          .append("\"checkOut\":\"").append(JsonUtil.escape(checkOut)).append("\",")
          .append("\"checkinLat\":").append(c == null || c.getCheckinLat() == null ? "null" : c.getCheckinLat()).append(",")
          .append("\"checkinLng\":").append(c == null || c.getCheckinLng() == null ? "null" : c.getCheckinLng()).append(",")
          .append("\"checkinFaceVerified\":").append(c != null && c.isCheckinFaceVerified()).append(",")
          .append("\"checkinFaceScore\":").append(c == null || c.getCheckinFaceScore() == null ? "null" : c.getCheckinFaceScore()).append(",")
          .append("\"checkinLiveness\":").append(c == null || c.getCheckinLiveness() == null ? "null" : c.getCheckinLiveness()).append(",")
          .append("\"checkoutFaceVerified\":").append(c != null && c.isCheckoutFaceVerified()).append(",")
          .append("\"checkoutFaceScore\":").append(c == null || c.getCheckoutFaceScore() == null ? "null" : c.getCheckoutFaceScore()).append(",")
          .append("\"checkoutLiveness\":").append(c == null || c.getCheckoutLiveness() == null ? "null" : c.getCheckoutLiveness()).append(",")
          .append("\"note\":\"").append(JsonUtil.escape(c == null ? "" : c.getNote())).append("\",")
          .append("\"status\":\"").append(status).append("\",")
          .append("\"workedMinutes\":").append(workedMinutes).append(",")
          .append("\"serverTime\":\"").append(JsonUtil.escape(now)).append("\"");
        if (authMethod != null && !authMethod.isEmpty()) {
            sb.append(",\"authMethod\":\"").append(JsonUtil.escape(authMethod)).append("\"");
        }
        sb.append("}");
        return sb.toString();
    }

    private LocalTime parseTime(String t) {
        if (t == null || t.isEmpty()) return null;
        String s = t.length() >= 8 ? t.substring(0, 8) : t;
        try { return LocalTime.parse(s, TIME_FMT); }
        catch (Exception e) { return null; }
    }

    private long workedMinutes(ChamCong c) {
        if (c == null) return 0;
        LocalTime start = parseTime(c.getCheckIn());
        LocalTime end = c.getCheckOut() != null
            ? parseTime(c.getCheckOut())
            : LocalTime.now();
        if (start == null || end == null) return 0;

        long mins = Duration.between(start, end).toMinutes();
        // Ca đêm: giờ ra nhỏ hơn giờ vào → cộng thêm 24h.
        if (mins < 0) mins += 24 * 60;
        return Math.max(0, mins);
    }

    // ============ HISTORY + FILTER + PAGINATION ============
    /**
     * GET /api/history?from=2026-09-01&to=2026-09-30&user=nhanvien1&page=1&limit=20
     */
    public HttpResponseBuilder history(HttpRequestParser req) {
        User u = auth(req);
        if (u == null)
            return new HttpResponseBuilder().status(401)
                .header("WWW-Authenticate", "Bearer")
                .json("{\"error\":\"Chua dang nhap\"}");

        // PARSE QUERY STRING
        String from = req.getParams().get("from");
        String to   = req.getParams().get("to");
        String userFilter = req.getParams().get("user");

        int page = 1, limit = 20;
        try {
            if (req.getParams().get("page") != null)
                page = Integer.parseInt(req.getParams().get("page"));
            if (req.getParams().get("limit") != null)
                limit = Integer.parseInt(req.getParams().get("limit"));
        } catch (Exception e) { /* dùng default */ }

        if (page < 1) page = 1;
        if (limit < 1) limit = 10;
        if (limit > 100) limit = 100;

        // Bước 1: Lấy data theo filter
        List<ChamCong> list;
        if ("ADMIN".equals(u.getRole())) {
            if (userFilter != null && !userFilter.isEmpty()) {
                list = ChamCongDAO.findByUser(userFilter);
            } else {
                list = ChamCongDAO.loadAll();
            }
        } else {
            list = ChamCongDAO.findByUser(u.getUsername());
        }

        // Bước 2: Filter theo ngày
        List<ChamCong> filtered = new ArrayList<>();
        for (ChamCong c : list) {
            if (from != null && !from.isEmpty() && c.getDate().compareTo(from) < 0) continue;
            if (to != null && !to.isEmpty() && c.getDate().compareTo(to) > 0) continue;
            filtered.add(c);
        }

        // Bước 3: Pagination
        int total = filtered.size();
        int totalPages = (int) Math.ceil((double) total / limit);
        int fromIdx = (page - 1) * limit;
        int toIdx = Math.min(fromIdx + limit, total);

        List<ChamCong> pageData;
        if (fromIdx >= total) {
            pageData = new ArrayList<>();
        } else {
            pageData = filtered.subList(fromIdx, toIdx);
        }

        // Bước 4: Build JSON
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < pageData.size(); i++) {
            sb.append(pageData.get(i).toJson());
            if (i < pageData.size() - 1) sb.append(",");
        }
        sb.append("]");

        return new HttpResponseBuilder().status(200).json(
            "{\"page\":" + page +
            ",\"limit\":" + limit +
            ",\"total\":" + total +
            ",\"totalPages\":" + totalPages +
            ",\"data\":" + sb + "}"
        );
    }

    // ============ EXPORT CSV ============
    /**
     * GET /api/export/csv?from=2026-09-01&to=2026-09-30
     * Response: text/csv + Content-Disposition: attachment
     */
    public HttpResponseBuilder exportCsv(HttpRequestParser req) {
        User u = auth(req);
        if (u == null)
            return new HttpResponseBuilder().status(401)
                .header("WWW-Authenticate", "Bearer")
                .json("{\"error\":\"Chua dang nhap\"}");

        String from = req.getParams().get("from");
        String to   = req.getParams().get("to");

        List<ChamCong> list;
        if ("ADMIN".equals(u.getRole())) {
            list = ChamCongDAO.loadAll();
        } else {
            list = ChamCongDAO.findByUser(u.getUsername());
        }

        // Build CSV
        StringBuilder csv = new StringBuilder();
        csv.append("Username,Ho ten,Ngay,Gio vao,Gio ra\n");
        for (ChamCong c : list) {
            if (from != null && !from.isEmpty() && c.getDate().compareTo(from) < 0) continue;
            if (to != null && !to.isEmpty() && c.getDate().compareTo(to) > 0) continue;

            csv.append(escapeCsv(c.getUsername())).append(",")
               .append(escapeCsv(c.getFullName())).append(",")
               .append(c.getDate()).append(",")
               .append(c.getCheckIn() == null ? "" : c.getCheckIn()).append(",")
               .append(c.getCheckOut() == null ? "" : c.getCheckOut())
               .append("\n");
        }

        String filename = "chamcong_" + LocalDate.now() + ".csv";

        // HTTP/1.1: Content-Type + Content-Disposition
        return new HttpResponseBuilder()
            .status(200)
            .header("Content-Type", "text/csv; charset=UTF-8")
            .header("Content-Disposition", "attachment; filename=\"" + filename + "\"")
            .body(csv.toString());
    }

    private String escapeCsv(String s) {
        if (s == null) return "";
        if (s.contains(",") || s.contains("\"")) {
            return "\"" + s.replace("\"", "\"\"") + "\"";
        }
        return s;
    }
}
