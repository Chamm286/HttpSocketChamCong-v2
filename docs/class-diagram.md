# Biểu đồ lớp (Class Diagram) — HttpSocketChamCong

Trích xuất trực tiếp từ 39 file `.java` trong `src/com/httpchamcong/` (client, server, server/controller, dao, model, util).
Chỉ gồm thành phần có thật trong mã nguồn: **thuộc tính private** + **phương thức public**.

---

## 1. CLIENT NODE

```mermaid
classDiagram
    direction TB

    class ClientApp {
        <<Application>>
        -http: SocketHttpClient
        -primaryStage: Stage
        -fullName: String
        -role: String
        -username: String
        -contentArea: VBox
        -pageTitle: Label
        -pageSubtitle: Label
        -clockLabel: Label
        -activeBtn: Button
        -attendanceBtn: Button
        -attendanceTicker: Timeline
        -userField: TextField
        -passField: PasswordField
        -loginError: Label
        -currentPage: int
        -pageLimit: int
        +start(Stage stage) void
        +main(String[] args) void$
    }

    class SocketHttpClient {
        -HOST: String$
        -PORT: int$
        -CONNECT_TIMEOUT_MS: int$
        -READ_TIMEOUT_MS: int$
        -token: String
        +setToken(String t) void
        +getToken() String
        +getServerInfo() String$
        +getBaseUrl() String$
        +get(String path) String
        +post(String path, String jsonBody) String
        +delete(String path) String
    }

    class TodayStatus {
        <<private static>>
        ~date: String
        ~checkIn: String
        ~checkOut: String
        ~status: String
        ~serverTime: String
        ~error: String
        ~workedMinutes: int
        ~isWorking() boolean
        ~isCompleted() boolean
        ~isNotCheckedIn() boolean
    }

    class LeaveRow {
        +id: int
        +startDate: String
        +endDate: String
        +reason: String
        +status: String
        +LeaveRow(int id, String s, String e, String r, String st)
    }

    class ShiftRow {
        +id: int
        +shiftDate: String
        +shiftType: String
        +note: String
        +ShiftRow(int id, String date, String type, String note)
    }

    class NoteRow {
        +id: int
        +username: String
        +fullName: String
        +noteDate: String
        +content: String
        +plan: String
        +createdAt: String
        +NoteRow(int id, String u, String f, String d, String c, String p, String ca)
    }

    class ShiftAdminRow {
        +id: int
        +username: String
        +fullName: String
        +shiftDate: String
        +shiftType: String
        +note: String
        +ShiftAdminRow(int id, String u, String f, String d, String t, String n)
    }

    class UserRow {
        +username: String
        +fullName: String
        +role: String
        +UserRow(String u, String f, String r)
    }

    class HistRow {
        +date: String
        +in: String
        +out: String
        +total: String
        +status: String
        +HistRow(String d, String i, String o, String t, String s)
    }

    class AdminRow {
        +username: String
        +fullName: String
        +date: String
        +in: String
        +out: String
        +total: String
        +status: String
        +AdminRow(String u, String f, String d, String i, String o, String t, String s)
    }

    ClientApp --> SocketHttpClient : http (HTTP/1.1 over TCP Socket)
    ClientApp *-- TodayStatus
    ClientApp *-- LeaveRow
    ClientApp *-- ShiftRow
    ClientApp *-- NoteRow
    ClientApp *-- ShiftAdminRow
    ClientApp *-- UserRow
    ClientApp *-- HistRow
    ClientApp *-- AdminRow

    note for ClientApp "Palette: 18 hằng số private static final String (C_BG, C_CARD, C_CARD2, C_BORDER, C_TEXT, C_TEXT2, C_MUTED, C_INPUT_BG, C_PROMPT, C_ACCENT, C_ACCENT2, C_GREEN, C_ORANGE, C_BLUE, C_SKY, C_RED, C_TEAL, C_AMBER)"
```

---

## 2. SERVER NODE

```mermaid
classDiagram
    direction TB

    %% ================= SERVER CORE =================
    class HttpSocketServer {
        +PORT: int$
        +POOL_SIZE: int$
        -serverSocket: ServerSocket
        -pool: ExecutorService
        -running: boolean
        -acceptThread: Thread
        -router: Router
        -logListener: LogListener
        +start() void
        +stop() void
        +isRunning() boolean
        +setLogListener(LogListener listener) void
        +logExternal(String msg) void
        +main(String[] args) void$
    }

    class LogListener {
        <<interface>>
        +onLog(String message) void
    }

    class ClientHandler {
        <<Runnable>>
        -IDLE_TIMEOUT_MS: int$
        -MAX_REQUESTS_PER_CONNECTION: int$
        -socket: Socket
        -router: Router
        -server: HttpSocketServer
        +ClientHandler(Socket socket, Router router, HttpSocketServer server)
        +run() void
    }

    class Router {
        -auth: AuthController
        -chamCong: ChamCongController
        -admin: AdminController
        -userCtrl: UserController
        -leaveCtrl: LeaveController
        -workShiftCtrl: WorkShiftController
        -noteCtrl: NoteController
        -fileCtrl: FileController
        -dashboardCtrl: DashboardController
        -faceCtrl: FaceController
        +handle(HttpRequestParser req) HttpResponseBuilder
    }

    class HttpRequestParser {
        -MAX_HEADER_BYTES: int$
        -MAX_BODY_BYTES: int$
        -TOKEN: Pattern$
        -method: String
        -path: String
        -version: String
        -headers: Map~String,String~
        -params: Map~String,String~
        -body: String
        -rawHead: String
        -keepAlive: boolean
        +parse(InputStream in) HttpRequestParser$
        +getMethod() String
        +getPath() String
        +getVersion() String
        +getHeaders() Map~String,String~
        +getParams() Map~String,String~
        +getBody() String
        +isKeepAlive() boolean
        +getHeader(String name) String
        +getBearerToken() String
        +getRawRequestHead() String
        +getRawRequest() String
        +getRawRequestRedacted() String
        +toString() String
    }

    class HttpParseException {
        <<IOException>>
        -statusCode: int
        +HttpParseException(int statusCode, String message)
        +getStatusCode() int
    }

    class HttpResponseBuilder {
        -HTTP_DATE: DateTimeFormatter$
        -statusCode: int
        -statusText: String
        -headers: Map~String,String~
        -body: String
        -rawBody: byte[]
        +status(int code) HttpResponseBuilder
        +header(String k, String v) HttpResponseBuilder
        +removeHeader(String k) HttpResponseBuilder
        +connection(boolean keepAlive) HttpResponseBuilder
        +body(String b) HttpResponseBuilder
        +bodyBytes(byte[] b, String contentType) HttpResponseBuilder
        +json(String b) HttpResponseBuilder
        +getBodyBytes() byte[]
        +getBodyLength() int
        +getHeaders() Map~String,String~
        +writeTo(OutputStream out) void
        +writeTo(OutputStream out, boolean head) void
        +getStatusCode() int
        +getStatusText() String
        +getBody() String
    }

    class StaticFileHandler {
        -MIME: Map~String,String~$
        -webRoot: Path$
        +serve(String path, String method) HttpResponseBuilder$
        +describeRoot() String$
    }

    class ServerStats {
        -activeClients: AtomicInteger$
        -totalClients: AtomicInteger$
        -totalRequests: AtomicLong$
        -totalBytes: AtomicLong$
        -totalDuration: AtomicLong$
        -startTime: long$
        -methodCounts: Map~String,AtomicInteger~$
        -statusCounts: int[]$
        -recentRequests: List~RequestInfo~$
        -MAX_RECENT: int$
        -jsonTraces: List~JsonTrace~$
        -jsonTraceSeq: AtomicLong$
        -MAX_JSON_TRACES: int$
        -requestTimestamps: List~Long~$
        +serverStarted() void$
        +clientConnected() void$
        +clientDisconnected() void$
        +requestHandled() void$
        +recordRequest(String method, String path, int status, long duration, int bytes, String clientIp) void$
        +getRequestsInLastNSeconds(int n) int$
        +getRecentRequests() List~RequestInfo~$
        +recordJsonResponse(String method, String path, int status, String body) void$
        +getJsonTraces() List~JsonTrace~$
        +clearJsonTraces() void$
        +getStatusCount(int idx) int$
        +getMethodCount(String method) int$
        +getTotalBytes() long$
        +getAvgLatency() double$
        +getActiveClients() int$
        +getTotalClients() int$
        +getTotalRequests() long$
        +getUptime() String$
    }

    class RequestInfo {
        +time: String
        +method: String
        +path: String
        +status: int
        +duration: long
        +bytes: int
        +clientIp: String
        +RequestInfo(String time, String method, String path, int status, long duration, int bytes, String clientIp)
    }

    class JsonTrace {
        +id: long
        +time: String
        +method: String
        +path: String
        +status: int
        +body: String
        +JsonTrace(long id, String time, String method, String path, int status, String body)
    }

    class ClientManager {
        -clients: Map~String,ClientInfo~$
        -TIMEOUT_SECONDS: int$
        +addOrUpdate(String username, String ip, int port) void$
        +setOffline(String username) void$
        +getAll() Map~String,ClientInfo~$
        +getOnlineCount() int$
        +clear() void$
    }

    class ClientInfo {
        -username: String
        -ip: String
        -port: int
        -loginTime: LocalDateTime
        -lastActivity: LocalDateTime
        -requestCount: int
        -status: String
        +ClientInfo(String username, String ip, int port)
        +getUsername() String
        +getIp() String
        +getPort() int
        +getRequestCount() int
        +getStatus() String
        +getLoginTimeStr() String
        +getLastActivityStr() String
    }

    class FaceAuthStore {
        +TTL_MS: long$
        +LIVENESS_MIN: double$
        +DETECTION_MIN: double$
        -challenges: Map~String,Challenge~$
        -tokens: Map~String,Proof~$
        -desktopSessions: Map~String,DesktopSession~$
        +createChallenge(String username, String action) Challenge$
        +consumeChallenge(String id, String username, String action) Challenge$
        +issueFaceToken(String username, String action, double score, double liveness, String image) String$
        +consumeToken(String username, String action, String token) Proof$
        +createDesktopSession(String username, String action) DesktopSession$
        +getDesktopSession(String id) DesktopSession$
        +errorDesktopSession(String id, String message) void$
        +completeDesktopSession(String id, String faceToken, double score, double distance, String message) void$
    }

    class Challenge {
        +id: String
        +username: String
        +action: String
        +createdAt: long
    }

    class Proof {
        +username: String
        +action: String
        +score: double
        +liveness: double
        +image: String
        +createdAt: long
    }

    class DesktopSession {
        +id: String
        +username: String
        +action: String
        +challengeId: String
        +createdAt: long
        +status: String
        +message: String
        +score: double
        +distance: double
        +faceToken: String
    }

    class FaceRecognitionService {
        +MATCH_THRESHOLD: double$
        +DESCRIPTOR_SIZE: int$
        +verifyOrEnroll(String username, double[] descriptor, double liveness, String imageData) Result$
        +validDescriptor(double[] descriptor) boolean$
    }

    class Result {
        +verified: boolean
        +enrolled: boolean
        +matched: boolean
        +distance: double
        +score: double
        +message: String
        +Result(boolean verified, boolean enrolled, boolean matched, double distance, double score, String message)
        +fail(String message) Result$
    }

    class ServerApp {
        <<Application>>
        -statusBadge: Label
        -activeClientsVal: Label
        -totalClientsVal: Label
        -totalRequestsVal: Label
        -uptimeVal: Label
        -serverIpLabel: Label
        -logArea: TextArea
        -startBtn: Button
        -stopBtn: Button
        -liveJsonArea: TextArea
        -liveJsonMeta: Label
        -liveJsonAutoScroll: CheckBox
        -lastLiveJsonId: long
        -clientTable: TableView~ClientInfo~
        -clientList: ObservableList~ClientInfo~
        -requestLogs: ObservableList~RequestLog~
        -requestTable: TableView~RequestLog~
        -requestChart: LineChart~String,Number~
        -requestSeries: XYChart.Series~String,Number~
        -statusPieChart: PieChart
        -methodGetVal: Label
        -methodPostVal: Label
        -methodDeleteVal: Label
        -methodPutVal: Label
        -methodPatchVal: Label
        -reqPerSecVal: Label
        -dataTransferVal: Label
        -avgLatencyVal: Label
        -clientsOnlineVal: Label
        -keepAliveCheck: CheckBox
        -gzipCheck: CheckBox
        -corsCheck: CheckBox
        -rateLimitCheck: CheckBox
        -rawRequestArea: TextArea
        -rawResponseArea: TextArea
        -testerMethodBox: ComboBox~String~
        -testerPathField: TextField
        -testerBodyArea: TextArea
        -previousOnline: Set~String~
        -isDarkMode: boolean
        +start(Stage stage) void
        +main(String[] args) void$
    }

    class RequestLog {
        +time: String
        +method: String
        +path: String
        +status: String
        +duration: String
        +bytes: String
        +clientIp: String
        +RequestLog(String time, String method, String path, String status, String duration, String bytes, String clientIp)
    }

    %% ================= CONTROLLERS =================
    class AuthController {
        +login(HttpRequestParser req) HttpResponseBuilder
    }

    class ChamCongController {
        -TIME_FMT: DateTimeFormatter$
        +today(HttpRequestParser req) HttpResponseBuilder
        +checkIn(HttpRequestParser req) HttpResponseBuilder
        +checkOut(HttpRequestParser req) HttpResponseBuilder
        +history(HttpRequestParser req) HttpResponseBuilder
        +exportCsv(HttpRequestParser req) HttpResponseBuilder
    }

    class AdminController {
        +getAll(HttpRequestParser req) HttpResponseBuilder
        +listUsers(HttpRequestParser req) HttpResponseBuilder
        +addUser(HttpRequestParser req) HttpResponseBuilder
        +updateUser(HttpRequestParser req) HttpResponseBuilder
        +deleteUser(HttpRequestParser req) HttpResponseBuilder
        +patchUser(HttpRequestParser req, String username) HttpResponseBuilder
        +deleteUserByPath(HttpRequestParser req, String username) HttpResponseBuilder
        +monitor(HttpRequestParser req) HttpResponseBuilder
    }

    class UserController {
        +register(HttpRequestParser req) HttpResponseBuilder
        +changePassword(HttpRequestParser req) HttpResponseBuilder
        +profile(HttpRequestParser req) HttpResponseBuilder
    }

    class LeaveController {
        +request(HttpRequestParser req) HttpResponseBuilder
        +list(HttpRequestParser req) HttpResponseBuilder
        +all(HttpRequestParser req) HttpResponseBuilder
        +updateStatus(HttpRequestParser req) HttpResponseBuilder
        +getById(HttpRequestParser req, String idStr) HttpResponseBuilder
        +delete(HttpRequestParser req, String idStr) HttpResponseBuilder
    }

    class WorkShiftController {
        +register(HttpRequestParser req) HttpResponseBuilder
        +list(HttpRequestParser req) HttpResponseBuilder
        +delete(HttpRequestParser req, String idStr) HttpResponseBuilder
    }

    class NoteController {
        +save(HttpRequestParser req) HttpResponseBuilder
        +listMy(HttpRequestParser req) HttpResponseBuilder
        +today(HttpRequestParser req) HttpResponseBuilder
        +listAll(HttpRequestParser req) HttpResponseBuilder
        +delete(HttpRequestParser req, String idStr) HttpResponseBuilder
    }

    class FileController {
        +download(HttpRequestParser req, String fileName) HttpResponseBuilder
    }

    class DashboardController {
        -TIME_FMT: DateTimeFormatter$
        +stats(HttpRequestParser req) HttpResponseBuilder
    }

    class FaceController {
        +status(HttpRequestParser req) HttpResponseBuilder
        +challenge(HttpRequestParser req) HttpResponseBuilder
        +verify(HttpRequestParser req) HttpResponseBuilder
        +reset(HttpRequestParser req) HttpResponseBuilder
        +desktopStart(HttpRequestParser req) HttpResponseBuilder
        +desktopContext(HttpRequestParser req) HttpResponseBuilder
        +desktopVerify(HttpRequestParser req) HttpResponseBuilder
        +desktopResult(HttpRequestParser req) HttpResponseBuilder
    }

    %% ================= DAO =================
    class DBConnection {
        -PARAMS: String$
        -DEFAULT_URLS: String[]$
        -USER: String$
        -PASSWORD: String$
        -workingUrl: String$
        +getConnection() Connection$
        +main(String[] args) void$
    }

    class UserDAO {
        +findUser(String username, String password) User$
        +findByUsername(String username) User$
        +loadAll() List~User~$
        +insert(User u) boolean$
        +updatePassword(String username, String newPassword) boolean$
        +update(User u) boolean$
        +delete(String username) boolean$
    }

    class ChamCongDAO {
        +loadAll() List~ChamCong~$
        +findByUser(String username) List~ChamCong~$
        +findToday(String username) ChamCong$
        +checkIn(String username, String time) boolean$
        +checkIn(String username, String time, Double lat, Double lng, boolean faceVerified, String note) boolean$
        +checkIn(String username, String time, Double lat, Double lng, boolean faceVerified, Double faceScore, Double liveness, String note) boolean$
        +checkOut(String username, String time) boolean$
        +checkOut(String username, String time, boolean faceVerified, Double faceScore, Double liveness) boolean$
        +count() int$
        +main(String[] args) void$
    }

    class LeaveDAO {
        +insert(LeaveRequest lr) boolean$
        +findByUser(String username) List~LeaveRequest~$
        +loadAll() List~LeaveRequest~$
        +updateStatus(int id, String status) boolean$
        +findById(int id) LeaveRequest$
        +deleteById(int id) boolean$
    }

    class WorkShiftDAO {
        +insert(WorkShift ws) boolean$
        +exists(String username, String date, String shiftType) boolean$
        +findByUser(String username) List~WorkShift~$
        +loadAll() List~WorkShift~$
        +findById(int id) WorkShift$
        +deleteById(int id) boolean$
    }

    class WorkNoteDAO {
        +saveOrUpdate(WorkNote note) boolean$
        +findByUserAndDate(String username, String date) WorkNote$
        +findByUser(String username) List~WorkNote~$
        +loadAll() List~WorkNote~$
        +findById(int id) WorkNote$
        +deleteById(int id) boolean$
    }

    class FaceProfileDAO {
        +find(String username) FaceProfile$
        +save(String username, double[] descriptor, String imageData, double livenessScore) boolean$
        +touchVerified(String username) boolean$
        +delete(String username) boolean$
    }

    %% ================= MODEL =================
    class User {
        -username: String
        -password: String
        -fullName: String
        -role: String
        -department: String
        -phone: String
        -avatarUrl: String
        +User(String username, String password, String fullName, String role)
        +User(String username, String password, String fullName, String role, String department, String phone, String avatarUrl)
        +getUsername() String
        +getPassword() String
        +getFullName() String
        +getRole() String
        +getDepartment() String
        +getPhone() String
        +getAvatarUrl() String
        +toJson() String
        +toString() String
    }

    class ChamCong {
        -username: String
        -fullName: String
        -date: String
        -checkIn: String
        -checkOut: String
        -checkinLat: Double
        -checkinLng: Double
        -checkinFaceVerified: boolean
        -checkinFaceScore: Double
        -checkinLiveness: Double
        -checkoutFaceVerified: boolean
        -checkoutFaceScore: Double
        -checkoutLiveness: Double
        -note: String
        +getUsername() String
        +getFullName() String
        +getDate() String
        +getCheckIn() String
        +getCheckOut() String
        +getCheckinLat() Double
        +getCheckinLng() Double
        +isCheckinFaceVerified() boolean
        +getCheckinFaceScore() Double
        +getCheckinLiveness() Double
        +isCheckoutFaceVerified() boolean
        +getCheckoutFaceScore() Double
        +getCheckoutLiveness() Double
        +getNote() String
        +setCheckOut(String checkOut) void
        +toJson() String
        +toString() String
    }

    class FaceProfile {
        -username: String
        -descriptor: double[]
        -imageData: String
        -livenessScore: double
        -enrolledAt: String
        -lastVerifiedAt: String
        +getUsername() String
        +getDescriptor() double[]
        +getImageData() String
        +getLivenessScore() double
        +getEnrolledAt() String
        +getLastVerifiedAt() String
    }

    class LeaveRequest {
        -id: int
        -username: String
        -fullName: String
        -startDate: String
        -endDate: String
        -reason: String
        -status: String
        -leaveType: String
        +getId() int
        +getUsername() String
        +getFullName() String
        +getStartDate() String
        +getEndDate() String
        +getReason() String
        +getStatus() String
        +getLeaveType() String
        +toJson() String
    }

    class WorkNote {
        -id: int
        -username: String
        -noteDate: String
        -content: String
        -plan: String
        -createdAt: String
        -fullName: String
        +WorkNote()
        +WorkNote(String username, String noteDate, String content, String plan)
        +getId() int
        +setId(int id) void
        +getUsername() String
        +setUsername(String username) void
        +getNoteDate() String
        +setNoteDate(String noteDate) void
        +getContent() String
        +setContent(String content) void
        +getPlan() String
        +setPlan(String plan) void
        +getCreatedAt() String
        +setCreatedAt(String createdAt) void
        +getFullName() String
        +setFullName(String fullName) void
        +toJson() String
    }

    class WorkShift {
        -id: int
        -username: String
        -fullName: String
        -shiftDate: String
        -shiftType: String
        -note: String
        +WorkShift(String username, String shiftDate, String shiftType, String note)
        +WorkShift(int id, String username, String fullName, String shiftDate, String shiftType, String note)
        +getId() int
        +getUsername() String
        +getFullName() String
        +getShiftDate() String
        +getShiftType() String
        +getNote() String
        +toJson() String
    }

    %% ================= UTIL =================
    class JsonUtil {
        +escape(String s) String$
        +getString(String json, String key) String$
        +getRaw(String json, String key) String$
        +getDouble(String json, String key) Double$
        +getInt(String json, String key) Integer$
        +getBoolean(String json, String key) Boolean$
        +getDoubleArray(String json, String key) double[]$
        +main(String[] args) void$
    }

    class SessionManager {
        -sessions: Map~String,User~$
        +createSession(String token, User user) void$
        +getUser(String token) User$
        +remove(String token) void$
    }

    class ValidationUtil {
        +isIsoDate(String value) boolean$
        +isValidRole(String role) boolean$
        +isValidLeaveStatus(String status) boolean$
    }

    %% ================= QUAN HE =================
    ServerApp --> HttpSocketServer : start / stop
    HttpSocketServer *-- Router
    HttpSocketServer *-- LogListener
    HttpSocketServer ..> ClientHandler : thread pool
    ClientHandler ..> HttpRequestParser : parse()
    ClientHandler ..> HttpResponseBuilder : build/write
    ClientHandler ..> ClientManager
    ClientHandler ..> ServerStats
    Router --> AuthController
    Router --> ChamCongController
    Router --> AdminController
    Router --> UserController
    Router --> LeaveController
    Router --> WorkShiftController
    Router --> NoteController
    Router --> FileController
    Router --> DashboardController
    Router --> FaceController
    Router ..> StaticFileHandler
    HttpRequestParser *-- HttpParseException
    ServerStats *-- RequestInfo
    ServerStats *-- JsonTrace
    ClientManager *-- ClientInfo
    FaceAuthStore *-- Challenge
    FaceAuthStore *-- Proof
    FaceAuthStore *-- DesktopSession
    FaceRecognitionService *-- Result
    ServerApp *-- RequestLog
    FaceController --> FaceAuthStore
    FaceController --> FaceRecognitionService
    FaceRecognitionService --> FaceProfileDAO
    ChamCongController --> FaceAuthStore
    AuthController --> UserDAO
    AdminController --> UserDAO
    AdminController --> ChamCongDAO
    UserController --> UserDAO
    ChamCongController --> ChamCongDAO
    LeaveController --> LeaveDAO
    WorkShiftController --> WorkShiftDAO
    NoteController --> WorkNoteDAO
    FaceController --> FaceProfileDAO
    DashboardController --> UserDAO
    DashboardController --> ChamCongDAO
    DashboardController --> LeaveDAO
    UserDAO ..> DBConnection
    ChamCongDAO ..> DBConnection
    LeaveDAO ..> DBConnection
    WorkShiftDAO ..> DBConnection
    WorkNoteDAO ..> DBConnection
    FaceProfileDAO ..> DBConnection
    UserDAO ..> User
    ChamCongDAO ..> ChamCong
    LeaveDAO ..> LeaveRequest
    WorkShiftDAO ..> WorkShift
    WorkNoteDAO ..> WorkNote
    FaceProfileDAO ..> FaceProfile
    ChamCongController ..> SessionManager
    AuthController ..> SessionManager
    UserController ..> SessionManager
    LeaveController ..> SessionManager
    WorkShiftController ..> SessionManager
    NoteController ..> SessionManager
    AdminController ..> SessionManager
    DashboardController ..> SessionManager
    FaceController ..> SessionManager
    AdminController ..> ClientManager

    note for ServerApp "Palette: 16 hằng số private static final String (C_BG, C_CARD, C_CARD2, C_BORDER, C_TEXT, C_TEXT2, C_MUTED, C_ACCENT, C_ACCENT2, C_GREEN, C_ORANGE, C_BLUE, C_SKY, C_RED, C_TEAL, C_AMBER)"
```

---

## 3. Danh sách file đã quét (39 file)

| # | File | Class |
|---|------|-------|
| 1 | `src/com/httpchamcong/client/ClientApp.java` | ClientApp, TodayStatus, LeaveRow, ShiftRow, NoteRow, ShiftAdminRow, UserRow, HistRow, AdminRow |
| 2 | `src/com/httpchamcong/client/SocketHttpClient.java` | SocketHttpClient |
| 3 | `src/com/httpchamcong/server/HttpSocketServer.java` | HttpSocketServer, LogListener |
| 4 | `src/com/httpchamcong/server/ClientHandler.java` | ClientHandler |
| 5 | `src/com/httpchamcong/server/ClientManager.java` | ClientManager, ClientInfo |
| 6 | `src/com/httpchamcong/server/Router.java` | Router |
| 7 | `src/com/httpchamcong/server/HttpRequestParser.java` | HttpRequestParser, HttpParseException |
| 8 | `src/com/httpchamcong/server/HttpResponseBuilder.java` | HttpResponseBuilder |
| 9 | `src/com/httpchamcong/server/StaticFileHandler.java` | StaticFileHandler |
| 10 | `src/com/httpchamcong/server/ServerStats.java` | ServerStats, RequestInfo, JsonTrace |
| 11 | `src/com/httpchamcong/server/FaceAuthStore.java` | FaceAuthStore, Challenge, Proof, DesktopSession |
| 12 | `src/com/httpchamcong/server/FaceRecognitionService.java` | FaceRecognitionService, Result |
| 13 | `src/com/httpchamcong/server/ServerApp.java` | ServerApp, RequestLog |
| 14 | `src/com/httpchamcong/server/controller/AuthController.java` | AuthController |
| 15 | `src/com/httpchamcong/server/controller/ChamCongController.java` | ChamCongController |
| 16 | `src/com/httpchamcong/server/controller/AdminController.java` | AdminController |
| 17 | `src/com/httpchamcong/server/controller/UserController.java` | UserController |
| 18 | `src/com/httpchamcong/server/controller/LeaveController.java` | LeaveController |
| 19 | `src/com/httpchamcong/server/controller/WorkShiftController.java` | WorkShiftController |
| 20 | `src/com/httpchamcong/server/controller/NoteController.java` | NoteController |
| 21 | `src/com/httpchamcong/server/controller/FileController.java` | FileController |
| 22 | `src/com/httpchamcong/server/controller/DashboardController.java` | DashboardController |
| 23 | `src/com/httpchamcong/server/controller/FaceController.java` | FaceController |
| 24 | `src/com/httpchamcong/dao/DBConnection.java` | DBConnection |
| 25 | `src/com/httpchamcong/dao/UserDAO.java` | UserDAO |
| 26 | `src/com/httpchamcong/dao/ChamCongDAO.java` | ChamCongDAO |
| 27 | `src/com/httpchamcong/dao/LeaveDAO.java` | LeaveDAO |
| 28 | `src/com/httpchamcong/dao/WorkShiftDAO.java` | WorkShiftDAO |
| 29 | `src/com/httpchamcong/dao/WorkNoteDAO.java` | WorkNoteDAO |
| 30 | `src/com/httpchamcong/dao/FaceProfileDAO.java` | FaceProfileDAO |
| 31 | `src/com/httpchamcong/model/User.java` | User |
| 32 | `src/com/httpchamcong/model/ChamCong.java` | ChamCong |
| 33 | `src/com/httpchamcong/model/FaceProfile.java` | FaceProfile |
| 34 | `src/com/httpchamcong/model/LeaveRequest.java` | LeaveRequest |
| 35 | `src/com/httpchamcong/model/WorkNote.java` | WorkNote |
| 36 | `src/com/httpchamcong/model/WorkShift.java` | WorkShift |
| 37 | `src/com/httpchamcong/util/JsonUtil.java` | JsonUtil |
| 38 | `src/com/httpchamcong/util/SessionManager.java` | SessionManager |
| 39 | `src/com/httpchamcong/util/ValidationUtil.java` | ValidationUtil |

Không đưa vào biểu đồ: `TestHttp.java` (file test ở thư mục gốc project, không thuộc 5 package trên).

---

## 4. Quy ước ký hiệu

- `+` public, `-` private, `~` package-private
- `$` = static
- `A *-- B` = A chứa/lồng B (inner class)
- `A --> B` = A giữ tham chiếu tới B (association)
- `A ..> B` = A phụ thuộc B (dependency: gọi static/DAO)
- Bỏ khỏi sơ đồ: các hằng số palette `C_*` (đã ghi trong `note`) và các private helper method — theo yêu cầu chỉ lấy thuộc tính private + phương thức public.
