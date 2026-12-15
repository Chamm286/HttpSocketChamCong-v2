package com.httpchamcong.server;

import com.httpchamcong.dao.DBConnection;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.sql.SQLException;
import java.util.Enumeration;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * HTTP Server — có thể start/stop, không blocking main.
 * UI gọi start() / stop().
 *
 * Mô hình bật/tắt thủ công:
 *   - constructor KHÔNG mở ServerSocket, KHÔNG kết nối DB.
 *   - start(): mở DB trước, sau đó mới bind ServerSocket + accept loop.
 *   - stop(): đóng ServerSocket, đóng các socket đang hoạt động, đóng DB.
 */
public class HttpSocketServer {

    public static final int PORT = 2020;

    /** 50 luồng để keep-alive không làm cạn pool khi nhiều client cùng mở kết nối. */
    public static final int POOL_SIZE = 50;

    private ServerSocket serverSocket;
    private ExecutorService pool;
    private volatile boolean running = false;
    private Thread acceptThread;
    private final Router router = new Router();

    /** Các socket đang mở, để stop() đóng dứt khoát cả kết nối keep-alive. */
    private final Set<Socket> activeSockets = ConcurrentHashMap.newKeySet();

    /** Callback để UI cập nhật log */
    public interface LogListener {
        void onLog(String message);
    }

    private LogListener logListener;

    public void setLogListener(LogListener listener) {
        this.logListener = listener;
    }

    private void log(String msg) {
        System.out.println(msg);
        if (logListener != null) logListener.onLog(msg);
    }

    /**
     * Khởi động server — chạy accept loop trong thread riêng.
     * Chỉ khi hàm này chạy thì MySQL mới được kết nối và ServerSocket mới được tạo.
     */
    public synchronized void start() throws IOException {
        if (running) return;

        // 1) Kết nối MySQL thật trước. Nếu DB lỗi thì không mở cổng TCP.
        try {
            DBConnection.initialize();
            log("[DB] Connected: " + DBConnection.getWorkingUrl());
        } catch (SQLException e) {
            throw new IOException("Khong the ket noi MySQL: " + e.getMessage(), e);
        }

        // 2) Bind ServerSocket TCP.
        try {
            try {
                serverSocket = new ServerSocket();
                serverSocket.bind(new InetSocketAddress(InetAddress.getByName("::"), PORT), 50);
            } catch (Exception ipv6Error) {
                if (serverSocket != null) {
                    try { serverSocket.close(); } catch (IOException ignored) {}
                }
                serverSocket = new ServerSocket(PORT, 50, InetAddress.getByName("0.0.0.0"));
            }
        } catch (IOException bindError) {
            DBConnection.shutdown();
            throw bindError;
        }

        pool = Executors.newFixedThreadPool(POOL_SIZE);
        activeSockets.clear();
        running = true;
        ServerStats.serverStarted();

        acceptThread = new Thread(this::acceptLoop, "HttpServer-Accept");
        acceptThread.setDaemon(true);
        acceptThread.start();

        log("[SERVER] Started on port " + PORT + " with " + POOL_SIZE + " threads");
        logNetworkAddresses();
    }

    private void logNetworkAddresses() {
        log("[NETWORK] Listening on all interfaces (IPv4/IPv6). Reachable addresses:");
        try {
            Enumeration<NetworkInterface> nis = NetworkInterface.getNetworkInterfaces();
            while (nis.hasMoreElements()) {
                NetworkInterface ni = nis.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                Enumeration<InetAddress> addrs = ni.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress addr = addrs.nextElement();
                    log("  " + ni.getDisplayName() + " -> " + addr.getHostAddress());
                }
            }
        } catch (Exception e) {
            log("[NETWORK] Cannot enumerate interfaces: " + e.getMessage());
        }
        log("  Localhost: 127.0.0.1 / ::1");
        log("[WEB] http://localhost:" + PORT + "/  (web root: " + StaticFileHandler.describeRoot() + ")");
    }

    /** Vòng lặp chấp nhận client */
    private void acceptLoop() {
        while (running) {
            Socket client = null;
            try {
                client = serverSocket.accept();
                activeSockets.add(client);
                ServerStats.clientConnected();
                pool.execute(new ClientHandler(client, router, this));
            } catch (IOException e) {
                if (running) log("[ERROR] Accept: " + e.getMessage());
                if (client != null) {
                    activeSockets.remove(client);
                    try { client.close(); } catch (IOException ignored) {}
                }
            } catch (RuntimeException rejected) {
                if (client != null) {
                    activeSockets.remove(client);
                    try { client.close(); } catch (IOException ignored) {}
                }
                if (running) log("[ERROR] Cannot dispatch client: " + rejected.getMessage());
            }
        }
    }

    /** ClientHandler gọi khi kết thúc để giải phóng socket khỏi danh sách. */
    void unregisterSocket(Socket socket) {
        activeSockets.remove(socket);
    }

    /** Dừng server: đóng cổng TCP, đóng client, đóng DB. */
    public synchronized void stop() {
        if (!running && !DBConnection.isInitialized()) return;
        running = false;

        try {
            if (serverSocket != null && !serverSocket.isClosed())
                serverSocket.close();
        } catch (IOException e) {
            log("[WARN] Dong ServerSocket: " + e.getMessage());
        }

        // Đóng các kết nối keep-alive đang mở để thread không bị treo.
        for (Socket s : activeSockets) {
            try { s.close(); } catch (IOException ignored) {}
        }
        activeSockets.clear();

        if (pool != null) {
            pool.shutdownNow();
            try {
                pool.awaitTermination(2, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }

        // Sau khi không còn request nào chạy, đóng trạng thái DB.
        DBConnection.shutdown();
        log("[DB] Disconnected");
        log("[SERVER] Stopped");
    }

    public boolean isRunning() { return running; }

    /** Log từ bên ngoài (ClientHandler gọi) */
    public void logExternal(String msg) { log(msg); }

    /**
     * Chạy server không giao diện (headless) — dùng để test hoặc chạy trên máy chủ.
     * Chạy: java com.httpchamcong.server.HttpSocketServer
     */
    public static void main(String[] args) throws Exception {
        HttpSocketServer server = new HttpSocketServer();
        server.start();

        Runtime.getRuntime().addShutdownHook(new Thread(server::stop, "HttpServer-Shutdown"));

        System.out.println("[SERVER] Headless mode — nhan Ctrl+C de dung.");
        new java.util.concurrent.CountDownLatch(1).await();
    }
}
