package com.httpchamcong.util;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.regex.Pattern;

/** Các hàm kiểm tra dữ liệu đầu vào dùng chung cho controller. */
public final class ValidationUtil {

    private static final Pattern USERNAME =
        Pattern.compile("^[A-Za-z0-9_.-]{3,32}$");
    private static final Pattern EMAIL =
        Pattern.compile("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$");

    private ValidationUtil() {}

    /** Kiểm tra chuỗi ngày theo định dạng ISO yyyy-MM-dd. */
    public static boolean isIsoDate(String value) {
        if (value == null || value.isBlank()) return false;
        try {
            LocalDate.parse(value);
            return true;
        } catch (DateTimeParseException e) {
            return false;
        }
    }

    /** Chỉ cho phép các vai trò có trong database. */
    public static boolean isValidRole(String role) {
        return "ADMIN".equals(role) || "USER".equals(role) || "EMPLOYEE".equals(role);
    }

    /** Username: 3-32 ký tự, chữ/số/_.- (không khoảng trắng, không ký tự đặc biệt). */
    public static boolean isValidUsername(String username) {
        return username != null && USERNAME.matcher(username).matches();
    }

    /** Email đúng định dạng cơ bản. */
    public static boolean isValidEmail(String email) {
        return email != null && email.length() <= 120 && EMAIL.matcher(email).matches();
    }

    /** Mật khẩu tối thiểu 6 ký tự, tối đa 128 ký tự. */
    public static boolean isValidPassword(String password) {
        return password != null && password.length() >= 6 && password.length() <= 128;
    }

    /** Trạng thái đơn nghỉ chỉ được phép duyệt hoặc từ chối. */
    public static boolean isValidLeaveStatus(String status) {
        return "APPROVED".equals(status) || "REJECTED".equals(status);
    }
}
