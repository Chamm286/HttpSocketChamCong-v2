package com.httpchamcong.server.controller;

import com.httpchamcong.dao.ChamCongDAO;
import com.httpchamcong.dao.LeaveDAO;
import com.httpchamcong.dao.UserDAO;
import com.httpchamcong.model.ChamCong;
import com.httpchamcong.model.LeaveRequest;
import com.httpchamcong.model.User;
import com.httpchamcong.server.ClientManager;
import com.httpchamcong.server.HttpRequestParser;
import com.httpchamcong.server.HttpResponseBuilder;
import com.httpchamcong.util.JsonUtil;
import com.httpchamcong.util.SessionManager;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/**
 * API thống kê tổng quan cho Admin Dashboard.
 * GET /api/dashboard/stats
 */
public class DashboardController {

    private static final DateTimeFormatter TIME_FMT =
        DateTimeFormatter.ofPattern("HH:mm:ss");

    public HttpResponseBuilder stats(HttpRequestParser req) {
        User current = SessionManager.getUser(req.getBearerToken());
        if (current == null) {
            return new HttpResponseBuilder().status(401)
                .header("WWW-Authenticate", "Bearer")
                .json("{\"error\":\"Chua dang nhap\"}");
        }
        if (!"ADMIN".equals(current.getRole())) {
            return new HttpResponseBuilder().status(403)
                .json("{\"error\":\"Khong co quyen truy cap (chi ADMIN)\"}");
        }

        String today = LocalDate.now().toString();
        List<User> users = UserDAO.loadAll();
        List<ChamCong> all = ChamCongDAO.loadAll();
        List<LeaveRequest> leaves = LeaveDAO.loadAll();

        Set<String> employeeNames = new HashSet<>();
        for (User u : users) {
            if (!"ADMIN".equalsIgnoreCase(u.getRole())) employeeNames.add(u.getUsername());
        }

        int present = 0;
        int working = 0;
        int completed = 0;
        int late = 0;
        Set<String> presentUsers = new HashSet<>();

        for (ChamCong c : all) {
            if (!today.equals(c.getDate())) continue;
            if (c.getCheckIn() == null || c.getCheckIn().isEmpty()) continue;
            if (!employeeNames.contains(c.getUsername())) continue;

            presentUsers.add(c.getUsername());
            if (c.getCheckOut() == null || c.getCheckOut().isEmpty()) working++;
            else completed++;

            if (c.getCheckIn().compareTo("08:00:00") > 0) late++;
        }
        present = presentUsers.size();

        int pendingLeaves = 0;
        for (LeaveRequest lr : leaves) {
            if ("PENDING".equals(lr.getStatus())) pendingLeaves++;
        }

        int totalEmployees = employeeNames.size();
        int absent = Math.max(0, totalEmployees - present);
        int online = ClientManager.getOnlineCount();

        StringBuilder sb = new StringBuilder("{");
        sb.append("\"date\":\"").append(today).append("\",")
          .append("\"serverTime\":\"").append(LocalTime.now().format(TIME_FMT)).append("\",")
          .append("\"totalEmployees\":").append(totalEmployees).append(",")
          .append("\"totalUsers\":").append(users.size()).append(",")
          .append("\"present\":").append(present).append(",")
          .append("\"working\":").append(working).append(",")
          .append("\"completed\":").append(completed).append(",")
          .append("\"absent\":").append(absent).append(",")
          .append("\"late\":").append(late).append(",")
          .append("\"pendingLeaves\":").append(pendingLeaves).append(",")
          .append("\"online\":").append(online).append(",")
          .append("\"offline\":").append(Math.max(0, users.size() - online)).append(",")
          .append("\"attendanceRate\":")
          .append(totalEmployees == 0 ? 0 : Math.round(present * 100.0 / totalEmployees))
          .append("}");
        return new HttpResponseBuilder().status(200).json(sb.toString());
    }

    // ============================================================
    // ADMIN STATISTICS — tổng hợp toàn công ty, đọc trực tiếp MySQL
    // GET /api/admin/stats?from=YYYY-MM-DD&to=YYYY-MM-DD
    // ============================================================

    /** Bộ đếm dùng chung cho từng nhân viên / phòng ban / ngày. */
    private static class Agg {
        int days;
        int completed;
        int working;
        int late;
        long minutes;
        String lastDate;
        String todayStatus = "NOT_CHECKED_IN";

        void add(ChamCong c, String today) {
            days++;
            if (c.getCheckOut() != null && !c.getCheckOut().isEmpty()) {
                completed++;
                minutes += minutesBetween(c.getCheckIn(), c.getCheckOut());
            } else {
                working++;
            }
            if (c.getCheckIn().compareTo(LATE_LIMIT) > 0) late++;
            String d = c.getDate();
            if (lastDate == null || d.compareTo(lastDate) > 0) lastDate = d;
            if (today.equals(d)) {
                todayStatus = (c.getCheckOut() != null && !c.getCheckOut().isEmpty())
                    ? "COMPLETED" : "WORKING";
            }
        }
    }

    private static final String LATE_LIMIT = "08:00:00";

    /** "HH:mm" hoặc "HH:mm:ss" -> phút làm việc, hỗ trợ ca qua nửa đêm. */
    private static long minutesBetween(String checkIn, String checkOut) {
        if (checkIn == null || checkIn.isEmpty() || checkOut == null || checkOut.isEmpty()) return 0;
        try {
            LocalTime a = LocalTime.parse(normalizeTime(checkIn));
            LocalTime b = LocalTime.parse(normalizeTime(checkOut));
            long mins = Duration.between(a, b).toMinutes();
            if (mins < 0) mins += 24 * 60; // ca đêm
            return Math.max(0, mins);
        } catch (Exception e) {
            return 0;
        }
    }

    private static String normalizeTime(String t) {
        String s = t.trim();
        if (s.length() == 5) return s + ":00";
        if (s.length() > 8) return s.substring(0, 8);
        return s;
    }

    private static String nullable(String v) {
        if (v == null) return "null";
        return "\"" + JsonUtil.escape(v) + "\"";
    }

    public HttpResponseBuilder adminStats(HttpRequestParser req) {
        User current = SessionManager.getUser(req.getBearerToken());
        if (current == null) {
            return new HttpResponseBuilder().status(401)
                .header("WWW-Authenticate", "Bearer")
                .json("{\"error\":\"Chua dang nhap\"}");
        }
        if (!"ADMIN".equals(current.getRole())) {
            return new HttpResponseBuilder().status(403)
                .json("{\"error\":\"Khong co quyen truy cap (chi ADMIN)\"}");
        }

        String from = trimToNull(req.getParams().get("from"));
        String to = trimToNull(req.getParams().get("to"));
        if (from != null && to != null && from.compareTo(to) > 0) {
            String tmp = from; from = to; to = tmp;
        }

        String today = LocalDate.now().toString();

        List<User> users = UserDAO.loadAll();
        List<ChamCong> all = ChamCongDAO.loadAll();
        List<LeaveRequest> leaves = LeaveDAO.loadAll();

        Map<String, User> userByName = new LinkedHashMap<>();
        for (User u : users) userByName.put(u.getUsername(), u);

        // ---- Lọc theo khoảng ngày, chỉ lấy bản ghi có giờ vào ----
        List<ChamCong> rows = new ArrayList<>();
        String dataFrom = null;
        String dataTo = null;
        for (ChamCong c : all) {
            if (c.getDate() == null || c.getCheckIn() == null || c.getCheckIn().isEmpty()) continue;
            if (from != null && c.getDate().compareTo(from) < 0) continue;
            if (to != null && c.getDate().compareTo(to) > 0) continue;
            rows.add(c);
            if (dataFrom == null || c.getDate().compareTo(dataFrom) < 0) dataFrom = c.getDate();
            if (dataTo == null || c.getDate().compareTo(dataTo) > 0) dataTo = c.getDate();
        }

        // ---- Tổng hợp theo nhân viên / phòng ban / ngày ----
        Map<String, Agg> byUser = new HashMap<>();
        Map<String, Agg> byDept = new TreeMap<>();
        Map<String, Agg> byDate = new TreeMap<>();

        int completed = 0;
        int working = 0;
        int late = 0;
        long totalMinutes = 0;
        int lateToday = 0;
        Set<String> presentToday = new HashSet<>();
        int workingToday = 0;
        int completedToday = 0;

        for (ChamCong c : rows) {
            String username = c.getUsername();
            User u = userByName.get(username);
            String dept = (u == null || u.getDepartment() == null || u.getDepartment().isEmpty())
                ? "Chưa phân phòng" : u.getDepartment();

            byUser.computeIfAbsent(username, k -> new Agg()).add(c, today);
            byDept.computeIfAbsent(dept, k -> new Agg()).add(c, today);
            byDate.computeIfAbsent(c.getDate(), k -> new Agg()).add(c, today);

            boolean done = c.getCheckOut() != null && !c.getCheckOut().isEmpty();
            if (done) {
                completed++;
                totalMinutes += minutesBetween(c.getCheckIn(), c.getCheckOut());
            } else {
                working++;
            }
            boolean isLate = c.getCheckIn().compareTo(LATE_LIMIT) > 0;
            if (isLate) late++;

            if (today.equals(c.getDate())) {
                presentToday.add(username);
                if (isLate) lateToday++;
                if (done) completedToday++; else workingToday++;
            }
        }

        int employeeCount = 0;
        for (User u : users) if (!"ADMIN".equalsIgnoreCase(u.getRole())) employeeCount++;

        int pendingLeaves = 0;
        for (LeaveRequest lr : leaves) if ("PENDING".equals(lr.getStatus())) pendingLeaves++;

        int online = ClientManager.getOnlineCount();
        int avgMinutes = completed == 0 ? 0 : (int) Math.round((double) totalMinutes / completed);
        int absentToday = Math.max(0, employeeCount - presentToday.size());
        int attendanceRate = employeeCount == 0 ? 0
            : (int) Math.round(presentToday.size() * 100.0 / employeeCount);

        // ---- JSON ----
        StringBuilder sb = new StringBuilder("{");
        sb.append("\"from\":").append(nullable(from)).append(",")
          .append("\"to\":").append(nullable(to)).append(",")
          .append("\"range\":\"").append(from == null && to == null ? "ALL" : "CUSTOM").append("\",")
          .append("\"dataFrom\":").append(nullable(dataFrom)).append(",")
          .append("\"dataTo\":").append(nullable(dataTo)).append(",")
          .append("\"today\":\"").append(today).append("\",")
          .append("\"generatedAt\":\"").append(LocalTime.now().format(TIME_FMT)).append("\",")
          .append("\"storage\":\"MySQL\",")
          .append("\"tables\":\"chamcong, users, leave_requests\",");

        sb.append("\"totals\":{")
          .append("\"accounts\":").append(users.size()).append(",")
          .append("\"employees\":").append(employeeCount).append(",")
          .append("\"records\":").append(rows.size()).append(",")
          .append("\"days\":").append(byDate.size()).append(",")
          .append("\"completed\":").append(completed).append(",")
          .append("\"working\":").append(working).append(",")
          .append("\"late\":").append(late).append(",")
          .append("\"totalMinutes\":").append(totalMinutes).append(",")
          .append("\"avgMinutes\":").append(avgMinutes).append(",")
          .append("\"presentToday\":").append(presentToday.size()).append(",")
          .append("\"workingToday\":").append(workingToday).append(",")
          .append("\"completedToday\":").append(completedToday).append(",")
          .append("\"lateToday\":").append(lateToday).append(",")
          .append("\"absentToday\":").append(absentToday).append(",")
          .append("\"attendanceRate\":").append(attendanceRate).append(",")
          .append("\"pendingLeaves\":").append(pendingLeaves).append(",")
          .append("\"online\":").append(online).append(",")
          .append("\"offline\":").append(Math.max(0, users.size() - online))
          .append("},");

        // departments
        sb.append("\"departments\":[");
        int di = 0;
        for (Map.Entry<String, Agg> e : byDept.entrySet()) {
            Agg a = e.getValue();
            int deptUsers = 0;
            for (User u : users) {
                String d = (u.getDepartment() == null || u.getDepartment().isEmpty())
                    ? "Chưa phân phòng" : u.getDepartment();
                if (d.equals(e.getKey())) deptUsers++;
            }
            if (di > 0) sb.append(",");
            sb.append("{\"department\":\"").append(JsonUtil.escape(e.getKey())).append("\",")
              .append("\"employees\":").append(deptUsers).append(",")
              .append("\"records\":").append(a.days).append(",")
              .append("\"completed\":").append(a.completed).append(",")
              .append("\"late\":").append(a.late).append(",")
              .append("\"totalMinutes\":").append(a.minutes).append("}");
            di++;
        }
        sb.append("],");

        // employees (mọi tài khoản; ai chưa chấm công vẫn hiện 0)
        List<User> sortedUsers = new ArrayList<>(users);
        sortedUsers.sort(Comparator
            .comparing((User u) -> u.getDepartment() == null ? "" : u.getDepartment())
            .thenComparing(u -> u.getFullName() == null ? "" : u.getFullName()));

        sb.append("\"employees\":[");
        for (int i = 0; i < sortedUsers.size(); i++) {
            User u = sortedUsers.get(i);
            Agg a = byUser.get(u.getUsername());
            if (i > 0) sb.append(",");
            sb.append("{\"username\":\"").append(JsonUtil.escape(u.getUsername())).append("\",")
              .append("\"fullName\":\"").append(JsonUtil.escape(u.getFullName())).append("\",")
              .append("\"role\":\"").append(JsonUtil.escape(u.getRole())).append("\",")
              .append("\"department\":\"").append(JsonUtil.escape(
                  u.getDepartment() == null || u.getDepartment().isEmpty()
                      ? "Chưa phân phòng" : u.getDepartment())).append("\",")
              .append("\"days\":").append(a == null ? 0 : a.days).append(",")
              .append("\"completed\":").append(a == null ? 0 : a.completed).append(",")
              .append("\"working\":").append(a == null ? 0 : a.working).append(",")
              .append("\"late\":").append(a == null ? 0 : a.late).append(",")
              .append("\"totalMinutes\":").append(a == null ? 0 : a.minutes).append(",")
              .append("\"lastDate\":").append(nullable(a == null ? null : a.lastDate)).append(",")
              .append("\"todayStatus\":\"").append(a == null ? "NOT_CHECKED_IN" : a.todayStatus).append("\"}");
        }
        sb.append("],");

        // daily
        sb.append("\"daily\":[");
        int qi = 0;
        for (Map.Entry<String, Agg> e : byDate.entrySet()) {
            Agg a = e.getValue();
            if (qi > 0) sb.append(",");
            sb.append("{\"date\":\"").append(JsonUtil.escape(e.getKey())).append("\",")
              .append("\"records\":").append(a.days).append(",")
              .append("\"completed\":").append(a.completed).append(",")
              .append("\"late\":").append(a.late).append(",")
              .append("\"totalMinutes\":").append(a.minutes).append("}");
            qi++;
        }
        sb.append("]");

        sb.append("}");
        return new HttpResponseBuilder().status(200).json(sb.toString());
    }

    private static String trimToNull(String v) {
        if (v == null) return null;
        String s = v.trim();
        return s.isEmpty() ? null : s;
    }
}
