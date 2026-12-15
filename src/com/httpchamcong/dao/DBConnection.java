package com.httpchamcong.dao;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;

/**
 * Kết nối MySQL.
 *
 * Có thể cấu hình bằng system property hoặc biến môi trường:
 *   -Dchamcong.db.url=jdbc:mysql://localhost:3306/chamcong_db
 *   -Dchamcong.db.user=root
 *   -Dchamcong.db.password=
 *
 * Nếu không cấu hình, tự thử XAMPP port 3307 trước, sau đó 3306.
 *
 * QUAN TRỌNG — mô hình bật/tắt server thủ công:
 *   - Khi server OFF: DBConnection chưa initialize, mọi getConnection() đều bị chặn
 *     bằng SQLException. Không có truy vấn DB nào chạy khi server chưa bật.
 *   - HttpSocketServer.start() gọi initialize() trước khi mở ServerSocket.
 *   - HttpSocketServer.stop() gọi shutdown() sau khi đóng ServerSocket.
 */
public class DBConnection {

    private static final String PARAMS =
        "?useUnicode=true"
        + "&characterEncoding=UTF-8"
        + "&serverTimezone=Asia/Ho_Chi_Minh"
        + "&useSSL=false"
        + "&allowPublicKeyRetrieval=true"
        + "&connectTimeout=3000"
        + "&socketTimeout=10000";

    private static final String[] DEFAULT_URLS = {
        "jdbc:mysql://localhost:3307/chamcong_db" + PARAMS,
        "jdbc:mysql://localhost:3306/chamcong_db" + PARAMS
    };

    private static final String USER = getConfig("chamcong.db.user", "CHAMCONG_DB_USER", "root");
    private static final String PASSWORD = getConfig("chamcong.db.password", "CHAMCONG_DB_PASSWORD", "");

    private static volatile String workingUrl = null;
    private static volatile boolean initialized = false;

    static {
        try {
            Class.forName("com.mysql.cj.jdbc.Driver");
        } catch (ClassNotFoundException e) {
            System.err.println("❌ Không tìm thấy MySQL Driver!");
            e.printStackTrace();
        }
    }

    private static String getConfig(String prop, String env, String defaultValue) {
        String v = System.getProperty(prop);
        if (v == null || v.isEmpty()) v = System.getenv(env);
        return (v == null) ? defaultValue : v;
    }

    /**
     * Mở kết nối MySQL thật. Chỉ được gọi sau khi server đã BẬT.
     */
    public static Connection getConnection() throws SQLException {
        if (!initialized) {
            throw new SQLException(
                "Database chua duoc khoi tao. Hay BAT SERVER truoc khi truy van du lieu.");
        }
        return openConnection();
    }

    /**
     * Kiểm tra kết nối MySQL và bật cờ cho phép DAO truy vấn.
     * Được gọi trong HttpSocketServer.start() — tức là chỉ khi người dùng bấm BẬT SERVER.
     */
    public static synchronized void initialize() throws SQLException {
        if (initialized) {
            // Đã bật: kiểm tra nhanh để phát hiện DB bị tắt giữa chừng.
            try (Connection ignored = openConnection()) {
                return;
            } catch (SQLException e) {
                initialized = false;
                throw e;
            }
        }

        try (Connection conn = openConnection()) {
            if (conn == null || !conn.isValid(3)) {
                throw new SQLException("Khong the ket noi MySQL");
            }
        }
        initialized = true;
    }

    /** Đóng trạng thái DB khi TẮT SERVER; các DAO sẽ không thể truy vấn nữa. */
    public static synchronized void shutdown() {
        initialized = false;
        // Không xóa workingUrl để lần bật sau kiểm tra lại đúng instance vừa dùng.
    }

    public static boolean isInitialized() {
        return initialized;
    }

    public static String getWorkingUrl() {
        return workingUrl;
    }

    private static Connection openConnection() throws SQLException {
        String customUrl = getConfig("chamcong.db.url", "CHAMCONG_DB_URL", null);
        if (customUrl != null && !customUrl.isEmpty()) {
            return DriverManager.getConnection(customUrl, USER, PASSWORD);
        }

        String cached = workingUrl;
        if (cached != null) {
            try {
                return DriverManager.getConnection(cached, USER, PASSWORD);
            } catch (SQLException e) {
                workingUrl = null; // thử lại các URL mặc định
            }
        }

        SQLException last = null;
        for (String url : DEFAULT_URLS) {
            try {
                Connection conn = DriverManager.getConnection(url, USER, PASSWORD);
                workingUrl = url;
                return conn;
            } catch (SQLException e) {
                last = e;
            }
        }

        throw last != null ? last : new SQLException("Không thể kết nối MySQL");
    }

    public static void main(String[] args) {
        System.out.println("===========================================");
        System.out.println("  TEST KẾT NỐI MYSQL");
        System.out.println("===========================================");
        System.out.println("User: " + USER);
        System.out.println("Thử lần lượt: 3307 → 3306 (hoặc chamcong.db.url)");
        System.out.println();

        try {
            initialize();
        } catch (SQLException e) {
            System.err.println("❌ Lỗi: " + e.getMessage());
            System.err.println("   Kiểm tra XAMPP đã Start MySQL chưa, và đã import database/chamcong_db.sql chưa.");
            return;
        }

        try (Connection conn = getConnection()) {
            System.out.println("✅ Kết nối MySQL thành công!");
            System.out.println("   URL:      " + workingUrl);
            System.out.println("   Database: " + conn.getCatalog());
            System.out.println("   Driver:   " + conn.getMetaData().getDriverName());
            System.out.println("   Version:  " + conn.getMetaData().getDatabaseProductVersion());
        } catch (SQLException e) {
            System.err.println("❌ Lỗi: " + e.getMessage());
        } finally {
            shutdown();
        }
    }
}
