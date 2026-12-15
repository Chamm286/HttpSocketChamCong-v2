package com.httpchamcong.server.controller;

import com.httpchamcong.dao.UserDAO;
import com.httpchamcong.model.User;
import com.httpchamcong.server.HttpRequestParser;
import com.httpchamcong.server.HttpResponseBuilder;
import com.httpchamcong.util.JsonUtil;
import com.httpchamcong.util.SessionManager;
import com.httpchamcong.util.ValidationUtil;

public class UserController {

    /**
     * POST /api/register — Đăng ký tài khoản nhân viên.
     *
     * Body: {"username","password","fullName","email","role"(tùy chọn)}
     * - role mặc định EMPLOYEE; KHÔNG cho tự đăng ký ADMIN.
     * - Mật khẩu được băm PBKDF2 trước khi ghi MySQL.
     * - 201 Created / 400 Bad Request / 409 Conflict.
     */
    public HttpResponseBuilder register(HttpRequestParser req) {
        String username = trim(JsonUtil.getString(req.getBody(), "username"));
        String password = JsonUtil.getString(req.getBody(), "password");
        String fullName = trim(JsonUtil.getString(req.getBody(), "fullName"));
        String email = trim(JsonUtil.getString(req.getBody(), "email"));
        String requestedRole = trim(JsonUtil.getString(req.getBody(), "role"));

        if (username == null || username.isEmpty()
                || password == null || password.isEmpty()
                || fullName == null || fullName.isEmpty()
                || email == null || email.isEmpty()) {
            return badRequest("Thieu username, password, fullName hoac email");
        }

        if (!ValidationUtil.isValidUsername(username)) {
            return badRequest("Username phai 3-32 ky tu, chi gom chu, so, dau cham, gach duoi, gach ngang");
        }
        if (!ValidationUtil.isValidPassword(password)) {
            return badRequest("Mat khau phai tu 6 den 128 ky tu");
        }
        if (fullName.length() > 100) {
            return badRequest("Ho ten toi da 100 ky tu");
        }
        if (!ValidationUtil.isValidEmail(email)) {
            return badRequest("Email khong dung dinh dang");
        }
        if (requestedRole != null && "ADMIN".equalsIgnoreCase(requestedRole)) {
            return badRequest("Khong duoc tu dang ky tai khoan ADMIN");
        }

        if (UserDAO.findByUsername(username) != null) {
            return conflict("Username da ton tai");
        }
        if (UserDAO.findByEmail(email) != null) {
            return conflict("Email da duoc su dung");
        }

        // Mọi tài khoản tự đăng ký đều là nhân viên; role do client gửi lên bị bỏ qua.
        User u = new User(username, password, fullName, "EMPLOYEE",
            "", "", "", email);

        long userId = UserDAO.insertReturningId(u);
        if (userId <= 0) {
            // Có thể có request đồng thời vừa chèn cùng username/email.
            if (UserDAO.findByUsername(username) != null)
                return conflict("Username da ton tai");
            if (UserDAO.findByEmail(email) != null)
                return conflict("Email da duoc su dung");
            return new HttpResponseBuilder().status(500)
                .json("{\"error\":\"Khong the tao tai khoan\"}");
        }

        return new HttpResponseBuilder()
            .status(201)
            .header("Cache-Control", "no-store")
            .json("{\"message\":\"Dang ky thanh cong\",\"userId\":" + userId + "}");
    }

    /** POST /api/change-password */
    public HttpResponseBuilder changePassword(HttpRequestParser req) {
        String token = req.getBearerToken();
        User u = SessionManager.getUser(token);
        if (u == null)
            return new HttpResponseBuilder().status(401)
                .header("WWW-Authenticate", "Bearer")
                .json("{\"error\":\"Chua dang nhap\"}");

        String oldPass = JsonUtil.getString(req.getBody(), "oldPassword");
        String newPass = JsonUtil.getString(req.getBody(), "newPassword");

        if (oldPass == null || newPass == null)
            return badRequest("Thieu oldPassword hoac newPassword");

        if (!ValidationUtil.isValidPassword(newPass))
            return badRequest("Mat khau moi phai tu 6 den 128 ky tu");

        // Verify password cũ
        User check = UserDAO.findUser(u.getUsername(), oldPass);
        if (check == null)
            return badRequest("Mat khau cu sai");

        boolean ok = UserDAO.updatePassword(u.getUsername(), newPass);
        if (!ok)
            return new HttpResponseBuilder().status(500)
                .json("{\"error\":\"Khong the doi mat khau\"}");

        return new HttpResponseBuilder().status(200)
            .json("{\"msg\":\"Doi mat khau thanh cong\"}");
    }

    /** GET /api/profile — Lấy thông tin user. */
    public HttpResponseBuilder profile(HttpRequestParser req) {
        String token = req.getBearerToken();
        User u = SessionManager.getUser(token);
        if (u == null)
            return new HttpResponseBuilder().status(401)
                .header("WWW-Authenticate", "Bearer")
                .json("{\"error\":\"Chua dang nhap\"}");
        return new HttpResponseBuilder().status(200).json(u.toJson());
    }

    private static HttpResponseBuilder badRequest(String message) {
        return new HttpResponseBuilder().status(400)
            .json("{\"error\":\"" + JsonUtil.escape(message) + "\"}");
    }

    private static HttpResponseBuilder conflict(String message) {
        return new HttpResponseBuilder().status(409)
            .json("{\"error\":\"" + JsonUtil.escape(message) + "\"}");
    }

    private static String trim(String value) {
        return value == null ? null : value.trim();
    }
}
