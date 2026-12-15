# Class Diagram thực tế — HttpSocketChamCong

Tài liệu này được đối chiếu trực tiếp từ:

- `src/com/httpchamcong/**/*.java` (client, server, controller, dao, model, util)
- `database/chamcong_db.sql`
- `database/face_persistence.sql`

Quy ước visibility: `-` private, `+` public, `~` package-private. Các lớp DTO lồng nhau của `ClientApp` được ghi tên đầy đủ dạng `ClientApp.TodayStatus`, `ClientApp.LeaveRow`, ...

## 1. File sơ đồ

| File | Nội dung |
|---|---|
| `docs/class-diagram-real.puml` | PlantUML gộp 2 khối Client + Server, đầy đủ quan hệ và ghi chú MySQL |
| `docs/class-diagram-real.mmd` | Mermaid tương ứng, dùng `namespace CLIENT` / `namespace SERVER` |
| `docs/class-diagram-client.puml` | PlantUML riêng khối Client (bản trình bày) |
| `docs/class-diagram-server.puml` | PlantUML riêng khối Server (bản trình bày, đã giảm bớt lớp monitoring) |
| `docs/class-diagram-client.png` / `.svg` | Ảnh khối Client |
| `docs/class-diagram-server.png` / `.svg` | Ảnh khối Server |
| `docs/class-diagram-real.png` / `.svg` | Ảnh gộp (rất rộng; nên dùng 2 ảnh riêng khi chèn Word) |

Khuyến nghị chèn Word: dùng `class-diagram-client.png` và `class-diagram-server.png`; nếu Word hỗ trợ SVG thì dùng file `.svg` để zoom không vỡ. Kích thước hiện tại: Client `2241×877`, Server `3561×3369`, ảnh gộp `9860×3920` (ảnh gộp quá rộng để chèn trực tiếp). Mermaid đã được kiểm tra cú pháp bằng `@mermaid-js/mermaid-cli`; auto-layout Mermaid với nhiều lớp cho kết quả xấu hơn PlantUML nên ảnh chính vẫn dùng PlantUML.

## 2. Khối Client

`ClientApp` là `javafx.application.Application`, giữ `SocketHttpClient http` và toàn bộ DTO nested. Luồng:

```text
Form JavaFX
  -> ClientApp (showLogin / showAttendance / ...)
  -> SocketHttpClient.get/post/delete
  -> Socket TCP mới cho mỗi request
  -> HTTP/1.1 + Connection: close
  -> JsonUtil parse response
  -> DTO nested (TodayStatus, LeaveRow, ShiftRow, NoteRow, ...)
  -> hiển thị lại JavaFX
```

Các lớp/field/method chính:

- `ClientApp`: `http`, `primaryStage`, `fullName`, `role`, `username`, `contentArea`, `pageTitle`, `pageSubtitle`, `clockLabel`, `activeBtn`, `attendanceBtn`, `attendanceTicker`, `userField`, `passField`, `loginError`, `currentPage`, `pageLimit`; `start(Stage)`, `main(String[])`, `showLogin()`, `showRegisterDialog()`, `showMain(String,String)`, `showAttendance()`, `showLeaveRequest()`, `showWorkShift()`, `showWorkNote()`, `showShiftManagement()`, `showUserManagement()`, `showLeaveManagement()`, `showHistory()`, `showStats()`, `showAdmin()`, `loadTodayStatus(...)`, `performAttendance(...)`, `doLogin()`.
- `SocketHttpClient`: `HOST`, `PORT`, `CONNECT_TIMEOUT_MS`, `READ_TIMEOUT_MS`, `token`; `setToken`, `getToken`, `getServerInfo`, `getBaseUrl`, `get`, `post`, `delete`, `request`.
- `JsonUtil`: `escape`, `getString`, `getRaw`, `getDouble`, `getInt`, `getBoolean`, `getDoubleArray`.
- DTO nested thực tế: `TodayStatus`, `LeaveRow`, `ShiftRow`, `NoteRow`, `ShiftAdminRow`, `UserRow`, `HistRow`, `AdminRow`.

## 3. Khối Server

Chuỗi chính:

```text
ServerApp (bật/tắt thủ công)
  -> HttpSocketServer (ServerSocket :2020, pool 50)
  -> ClientHandler (keep-alive, idle 15s, body 10s, tối đa 100 request/kết nối)
  -> HttpRequestParser / HttpResponseBuilder
  -> Router
  -> Controller
  -> DAO
  -> DBConnection
  -> MySQL / MariaDB (chamcong_db)
```

Chi tiết:

- `ServerApp`: dashboard JavaFX, `startServer()` / `stopServer()`, `setServerUi()`, `setDbStatus()`, `log()`.
- `HttpSocketServer`: `start()` gọi `DBConnection.initialize()` trước khi bind `ServerSocket`; `stop()` đóng socket, pool, DB. Hằng số `PORT = 2020`, `POOL_SIZE = 50`.
- `ClientHandler`: `Socket`, `Router`, `HttpSocketServer`; parse request, gọi router, ghi response; CORS; request trace; đóng khi `Connection: close`, idle timeout hoặc lỗi.
- `HttpRequestParser`: method, path, version, headers, query params, body, keep-alive, remote address/port; ném `HttpParseException`.
- `HttpResponseBuilder`: status, headers, body/bodyBytes, json, writeTo.
- `Router`: giữ 10 controller thật: `AuthController`, `UserController`, `ChamCongController`, `AdminController`, `LeaveController`, `WorkShiftController`, `NoteController`, `FaceController`, `DashboardController`, `FileController`.
- `DBConnection`: thử `localhost:3307` rồi `3306`, user `root`, password rỗng, gate bằng `initialized`; khi server OFF, `getConnection()` bị chặn.
- `SessionManager`: token đăng nhập trong RAM, TTL, `createSession`, `getUser`, `remove`, `cleanupExpired`.
- `PasswordUtil`: PBKDF2-HMAC-SHA256, `hash`, `verify`, `isHashed`, `needsRehash`.
- `ValidationUtil`: validate ngày ISO, role, username, email, password, trạng thái đơn.
- `FaceAuthStore`: challenge/token/desktop session lưu MySQL qua `FaceAuthDAO` (không còn `ConcurrentHashMap`).
- `FaceRecognitionService`: so khớp descriptor 128 chiều, liveness, enroll; dùng `FaceProfileDAO`.
- Monitoring thực tế: `ClientManager`, `ServerStats`, `StaticFileHandler` (bản server PNG lược bớt các lớp này để dễ đọc; vẫn có trong code và trong `class-diagram-real.puml`).

Tên thật trong code, không dùng tên đã đơn giản hóa:

- `WorkShiftController` (không phải `ShiftController`)
- `WorkShiftDAO` (không phải `ShiftDAO`)
- `WorkNoteDAO` (không phải `NoteDAO`)

## 4. Ánh xạ DAO → 10 bảng MySQL

| # | Bảng | Khóa chính / khóa ngoại | Cột và kiểu dữ liệu chính | DAO |
|---|---|---|---|---|
| 1 | `users` | PK `username`; UNIQUE `id`, `email` | `id BIGINT AI`, `username VARCHAR(50)`, `password VARCHAR(255)`, `full_name VARCHAR(100)`, `email VARCHAR(120)`, `role ENUM(ADMIN,USER,EMPLOYEE)`, `department VARCHAR(100)`, `phone VARCHAR(20)`, `avatar_url VARCHAR(255)`, `created_at TIMESTAMP` | `UserDAO` |
| 2 | `face_profiles` | PK `username`; FK `username → users.username` | `descriptor TEXT`, `image_data MEDIUMTEXT`, `liveness_score DOUBLE`, `enrolled_at TIMESTAMP`, `last_verified_at TIMESTAMP` | `FaceProfileDAO` |
| 3 | `face_challenges` | PK `id`; index `username` (không FK) | `id VARCHAR(36)`, `username VARCHAR(50)`, `action VARCHAR(16)`, `status VARCHAR(16)`, `created_at`, `expires_at`, `consumed_at TIMESTAMP`, `client_ip VARCHAR(64)`, `user_agent VARCHAR(255)` | `FaceAuthDAO` |
| 4 | `face_tokens` | PK `token`; index `username` (không FK) | `token VARCHAR(36)`, `username VARCHAR(50)`, `action VARCHAR(16)`, `score DOUBLE`, `liveness DOUBLE`, `image MEDIUMTEXT`, `status VARCHAR(16)`, `created_at`, `expires_at`, `consumed_at`, `client_ip`, `user_agent` | `FaceAuthDAO` |
| 5 | `face_sessions` | PK `id`; index `username` (không FK) | `id VARCHAR(36)`, `username VARCHAR(50)`, `action VARCHAR(16)`, `challenge_id VARCHAR(36)`, `status VARCHAR(16)`, `message VARCHAR(512)`, `score DOUBLE`, `distance DOUBLE`, `face_token VARCHAR(36)`, `created_at`, `expires_at`, `completed_at`, `client_ip`, `user_agent` | `FaceAuthDAO` |
| 6 | `face_verification_logs` | PK `id`; index `username`, `created_at`, `event` | `id BIGINT AI`, `username VARCHAR(50)`, `action VARCHAR(16)`, `event VARCHAR(48)`, `result VARCHAR(16)`, `message VARCHAR(512)`, `score/distance/liveness/detection DOUBLE`, `challenge_id`, `session_id`, `face_token VARCHAR(36)`, `http_method VARCHAR(10)`, `http_path VARCHAR(255)`, `http_version VARCHAR(10)`, `status_code INT`, `remote_addr VARCHAR(64)`, `user_agent VARCHAR(255)`, `keep_alive TINYINT(1)`, `request_trace MEDIUMTEXT`, `created_at` | `FaceAuditDAO` |
| 7 | `chamcong` | PK (`username`, `work_date`); FK `username → users.username` | `username VARCHAR(50)`, `work_date DATE`, `check_in TIME`, `check_out TIME`, `checkin_lat/checkin_lng DOUBLE`, `checkin_face_verified TINYINT(1)`, `checkin_face_score DOUBLE`, `checkin_face_image MEDIUMTEXT`, `checkin_liveness DOUBLE`, `checkout_face_verified TINYINT(1)`, `checkout_face_score DOUBLE`, `checkout_face_image MEDIUMTEXT`, `checkout_liveness DOUBLE`, `note VARCHAR(255)` | `ChamCongDAO` |
| 8 | `leave_requests` | PK `id`; FK `username → users.username` | `id INT AI`, `username VARCHAR(50)`, `start_date DATE`, `end_date DATE`, `reason TEXT`, `leave_type ENUM(NGHI_PHEP,DI_MUON,CONG_TAC)`, `status ENUM(PENDING,APPROVED,REJECTED)`, `created_at` | `LeaveDAO` |
| 9 | `work_shifts` | PK `id`; FK `username → users.username`; UNIQUE (`username`, `shift_date`, `shift_type`) | `id INT AI`, `username VARCHAR(50)`, `shift_date DATE`, `shift_type ENUM(SANG,CHIEU,TOI)`, `note VARCHAR(255)`, `created_at` | `WorkShiftDAO` |
| 10 | `work_notes` | PK `id`; FK `username → users.username`; UNIQUE (`username`, `note_date`) | `id INT AI`, `username VARCHAR(50)`, `note_date DATE`, `content TEXT`, `plan TEXT`, `created_at`, `updated_at` | `WorkNoteDAO` |

## 5. Khác biệt tên field code ↔ schema

- `ChamCong.date` ↔ `chamcong.work_date`.
- `ChamCong.checkinLat` / `checkinLng` ↔ `checkin_lat` / `checkin_lng`.
- `ChamCong.checkoutFaceVerified`, `checkoutFaceScore`, `checkoutLiveness` tương ứng cột `checkout_*`.
- Model `ChamCong` **không có** field ảnh `checkin_face_image`, `checkout_face_image`; DAO vẫn đọc/ghi cột này.
- `ChamCong.fullName` là field join từ `users.full_name`, không phải cột của `chamcong`.
- `LeaveRequest.leaveType` ↔ `leave_type`; `fullName` join từ `users`; model không có `created_at`.
- `WorkShift.fullName` join từ `users`; model không có `created_at`.
- `WorkNote.createdAt` ↔ `created_at`; `fullName` join từ `users`; model không có `updated_at`.
- `User` không có field `id` và `created_at`; `users.id` là UNIQUE, **khóa chính là `username`**.
- `face_challenges`, `face_tokens`, `face_sessions` chỉ có index `username`, **không khai báo FK** sang `users`.
- `FaceAuthDAO` trả DTO nội bộ: `ChallengeRow`, `TokenRow`, `SessionRow`.
- `FaceAuditDAO` nhận DTO `Event`; `FaceAuthStore` có `Challenge`, `Proof`, `DesktopSession`; `FaceRecognitionService` có `Result`.

## 6. Render lại

Yêu cầu Java + `plantuml.jar`:

```powershell
java -Xmx1536m -DPLANTUML_LIMIT_SIZE=16384 -jar F:\Temp\plantuml.jar `
  -tpng -o F:\HttpSocketChamCong\docs F:\HttpSocketChamCong\docs\class-diagram-client.puml

java -Xmx1536m -DPLANTUML_LIMIT_SIZE=16384 -jar F:\Temp\plantuml.jar `
  -tpng -o F:\HttpSocketChamCong\docs F:\HttpSocketChamCong\docs\class-diagram-server.puml
```

Nếu có Mermaid CLI:

```powershell
mmdc -i docs/class-diagram-real.mmd -o docs/class-diagram-real-mermaid.png -b white
```

PlantUML dùng `!pragma layout smetana` để không cần Graphviz `dot`.
