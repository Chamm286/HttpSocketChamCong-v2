# Báo cáo kiểm tra HTTP/1.1 & đối chiếu chức năng

> **Phạm vi:** server HTTP tự viết trên `ServerSocket`/`Socket` TCP thuần Java trong
> `src/com/httpchamcong/server/`, client tự build request trong
> `src/com/httpchamcong/client/SocketHttpClient.java`, và web client gọi API bằng `fetch()`.
>
> **Thời điểm kiểm tra:** 2026-12-15 — **Môi trường:** Java 21, MariaDB 10.4 (cổng 3307), Windows.
>
> **Công cụ:** [`docs/http-test.ps1`](http-test.ps1) — gửi byte thô qua `TcpClient`,
> không dùng thư viện HTTP.
>
> **Kết quả mới nhất: `47 / 47 passed`.** Ngoài 36 test giao thức cũ, bổ sung test
> đăng ký tài khoản thật vào MySQL, method lạ `501`, header `WWW-Authenticate`,
> body timeout 10 giây và absolute-form.

---

## 1. Kết quả kiểm thử tổng hợp

```text
=== HttpSocketChamCong - Raw HTTP/1.1 compliance ===
...
RESULT: 47 / 47 passed
```

Server chạy tại `127.0.0.1:2020`, database `chamcong_db` đã import đủ **10 bảng**,
tài khoản test `Chamnee` (ADMIN) và `pvkhai` (USER).

### 1.1. HTTP cơ bản

| # | Trường hợp | Kỳ vọng | Kết quả |
|---|-----------|---------|---------|
| 1 | `GET /api/ping` | `200 OK` | ✅ |
| 2 | Body JSON `pong` | `{"msg":"pong"}` | ✅ |
| 3 | Header `Server` | `JavaChamCongServer/1.1` | ✅ |
| 4 | Header `Date` | RFC 1123 IMF-fixdate, GMT | ✅ |

### 1.2. HEAD / OPTIONS / 204

| # | Trường hợp | Kỳ vọng | Kết quả |
|---|-----------|---------|---------|
| 5 | `HEAD /api/ping` | `200`, **không body** | ✅ |
| 6 | Body của HEAD | rỗng | ✅ |
| 7 | `Content-Length` của HEAD | đúng độ dài body của GET | ✅ |
| 8 | `OPTIONS /api/ping` | `204 No Content` | ✅ |
| 9 | 204 | không body, không `Content-Length` | ✅ |
| 10 | `Allow` của OPTIONS | có `GET`, `POST`, ... | ✅ |

### 1.3. Xác thực & phân quyền

| # | Trường hợp | Kỳ vọng | Kết quả |
|---|-----------|---------|---------|
| 11 | `POST /api/login` đúng | `200` + token | ✅ |
| 12 | `POST /api/login` sai mật khẩu | `401 Unauthorized` | ✅ |
| 13 | `GET /api/attendance/today` không token | `401` | ✅ |
| 14 | `GET /api/attendance/today` có token | `200` + status hợp lệ | ✅ |
| 15 | USER gọi `/api/admin/all` | `403 Forbidden` | ✅ |
| 16 | ADMIN gọi `/api/admin/all` | `200 OK` | ✅ |
| 17 | Admin route không token | `401` | ✅ |

### 1.4. Routing / JSON / CSV

| # | Trường hợp | Kỳ vọng | Kết quả |
|---|-----------|---------|---------|
| 18 | `GET /api/history?page=1&limit=2` | `200` + `total` | ✅ |
| 19 | `POST /api/history` (sai method) | `405` + `Allow: GET` | ✅ |
| 20 | `GET /api/khong-ton-tai` | `404 Not Found` | ✅ |
| 21 | `GET /api/export/csv` | `200`, `text/csv`, `attachment` | ✅ |

### 1.5. Parse & bảo mật giao thức

| # | Trường hợp | Kỳ vọng | Kết quả |
|---|-----------|---------|---------|
| 22 | `GET ... HTTP/1.0` | `505 HTTP Version Not Supported` | ✅ |
| 23 | HTTP/1.1 thiếu `Host` | `400 Bad Request` | ✅ |
| 24 | Request line thiếu version | `400` | ✅ |
| 25 | Hai header `Host` | `400` | ✅ |
| 26 | `Transfer-Encoding: chunked` | `501 Not Implemented` | ✅ |
| 27 | `Transfer-Encoding` + `Content-Length` | `400` (chống smuggling) | ✅ |

### 1.6. File tĩnh & keep-alive

| # | Trường hợp | Kỳ vọng | Kết quả |
|---|-----------|---------|---------|
| 28 | `GET /` | `200`, `text/html` | ✅ |
| 29 | `GET /assets/app.css` | `200`, `text/css` | ✅ |
| 30 | `GET /../README.md` | `404` (chặn traversal) | ✅ |
| 31 | Keep-alive: request 1 | `200` | ✅ |
| 32 | Keep-alive: request 2 trên cùng socket | `200` | ✅ |
| 33 | Response 1 | `Connection: keep-alive` | ✅ |

### 1.7. FaceID gate

| # | Trường hợp | Kỳ vọng | Kết quả |
|---|-----------|---------|---------|
| 34 | `POST /api/checkin` không `faceToken` | `400` | ✅ |
| 35 | `POST /api/checkout` không `faceToken` | `400` | ✅ |
| 36 | `GET /api/face/status` | `200` + `threshold: 0.58` | ✅ |

> Check-in/check-out hiện **bắt buộc FaceID token**. Vì vậy test end-to-end chỉ kiểm tra
> cổng chặn khi thiếu token; luồng thành công được kiểm chứng thủ công trên giao diện
> với camera thật.

### 1.8. Đăng ký tài khoản & MySQL thật

| # | Trường hợp | Kỳ vọng | Kết quả |
|---|-----------|---------|---------|
| 37 | `POST /api/register` hợp lệ | `201 Created` + `userId` | ✅ |
| 38 | Đăng nhập tài khoản vừa tạo | `200`, `role=EMPLOYEE` | ✅ |
| 39 | Đăng ký trùng username | `409 Conflict` | ✅ |
| 40 | Đăng ký trùng email | `409 Conflict` | ✅ |
| 41 | Thiếu password | `400 Bad Request` | ✅ |
| 42 | Email sai định dạng | `400 Bad Request` | ✅ |
| 43 | Client gửi `role=ADMIN` | `400` — không cho tự đăng ký ADMIN | ✅ |

Bản ghi sau khi đăng ký được kiểm tra trực tiếp bằng MySQL (kiểm tra thủ công, ngoài bộ test):

```text
id  username          email                         role       password
11  finaltest093544   finaltest093544@example.test  EMPLOYEE   pbkdf2_sha256$120000$...
```

Kết quả kiểm tra mới nhất: đăng ký `201` + `userId=11`, đăng nhập `200` + `role=EMPLOYEE`; mật khẩu trong MySQL dài 90 ký tự, bắt đầu bằng `pbkdf2_sha256$120000$`.

### 1.9. Method lạ, timeout, absolute-form

| # | Trường hợp | Kỳ vọng | Kết quả |
|---|-----------|---------|---------|
| 44 | `TRACE /api/ping` | `501 Not Implemented` | ✅ |
| 45 | Route ADMIN không token | `401` + `WWW-Authenticate: Bearer` | ✅ |
| 46 | Khai báo `Content-Length: 100`, chỉ gửi một phần body | Sau **10 giây** trả `400` và đóng kết nối | ✅ |
| 47 | Request-target absolute-form `GET http://host/api/ping` | `400` (chỉ hỗ trợ origin-form) | ✅ |

### 1.10. Kiểm tra ServerApp BẬT/TẮT thật (JavaFX)

Đã mở `ServerApp`, dùng tester JavaFX bấm trực tiếp hai nút và kiểm tra cổng `2020`:

| Thời điểm | Kết quả |
|---|---|
| Mở Dashboard | `PORT_BEFORE_START=false`; log `Server đang OFF...`; `DB: Disconnected` |
| Bấm **BẬT SERVER** | Log `[DB] Connected`, `[SERVER] Started on port 2020 with 50 threads`; `PORT_AFTER_START=true` |
| Bấm **TẮT SERVER** | Log `[DB] Disconnected`, `[SERVER] Stopped`; `PORT_AFTER_STOP=false` |
| Sau khi tắt | Không còn listener cổng `2020`; client nhận Connection Refused |

Như vậy ServerApp mặc định **OFF**, chỉ mở `ServerSocket` + kết nối MySQL sau khi người dùng bấm **BẬT SERVER**, và đóng cả hai khi bấm **TẮT SERVER** hoặc thoát ứng dụng.

---

## 2. Ma trận tuân thủ HTTP/1.1

Tham chiếu: RFC 7230 (message syntax/routing), RFC 7231 (semantics), RFC 7232/7235.

| Hạng mục | Yêu cầu chuẩn | Hiện trạng | Đánh giá |
|----------|---------------|------------|----------|
| Request line | `method SP request-target SP HTTP-version` | Parse đúng 3 phần, validate method token | ✅ |
| HTTP version | Chỉ hỗ trợ `HTTP/1.1` | Version khác → `505` | ✅ |
| `Host` header | Bắt buộc với HTTP/1.1 | Thiếu/rỗng → `400` | ✅ |
| Trùng `Host` | Không hợp lệ | `400` | ✅ |
| Header syntax | `name: value`, không obs-fold | Tên header validate theo `tchar`; dòng bắt đầu SP/HTAB → `400` | ✅ |
| Header name | Không phân biệt hoa/thường | `getHeader()` dùng `equalsIgnoreCase` | ✅ |
| `Content-Length` | Số byte, không âm, không trùng lệch | Đọc body theo **byte[]** UTF-8; trùng lệch → `400` | ✅ |
| Body | Đọc đủ `Content-Length` | Thiếu byte → `400` | ✅ |
| Giới hạn kích thước | Chống request quá lớn | Header 64KB → `431`; body 1MB → `413` | ✅ |
| `Transfer-Encoding` | `chunked` là tuỳ chọn | Chưa hỗ trợ → `501` | ⚠️ Có giới hạn |
| TE + CL | Phải từ chối để chống smuggling | `400` (kiểm tra trước `501`) | ✅ |
| Header injection | Không cho CR/LF vào header | Response builder loại CR/LF; parser từ chối control char | ✅ |
| Status line | `HTTP/1.1 code reason-phrase` | Map đầy đủ reason phrase cho các mã dùng | ✅ |
| `Date` header | RFC 1123 / IMF-fixdate, GMT | `DateTimeFormatter` + `Locale.ENGLISH` + `UTC` | ✅ |
| `Content-Length` response | Đúng số byte UTF-8 | Tính từ `body.getBytes(UTF_8)` | ✅ |
| `204`/`304`/`1xx` | Không body, không `Content-Length` | Tự loại body + header | ✅ |
| `HEAD` | Header như GET, không body | Router map HEAD→GET, `ClientHandler` chặn ghi body | ✅ |
| `OPTIONS` | Trả methods được hỗ trợ | `204` + `Allow` | ✅ |
| `405` | Kèm header `Allow` | Có `Allow` theo từng route | ✅ |
| Mã lỗi parse | Trả đúng 4xx/5xx thay vì đóng socket | `HttpParseException` mang `statusCode` | ✅ |
| `Connection` | HTTP/1.1 mặc định keep-alive | Hỗ trợ keep-alive: idle 15s, tối đa 100 request/kết nối | ✅ |
| Request-target | Origin-form (`/path`) | Chỉ nhận target bắt đầu `/` hoặc `*`; absolute-form → `400` | ⚠️ Giới hạn có chủ đích |
| HTTP/1.0 | Không bắt buộc hỗ trợ | `505 HTTP Version Not Supported` | ⚠️ Giới hạn có chủ đích |
| TLS | HTTPS là tuỳ chọn | Không có TLS (đồ án dùng TCP thuần) | ⚠️ Có giới hạn |
| `Content-Type` request | Nên kiểm tra với JSON | Server parse JSON trực tiếp, không bắt buộc header | ⚠️ Chấp nhận được |
| Pipelining | Tuỳ chọn | Không hỗ trợ; đọc tuần tự từng request | ⚠️ Có giới hạn |

**Kết luận:** Server đáp ứng các yêu cầu cốt lõi của HTTP/1.1 để chấm đồ án Lập trình mạng
(request line, Host, version, header/body framing, status code, Date, HEAD/OPTIONS/405,
keep-alive). Các mục ⚠️ là giới hạn có chủ đích, ghi rõ ở mục 4.

---

## 3. Các lỗi đã sửa trong các đợt kiểm tra

| Lỗi trước đây | Hậu quả | Cách sửa |
|---------------|---------|----------|
| `Date` dùng `new Date().toString()` | Sai định dạng RFC | `HttpResponseBuilder` dùng IMF-fixdate UTC |
| Không kiểm tra `Host` | Request HTTP/1.1 thiếu Host vẫn được nhận | `HttpRequestParser` trả `400` |
| Chấp nhận mọi version | `HTTP/1.0`, rác… vẫn xử lý | Chỉ nhận `HTTP/1.1`, còn lại `505` |
| Lỗi parse làm rơi kết nối | Client nhận EOF thay vì lỗi HTTP | `HttpParseException(status, msg)` |
| `HEAD` bị coi là method lạ | `405` sai | Map HEAD→GET, không ghi body |
| Không hỗ trợ `OPTIONS` | `405` sai | `204` + `Allow` |
| `405` thiếu `Allow` | Client khó chẩn đoán | Reason phrase chuẩn + `Allow` từng route |
| `204` vẫn gửi `Content-Length: 0` | Không đúng khuyến nghị | Loại body + `Content-Length` + `Content-Type` |
| Body đọc theo char | Lỗi với tiếng Việt UTF-8 nhiều byte | Đọc `byte[]` theo `Content-Length` |
| JSON không escape | Chuỗi có `"`/`\` làm hỏng JSON | `JsonUtil` escape đầy đủ |
| **TE + CL trả `501` thay vì `400`** | **Bỏ qua kiểm tra smuggling khi có chunked** | **Kiểm tra TE+CL trước, trả `400`** |
| Server không có `main()` headless | Không chạy được bằng CLI/CI | Thêm `HttpSocketServer.main()` |
| DB hard-code 1 port | Máy XAMPP dùng 3306 bị fail | Thử 3307 → 3306, override qua `-D`/env |
| Client hard-code IP LAN | Máy khác không chạy được | Mặc định `localhost`, override qua `-D`/env |

---

## 4. Hạn chế còn lại (có chủ đích)

1. **Không TLS/HTTPS** — dữ liệu truyền thô trên TCP; phù hợp yêu cầu "Socket TCP/IP thuần".
2. **Không hỗ trợ `Transfer-Encoding: chunked`** — trả `501`. Client hiện luôn gửi
   `Content-Length`, nên không ảnh hưởng luồng thực tế.
3. **Không pipelining** — server đọc và trả lần lượt từng request trên mỗi kết nối.
4. **Blocking I/O + pool 50 thread** — số request xử lý đồng thời bị giới hạn; request
   vượt pool nằm trong queue. Hướng nâng cấp: NIO/Netty hoặc virtual threads.
5. **Mật khẩu** — đã băm **PBKDF2-HMAC-SHA256 + salt**; database cũ còn plaintext sẽ
   được tự nâng cấp ở lần đăng nhập đầu tiên.
6. **Session token trong bộ nhớ, TTL 12 giờ** — mất khi restart server; chưa có
   refresh token/Redis. Token hết hạn trả `401`.
7. **Không rate-limit** — chống brute-force là hướng phát triển thêm.
8. **Không có `ETag`/`If-None-Match`, không nén gzip** — chưa cần cho API JSON nhỏ.
9. **JSON parser tự viết** — phục vụ schema cố định, chưa đầy đủ RFC 8259.
10. **Chưa có connection pool DB** — mỗi thao tác mở/đóng `Connection`.
11. **Absolute-form request-target** — không hỗ trợ; chỉ nhận origin-form như trình duyệt
    thông thường gửi. Request HTTP/1.0 trả `505`.
12. **Server OFF** — không mở `ServerSocket`, không kết nối/không truy vấn MySQL;
    client nhận Connection Refused.

---

## 5. Đối chiếu chức năng với tên đề tài

Đề tài: **"Hệ thống Chấm công trực tuyến"** — trọng tâm là chấm công vào/ra, lịch sử,
thống kê và quản trị; tất cả qua HTTP/1.1 trên Socket TCP/IP.

| Chức năng | Endpoint / UI | Khớp đề tài |
|-----------|---------------|-------------|
| Đăng nhập / đăng xuất | `POST /api/login`, `POST /api/logout` | ✅ |
| Web client (HTML/CSS/JS) | `GET /`, `GET /assets/*` — `StaticFileHandler` | ✅ |
| Đăng ký tài khoản | `POST /api/register` | ✅ |
| **Chấm công vào** | `POST /api/checkin` + `faceToken` | ✅ |
| **Chấm công ra** | `POST /api/checkout` + `faceToken` | ✅ |
| **Trạng thái chấm công hôm nay** | `GET /api/attendance/today` | ✅ |
| Lịch sử chấm công | `GET /api/history` | ✅ |
| Thống kê cá nhân | tổng hợp từ history | ✅ |
| Quản trị toàn bộ chấm công | `GET /api/admin/all` | ✅ |
| Xuất CSV | `GET /api/export/csv` | ✅ |
| Xin nghỉ phép | `/api/leaves`, `/api/leave-list` | ✅ |
| Ca làm việc | `/api/work-shifts/*` | ✅ |
| Ghi chú công việc | `/api/notes/*` | ✅ |
| Quản lý người dùng (ADMIN) | `/api/admin/users`, `/api/admin/users/{username}` | ✅ |
| FaceID thật | `/api/face/challenge`, `/api/face/verify` | ✅ |
| Kiểm tra server | `GET /api/ping` | ✅ |

### Luồng chấm công đã được hợp nhất

Trước đây giao diện có hai trang/2 nút độc lập "Chấm công vào" và "Chấm công ra" →
người dùng có thể bấm sai thứ tự, không biết mình đang ở trạng thái nào.

Nay chỉ còn **một mục "Chấm công"** với máy trạng thái:

```text
NOT_CHECKED_IN ──[CHECK-IN + FaceID]──▶ WORKING ──[CHECK-OUT + FaceID]──▶ COMPLETED
       ▲                                                                      │
       └──────────────────────── ngày làm việc mới ──────────────────────────┘
```

- Trang tải `GET /api/attendance/today` khi mở.
- Chỉ hiển thị **một nút hành động chính** đúng với trạng thái hiện tại.
- Có hộp thoại xác nhận trước khi ghi nhận.
- Server là nguồn thời gian duy nhất (`serverTime`), client không tự sửa giờ.
- Chặn check-in lần 2 (`400`) và check-out khi chưa check-in (`400`).
- Dashboard Trang chủ lấy trạng thái thật thay vì text tĩnh.
- Check-in/check-out tiêu thụ `faceToken` dùng một lần; server không tin cờ `faceVerified`
  do client gửi.

---

## 6. Cách chạy lại kiểm thử

```powershell
# 1) Bảo đảm server đang chạy
java -cp "bin;lib/mysql-connector-j-26.7.0.jar" com.httpchamcong.server.HttpSocketServer

# 2) Chạy bộ test raw socket trong repo
powershell -NoProfile -ExecutionPolicy Bypass -File docs\http-test.ps1
```

Kỳ vọng:

```text
RESULT: 47 / 47 passed
```

Nếu muốn reset dữ liệu chấm công hôm nay của tài khoản test:

```powershell
mysql -h 127.0.0.1 -P 3307 -u root --skip-password `
  -e "USE chamcong_db; DELETE FROM chamcong WHERE username='pvkhai' AND work_date=CURDATE();"
```
