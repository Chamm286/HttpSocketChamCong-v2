<div align="center">

<img src="docs/assets/banner.svg" alt="Hệ thống Chấm công Trực tuyến — HTTP/1.1 trên Socket TCP/IP" width="100%" />

<h1>Hệ thống Chấm công Trực tuyến</h1>

<p><strong>Xây dựng trên nền giao thức HTTP/1.1 và Socket TCP/IP</strong></p>

<p><strong>Nhóm thực hiện:</strong> Nguyễn Thị Bích Trâm — <code>24IT277</code> (Leader) · Trần Văn Tri — <code>24IT283</code></p>

<a href="https://github.com/Chamm286/HttpSocketChamCong-v2">
  <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=19&pause=1000&color=2DD4BF&center=true&vCenter=true&width=920&lines=HTTP%2F1.1+implemented+from+scratch;TCP+Socket+%2B+Multithreading;FaceID+%2B+GPS+Attendance;47%2F47+raw-socket+tests+passed" alt="HTTP/1.1 · TCP Socket · FaceID · 47/47 tests" />
</a>

<p>
  <img alt="Java 17+" src="https://img.shields.io/badge/Java-17%2B-e76f00?style=for-the-badge&logo=openjdk&logoColor=white" />
  <img alt="HTTP/1.1" src="https://img.shields.io/badge/HTTP-1.1-0b6e8a?style=for-the-badge" />
  <img alt="TCP Socket" src="https://img.shields.io/badge/TCP-Socket-0f766e?style=for-the-badge" />
  <img alt="MySQL" src="https://img.shields.io/badge/MySQL-8.0-00618a?style=for-the-badge&logo=mysql&logoColor=white" />
</p>
<p>
  <img alt="Raw socket tests" src="https://img.shields.io/badge/raw--socket%20tests-36%2F36%20passed-0b8f63?style=for-the-badge" />
  <img alt="No web framework" src="https://img.shields.io/badge/server-No%20Framework-0f766e?style=for-the-badge" />
  <img alt="UI theme" src="https://img.shields.io/badge/UI-Ocean%20Emerald-c28a13?style=for-the-badge" />
  <img alt="License" src="https://img.shields.io/badge/License-MIT-64748b?style=for-the-badge" />
</p>

<p><em>Không Tomcat · Không Spring Boot · Không Nginx — server Java tự parse và tự build HTTP/1.1 trên TCP socket.</em></p>

</div>

---

---

## 🎯 Tên đề tài

> ### Xây dựng Hệ thống Chấm công Trực tuyến trên nền giao thức HTTP/1.1 và Socket TCP/IP
>
> **Chamnee Attendance** — an online attendance system with a from-scratch HTTP/1.1 server over TCP sockets.
>
> Đồ án môn **Lập trình mạng** · Java 17 · MySQL · HTML/CSS/JS · JavaFX Desktop (legacy)

| | |
|---|---|
| 🎓 **Môn học** | Lập trình mạng |
| 👑 **Leader** | **Nguyễn Thị Bích Trâm** — `24IT277` |
| 👥 **Thành viên** | **Trần Văn Tri** — `24IT283` |
| ⚙️ **Công nghệ chính** | Java 17, TCP Socket, HTTP/1.1, JSON, JDBC/MySQL, HTML/CSS/JS, JavaFX |
| 🌐 **Mô hình** | Client–Server, web SPA + desktop client |
| 🧪 **Kiểm thử** | 47/47 raw-socket tests passed |
| 📦 **Repository** | [Chamm286/HttpSocketChamCong-v2](https://github.com/Chamm286/HttpSocketChamCong-v2) |

<p align="center">
  <a href="#quick-start"><img alt="Quick start" src="https://img.shields.io/badge/%E2%9A%A1_Ch%E1%BA%A1y_trong_5_ph%C3%BAt-0f766e?style=for-the-badge" /></a>
  <a href="docs/HTTP_AUDIT.md"><img alt="HTTP audit" src="https://img.shields.io/badge/%F0%9F%93%8B_HTTP_AUDIT-0b6e8a?style=for-the-badge" /></a>
  <a href="docs/http-test.ps1"><img alt="Test script" src="https://img.shields.io/badge/%F0%9F%A7%AA_Raw--socket_tests-c28a13?style=for-the-badge" /></a>
</p>

---

> **TL;DR**
>
> - **Mục đích nghiệp vụ:** số hoá chấm công vào/ra, lịch sử, nghỉ phép, ca làm, ghi chú và quản trị nhân sự; dùng FaceID + GPS để giảm gian lận.
> - **Trọng tâm Lập trình mạng:** tự cài đặt **HTTP/1.1** trên **Socket TCP/IP**, tự parse request, tự build response, keep-alive, routing, JSON API, static file serving và các lớp bảo vệ giao thức.
> - **Bằng chứng:** **47/47 test raw-socket** vượt qua — xem [mục 8](#kiem-thu) và script [`docs/http-test.ps1`](docs/http-test.ps1).

---

<a id="quick-start"></a>

---

## ⚡ Chạy thử trong 5 phút

> **Điều kiện:** đã cài **JDK 17+** và **MySQL/MariaDB**; mở terminal tại thư mục gốc của project.
> Đây là đường chạy **web + server headless**, **không cần JavaFX**.

**Bước 1 — Lấy source**

```powershell
git clone https://github.com/Chamm286/HttpSocketChamCong-v2.git
cd HttpSocketChamCong-v2
```

**Bước 2 — Import database** (XAMPP MySQL thường ở cổng `3307`, MySQL cài trực tiếp thường `3306`)

```powershell
mysql -h 127.0.0.1 -P 3307 -u root -p -e "SOURCE database/chamcong_db.sql"
```

> Nếu MySQL của bạn chạy cổng `3306`, thay `-P 3307` bằng `-P 3306`.

**Bước 3 — Compile server headless** (bỏ qua JavaFX)

```powershell
Remove-Item -Recurse -Force bin -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force bin | Out-Null
Get-ChildItem -Recurse -Filter *.java src |
  Where-Object { $_.FullName -notmatch '\\client\\' -and $_.Name -ne 'ServerApp.java' } |
  ForEach-Object FullName | Set-Content -Encoding ascii sources-server.txt
javac --release 21 -encoding UTF-8 -d bin -cp "lib\mysql-connector-j-26.7.0.jar" @sources-server.txt
```

**Bước 4 — Chạy server**

```powershell
java -cp "bin;lib/mysql-connector-j-26.7.0.jar" com.httpchamcong.server.HttpSocketServer
```

**Bước 5 — Mở trình duyệt**

```text
http://localhost:2020/
```

**Bước 6 — Đăng nhập**

| Tài khoản | Mật khẩu | Vai trò |
|---|---|---|
| `Chamnee` | `12345678` | ADMIN |
| `pvkhai` | `12345678` | USER |

**Kết quả mong đợi**

```text
[SERVER] Started on port 2020 with 50 threads
[WEB] http://localhost:2020/  (web root: .../web)
```

> Gặp lỗi? Xem bảng [xử lý sự cố](#troubleshooting) ở mục 7.10.

<p align="center">
  <img src="docs/screenshots/web-dashboard-enterprise.png" alt="Dashboard quản trị" width="92%" />
</p>

---

<a id="muc-luc"></a>

---

## Mục lục

| # | Nội dung |
|---|----------|
| ⚡ | [Chạy thử trong 5 phút](#quick-start) |
| 1 | [Mục đích & bài toán nghiệp vụ](#muc-dich) |
| 2 | [Kiến trúc & luồng hoạt động](#kien-truc) |
| 3 | [Nghiệp vụ & quy tắc xử lý](#nghiep-vu) |
| 4 | [Giao thức sử dụng — trọng tâm môn học](#giao-thuc) |
| 5 | [Thiết kế dữ liệu](#du-lieu) |
| 6 | [Danh sách API](#api) |
| 7 | [Cài đặt & chạy chương trình](#chay) |
| 8 | [Kiểm thử raw-socket & bằng chứng](#kiem-thu) |
| 9 | [Kịch bản demo khi bảo vệ](#demo) |
| 10 | [Bộ câu hỏi bảo vệ chuyên sâu](#bao-ve) |
| 11 | [Giao diện](#giao-dien) |
| 12 | [Cấu trúc project](#cau-truc) |
| 13 | [Hạn chế & hướng phát triển](#han-che) |
| 14 | [Tác giả & license](#tac-gia) |

---

<a id="muc-dich"></a>

---

## 1. 🎯 MỤC ĐÍCH & BÀI TOÁN NGHIỆP VỤ

### 1.1. Mục đích của đề tài

Đề tài xây dựng một **hệ thống chấm công trực tuyến** theo mô hình **Client–Server**, trong đó phần giao tiếp mạng được **tự cài đặt từ đầu**:

- Server Java dùng `ServerSocket` / `Socket` thuần, tự đọc chuỗi byte TCP, tự parse **HTTP/1.1 request**, tự build **HTTP/1.1 response**.
- Web client (HTML/CSS/JS thuần) gọi API bằng `fetch()`; JavaFX client tự build request bằng socket để chứng minh phần lập trình mạng.
- Dữ liệu lưu trong **MySQL**, truy cập qua **JDBC**.

Mục tiêu kép:

1. **Nghiệp vụ:** thay sổ chấm công / file Excel bằng một hệ thống có phân quyền, lịch sử, thống kê, nghỉ phép, ca làm, ghi chú và xuất CSV.
2. **Kỹ thuật mạng:** vận dụng kiến thức **TCP/IP, socket, đa luồng, HTTP, REST, JSON, bảo mật giao thức** vào một sản phẩm chạy được thật.

### 1.2. Bài toán đặt ra

| Vấn đề thực tế | Giải pháp trong đồ án |
|---|---|
| Chấm công bằng giấy/Excel dễ sai, khó tổng hợp | Chấm công online, dữ liệu tập trung trong MySQL |
| Nhân viên sửa giờ trên máy cá nhân | Server là nguồn thời gian duy nhất, client không gửi giờ lên |
| Chấm công hộ / dùng ảnh thay người thật | FaceID thật + challenge một lần + liveness + faceToken dùng một lần |
| Khó biết ai đi muộn, ai vắng | Dashboard thống kê realtime, ngưỡng muộn `08:00:00` |
| Quản lý nghỉ phép rời rạc | Đơn nghỉ phép có trạng thái `PENDING` → `APPROVED` / `REJECTED` |
| Không có bằng chứng giao thức khi bảo vệ | Raw-socket test, Live JSON, log tầng TCP/HTTP trên Server Dashboard |

### 1.3. Trả lời nhanh khi thầy hỏi "mục đích đề tài là gì?"

> Đề tài của em là **hệ thống chấm công trực tuyến theo mô hình client–server**. Mục đích nghiệp vụ là số hoá việc chấm công vào/ra, quản lý lịch sử, nghỉ phép, ca làm và báo cáo cho doanh nghiệp. Mục đích học thuật là **tự cài đặt HTTP/1.1 trên Socket TCP/IP** — em tự parse request line, header, body, tự build status line, header, `Content-Length`, `Date`, keep-alive, tự định tuyến API và phục vụ file tĩnh, không dùng Tomcat/Spring. Vì vậy sản phẩm vừa có nghiệp vụ hoàn chỉnh, vừa chứng minh được kiến thức về giao thức mạng.

### 1.4. Phạm vi

- **2 vai trò nghiệp vụ:** `ADMIN` (quản trị) và nhân viên (`USER` cũ / `EMPLOYEE` mới). Tài khoản tự đăng ký luôn là `EMPLOYEE`.
- **2 client:** Web SPA (chính) và JavaFX Desktop (legacy/demo), **cả hai đều có form đăng ký** gọi `POST /api/register`.
- **10 bảng dữ liệu:** `users`, `face_profiles`, `face_challenges`, `face_sessions`, `face_tokens`, `face_verification_logs`, `chamcong`, `leave_requests`, `work_shifts`, `work_notes`.
- **Không dùng:** HTTPS/TLS, WebSocket, chunked request, pipelining, framework web phía server.
- **Có dùng:** TCP/IPv4–IPv6, HTTP/1.1, JSON, JDBC/MySQL protocol, CSV, MIME, browser `getUserMedia` / Geolocation API.

---

<a id="kien-truc"></a>

---

## 2. 🏗️ KIẾN TRÚC & LUỒNG HOẠT ĐỘNG

```mermaid
flowchart LR
    subgraph Client
        B["Web SPA<br/>HTML/CSS/JS + fetch()"]
        J["JavaFX Client<br/>tự build HTTP request"]
    end

    subgraph Server["Java Socket Server :2020"]
        L["ServerSocket.accept()<br/>ExecutorService 50 threads"]
        P["HttpRequestParser<br/>parse request"]
        R["Router<br/>auth + routing"]
        C["Controllers<br/>nghiệp vụ"]
        F["StaticFileHandler<br/>web/"]
        S["HttpResponseBuilder<br/>build response"]
    end

    DB[("MySQL<br/>chamcong_db")]

    B -->|"HTTP/1.1 over TCP"| L
    J -->|"HTTP/1.1 over TCP"| L
    L --> P --> R
    R --> C --> DB
    R --> F
    C --> S
    F --> S
    S -->|"HTTP/1.1 response"| B
    S -->|"HTTP/1.1 response"| J
```

### 2.1. Ánh xạ OSI / TCP-IP

| Tầng | Thành phần trong đồ án |
|---|---|
| Application (L7) | HTTP/1.1, JSON, REST routing, MIME, CSV |
| Presentation / Session | UTF-8, token Bearer, session trong bộ nhớ |
| Transport (L4) | TCP: `Socket`, `ServerSocket`, `setTcpNoDelay(true)`, keep-alive |
| Network (L3) | IPv4/IPv6, bind `::` (fallback `0.0.0.0`), hỗ trợ LAN |
| Data link / Physical | Wi-Fi/Ethernet của máy chạy server |

### 2.2. Luồng xử lý một request

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant S as ServerSocket
    participant T as ClientHandler (thread)
    participant P as HttpRequestParser
    participant R as Router
    participant D as DAO/MySQL

    C->>S: TCP connect :2020
    S->>T: pool.execute(ClientHandler)
    C->>T: HTTP/1.1 request (bytes)
    T->>P: parse(InputStream)
    P-->>T: method, path, headers, body, keepAlive
    T->>R: handle(request)
    R->>R: kiểm tra token / role
    R->>D: gọi nghiệp vụ (nếu cần)
    D-->>R: dữ liệu
    R-->>T: HttpResponseBuilder
    T->>C: status line + headers + body
    Note over T,C: Nếu keep-alive: đọc request tiếp theo trên cùng socket
```

### 2.3. Vì sao web client vẫn là "Lập trình mạng"?

Trình duyệt thay thế phần giao diện, nhưng **giao thức không thay đổi**: browser vẫn mở TCP socket tới cổng `2020`, gửi chuỗi HTTP/1.1 và nhận response do server Java tự build. Điểm tự cài đặt nằm ở **phía server** và ở **JavaFX client** (tự viết request bằng `SocketHttpClient`). Không có web server trung gian nào.

---

<a id="nghiep-vu"></a>

---

## 3. 🧩 NGHIỆP VỤ & QUY TẮC XỬ LÝ

### 3.1. Vai trò

| Vai trò | Quyền chính |
|---|---|
| `USER` | Đăng nhập, chấm công vào/ra, xem lịch sử & thống kê cá nhân, gửi/huỷ đơn nghỉ, đăng ký ca, ghi chú, đổi mật khẩu, FaceID |
| `ADMIN` | Toàn bộ quyền `USER` + dashboard, xem chấm công toàn công ty, quản lý nhân viên, duyệt đơn, giám sát online, xem ghi chú toàn công ty |

Mọi route `/api/admin/**` được chặn trước khi vào controller:

- Không có token / token sai → **401 Unauthorized**
- Có token nhưng role không phải `ADMIN` → **403 Forbidden**

### 3.2. Máy trạng thái chấm công

```mermaid
stateDiagram-v2
    [*] --> NOT_CHECKED_IN
    NOT_CHECKED_IN --> WORKING: POST /api/checkin<br/>kèm faceToken hợp lệ
    WORKING --> COMPLETED: POST /api/checkout<br/>kèm faceToken hợp lệ
    COMPLETED --> [*]
```

- Mỗi ngày mỗi nhân viên chỉ có **một bản ghi** — ràng buộc bởi khoá chính phức hợp `(username, work_date)`.
- Check-in lần 2 trong ngày → **400 Bad Request**.
- Check-out khi chưa check-in hoặc đã check-out → **400 Bad Request**.
- Thời gian vào/ra do **server** ghi nhận bằng `LocalTime.now()`, client không gửi giờ.
- `workedMinutes` được tính lại từ dữ liệu DB; ca qua đêm (giờ ra nhỏ hơn giờ vào) được cộng thêm 24 giờ.

### 3.3. Bảng quy tắc nghiệp vụ

| # | Quy tắc | Nơi xử lý | Phản hồi |
|---|---|---|---|
| 1 | Mỗi ngày chỉ check-in một lần | `ChamCongDAO.checkIn` + PK `(username, work_date)` | `400` nếu đã có |
| 2 | Không tin thời gian client | `ChamCongController` dùng `LocalTime.now()` | Luôn ghi giờ server |
| 3 | Check-out phải sau check-in | `ChamCongDAO.checkOut` | `400` nếu sai thứ tự |
| 4 | Đi muộn nếu giờ vào > `08:00:00` | `DashboardController` | Chỉ tính cho role `USER` |
| 5 | Vắng = tổng nhân viên − số người có mặt | `DashboardController` | `absent >= 0` |
| 6 | FaceID bắt buộc khi chấm công | `FaceAuthStore.consumeToken` | `400` nếu thiếu/sai/hết hạn |
| 7 | GPS chỉ kiểm tra miền giá trị | `ChamCongController` | `400` nếu lat/lng ngoài miền |
| 8 | Đơn nghỉ có 3 loại | `LeaveController` | `NGHI_PHEP`, `DI_MUON`, `CONG_TAC` |
| 9 | Trạng thái đơn | `LeaveDAO` | `PENDING`, `APPROVED`, `REJECTED` |
| 10 | Chỉ huỷ đơn của mình và đang `PENDING` | `LeaveController.delete` | `403` / `400` |
| 11 | Ca làm có 3 loại | `WorkShiftController` | `SANG`, `CHIEU`, `TOI` |
| 12 | Không đăng ký trùng ca | `WorkShiftDAO.exists` | `409 Conflict` |
| 13 | Online nếu có request trong 30 giây | `ClientManager` | Tự chuyển `OFFLINE` |
| 14 | Ngày phải đúng `yyyy-MM-dd` | `ValidationUtil.isIsoDate` | `400` nếu sai |

### 3.4. Luồng FaceID + GPS

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant S as Server
    participant DB as MySQL

    B->>S: POST /api/face/challenge {action:"CHECKIN"}
    S-->>B: challengeId, expiresIn=120s
    B->>B: getUserMedia() + face-api.js<br/>detect face + 128D descriptor + blink liveness
    B->>S: POST /api/face/verify {challengeId, descriptor, livenessScore, detectionScore, image}
    S->>S: consume challenge (một lần, đúng user/action)
    S->>S: kiểm tra 128 chiều, liveness >= 0.60, detection >= 0.50
    S->>DB: lần đầu: lưu descriptor; lần sau: so Euclidean <= 0.58
    S-->>B: verified=true + faceToken (một lần, TTL 120s)
    B->>S: POST /api/checkin {faceToken, lat, lng}
    S->>S: consumeToken(user, "CHECKIN", faceToken)
    S->>DB: INSERT chamcong (giờ server, GPS, face score, liveness)
    S-->>B: 200 + status WORKING
```

**Điểm chống gian lận quan trọng:**

- Server **không tin** cờ `faceVerified` do client gửi; chỉ chấp nhận `faceToken` do `/api/face/verify` cấp.
- `challenge` và `faceToken` đều **dùng một lần**, gắn với `username` + `action` (`CHECKIN`/`CHECKOUT`), hết hạn sau **120 giây**.
- Descriptor phải đúng **128 chiều**, không chứa `NaN`/`Infinity`, mỗi giá trị `|v| <= 3.0`.
- Ảnh minh chứng phải là data URL JPEG/PNG, giới hạn kích thước.
- Lần quét đầu tiên sẽ **tự đăng ký** mẫu khuôn mặt; các lần sau so khớp với ngưỡng Euclidean `0.58`.
- GPS lấy từ browser, server chỉ kiểm tra miền giá trị; **chưa kiểm tra bán kính geofence** (ghi rõ ở mục 13).

### 3.5. Nghỉ phép, ca làm, ghi chú

- **Nghỉ phép:** nhân viên gửi đơn với `startDate`, `endDate`, `reason`, `leaveType`; admin duyệt/từ chối. Chỉ đơn `PENDING` của chính mình mới được huỷ.
- **Ca làm:** nhân viên đăng ký theo ngày + loại ca; trùng ca trả `409`; admin xem toàn bộ.
- **Ghi chú:** lưu nội dung + kế hoạch theo ngày; nhân viên xem của mình, admin xem toàn công ty.
- **Xuất CSV:** trả `text/csv` + `Content-Disposition: attachment`, có escape dấu phẩy và dấu nháy.

---

<a id="giao-thuc"></a>

---

## 4. 🌐 GIAO THỨC SỬ DỤNG — TRỌNG TÂM MÔN HỌC

### 4.1. Bảng tổng hợp

| Tầng / nhóm | Giao thức / chuẩn | Dùng ở đâu | Ghi chú |
|---|---|---|---|
| Transport | **TCP/IP** | `ServerSocket`, `Socket` cổng `2020` | Kết nối có định hướng, tin cậy, đúng thứ tự |
| Application | **HTTP/1.1** | Toàn bộ API + file tĩnh | Tự parse/build, keep-alive, HEAD, OPTIONS |
| Application | **JSON** | Body request/response | Tự serialize/escape bằng `JsonUtil` |
| Application | **MIME** | `Content-Type` cho HTML/CSS/JS/JSON/CSV/ảnh | `text/html`, `text/css`, `application/json`… |
| Application | **CSV** | `GET /api/export/csv` | Escape dấu `,` và `"` |
| Data | **JDBC + MySQL protocol** | `DBConnection`, các DAO | MySQL 8/MariaDB, cổng `3307` → `3306` |
| Network | **IPv4 / IPv6** | Bind `::` fallback `0.0.0.0` | Hỗ trợ truy cập LAN |
| Network | **DNS** | `localhost`, tên miền LAN | Phân giải tên miền do OS/browser |
| Browser API | `getUserMedia`, `Geolocation` | Camera + GPS | Là Web API, không phải giao thức tầng mạng |
| **Không dùng** | HTTPS/TLS, WebSocket, FTP, SMTP | — | Giới hạn có chủ đích của đồ án |

### 4.2. Vì sao chọn TCP, không chọn UDP?

- HTTP cần **tin cậy, đúng thứ tự, không mất gói**: request/response phải đến đủ byte.
- TCP cung cấp sẵn connection-oriented, retransmission, flow control, congestion control.
- UDP phù hợp game/streaming/realtime hơn; nếu dùng UDP phải tự cài reliability, ordering, retransmission — không phù hợp mục tiêu đồ án.
- HTTP/1.1 là giao thức **request–response** trên TCP, đúng mô hình client–server của đề tài.

### 4.3. HTTP/1.1 tự cài đặt

#### 4.3.1. Cấu trúc message

```http
POST /api/login HTTP/1.1
Host: localhost:2020
Content-Type: application/json; charset=UTF-8
Content-Length: 44
Connection: keep-alive

{"username":"Chamnee","password":"12345678"}
```

```http
HTTP/1.1 200 OK
Server: JavaChamCongServer/1.1
Date: Fri, 11 Dec 2026 12:00:00 GMT
Content-Type: application/json; charset=UTF-8
Content-Length: 287
Connection: keep-alive
Keep-Alive: timeout=30, max=99

{"token":"12345678-1234-1234-1234-123456789012","user":{"username":"Chamnee","fullName":"Nguyễn Thị Bích Trâm","role":"ADMIN","department":"Phòng Kỹ thuật","phone":"0901 234 567","avatarUrl":"https://ui-avatars.com/api/?name=Nguyen+Thi+Bich+Tram&background=0f4c75&color=fff"}}
```

Các điểm kỹ thuật:

- Request line đúng 3 phần: `METHOD SP request-target SP HTTP-version`.
- Header kết thúc bằng **CRLF CRLF** (`\r\n\r\n`).
- `Content-Length` tính bằng **byte UTF-8**, không phải số ký tự — quan trọng với tiếng Việt.
- Response header dùng ISO-8859-1, body dùng UTF-8.
- `Date` theo **RFC 1123 IMF-fixdate**, GMT.
- `204`, `304`, `1xx`: **không body, không `Content-Length`**.
- `HEAD`: gửi header như `GET` (kể cả `Content-Length` của GET) nhưng không gửi body.

#### 4.3.2. Những gì server tự làm

| Hạng mục | Cài đặt trong code |
|---|---|
| Request line | `HttpRequestParser`: tách đúng 3 phần, validate method token |
| HTTP version | Chỉ nhận `HTTP/1.1`; version khác → `505` |
| `Host` | Bắt buộc với HTTP/1.1; thiếu/rỗng → `400`; trùng → `400` |
| Header syntax | Validate `tchar`; obs-fold (dòng bắt đầu SP/HTAB) → `400` |
| Header name | Không phân biệt hoa/thường (`equalsIgnoreCase`) |
| `Content-Length` | Đọc body theo byte; trùng lệch → `400`; âm → `400`; > 1MB → `413` |
| Header size | > 64KB → `431` |
| `Transfer-Encoding` | Chưa hỗ trợ chunked → `501`; TE + CL → `400` (chống smuggling) |
| Body | Đọc đủ `Content-Length`; thiếu byte → `400` |
| Kết nối | HTTP/1.1 mặc định keep-alive; `Connection: close` để đóng |
| Giới hạn kết nối | Tối đa 100 request/kết nối, idle timeout 30 giây |
| Response | Tự build status line, `Server`, `Date`, `Content-Length`, `Connection` |
| `204` / `304` | Tự loại body + `Content-Length` + `Content-Type` |
| `HEAD` | Router map HEAD → GET; `ClientHandler` chặn ghi body |
| `OPTIONS` | `204` + `Allow` toàn cục |
| `405` | Kèm `Allow` đúng route |
| Lỗi parse | Trả response lỗi chuẩn thay vì đóng socket im lặng |
| File tĩnh | MIME map, `Cache-Control`, `X-Content-Type-Options: nosniff` |
| Chống traversal | Chặn `..`, `\`, NUL; `normalize()` + kiểm tra `startsWith(root)` |

#### 4.3.3. Keep-alive hoạt động thế nào?

```text
Client mở 1 TCP connection
  ├─ request 1  → response 1  (Connection: keep-alive, Keep-Alive: timeout=30, max=99)
  ├─ request 2  → response 2
  ├─ ...
  └─ request N  → response N  (Connection: close, hoặc quá 30s idle, hoặc quá 100 request)
```

- `ClientHandler` giữ vòng lặp đọc request trên cùng `Socket`.
- `setSoTimeout(30_000)` đóng kết nối nếu client idle quá 30 giây.
- `setTcpNoDelay(true)` giảm latency cho request nhỏ.
- `MAX_REQUESTS_PER_CONNECTION = 100` tránh giữ thread vô hạn.
- Mỗi kết nối chiếm **một thread** trong pool 50 thread (blocking I/O).

#### 4.3.4. Mã trạng thái đã dùng

| Mã | Khi nào |
|---|---|
| `200 OK` | Ping, login, today, history, check-in/out thành công, admin data |
| `201 Created` | Đăng ký tài khoản thành công, tạo đơn nghỉ, đăng ký ca |
| `204 No Content` | `OPTIONS`, xoá đơn/ca/ghi chú thành công |
| `400 Bad Request` | JSON/ngày/GPS sai, check-in trùng, thiếu faceToken, body timeout, parse lỗi |
| `401 Unauthorized` | Thiếu/sai token — kèm `WWW-Authenticate: Bearer` |
| `403 Forbidden` | Không đủ quyền (nhân viên gọi route ADMIN) |
| `404 Not Found` | Endpoint/file không tồn tại, không tìm thấy bản ghi |
| `405 Method Not Allowed` | Sai method + header `Allow` |
| `409 Conflict` | Đăng ký trùng username/email, đăng ký trùng ca, phiên FaceID đã xử lý |
| `413 Payload Too Large` | Body > 1MB |
| `431 Request Header Fields Too Large` | Header > 64KB |
| `500 Internal Server Error` | Lỗi DB/ngoại lệ chưa xử lý |
| `501 Not Implemented` | Method lạ (TRACE/CONNECT…), `Transfer-Encoding: chunked` |
| `505 HTTP Version Not Supported` | Không phải HTTP/1.1, gồm cả HTTP/1.0 |

> **Lưu ý:** check-in/check-out trả **`200 OK`**, không phải `201`, vì bản ghi được tạo/cập nhật trong cùng một tài nguyên "trạng thái hôm nay" và response trả về trạng thái đó.

### 4.4. JSON

- Dùng JSON cho body request/response vì nhẹ, dễ đọc, JavaScript parse native.
- `JsonUtil` tự escape `"`, `\`, newline, tab, ký tự điều khiển.
- Hỗ trợ đọc string, double, mảng double (descriptor 128 chiều).
- **Giới hạn:** đây là parser nhẹ phục vụ schema cố định, không phải JSON parser đầy đủ theo RFC 8259 (không hỗ trợ mọi cấu trúc lồng phức tạp).

### 4.5. JDBC & MySQL protocol

- Driver: `mysql-connector-j-26.7.0.jar`; URL có `useUnicode=true&characterEncoding=UTF-8&serverTimezone=Asia/Ho_Chi_Minh`.
- Server tự thử `localhost:3307` trước, fallback `localhost:3306` (XAMPP).
- Có thể override bằng `-Dchamcong.db.url=...` hoặc biến môi trường `CHAMCONG_DB_URL`.
- Hầu hết truy vấn dùng `PreparedStatement` để bind tham số; một số `SELECT` tĩnh không có input người dùng dùng `Statement`.
- Mỗi thao tác mở/đóng `Connection` qua try-with-resources; **chưa dùng connection pool** (ghi ở mục 13).

### 4.6. CSV & MIME

- `GET /api/export/csv` trả `text/csv; charset=UTF-8` + `Content-Disposition: attachment; filename="chamcong_YYYY-MM-DD.csv"`.
- Escape trường có dấu `,` hoặc `"` theo quy ước CSV.
- `StaticFileHandler` map MIME cho HTML, CSS, JS, JSON, SVG, PNG, JPEG, WOFF2, model JSON…

### 4.7. Những giao thức **không** dùng (và vì sao)

| Giao thức | Không dùng vì |
|---|---|
| **HTTPS/TLS** | Đồ án yêu cầu TCP socket thuần; thêm TLS sẽ che mất phần raw HTTP cần trình diễn |
| **WebSocket** | Nhu cầu hiện tại là request–response; polling đủ cho FaceID desktop bridge |
| **HTTP/2, HTTP/3** | Phức tạp hơn (binary framing, multiplexing, QUIC); HTTP/1.1 là trọng tâm môn học |
| **FTP/SMTP** | Không thuộc nghiệp vụ chấm công |
| **Chunked request** | Client luôn gửi `Content-Length`; server trả `501` nếu gặp chunked |
| **Absolute-form target** | Chỉ hỗ trợ origin-form (`/api/...`); dạng `GET http://host/path HTTP/1.1` trả `400` |
| **HTTP/1.0** | Server chỉ nhận `HTTP/1.1`; request HTTP/1.0 trả `505` |

### 4.8. Phòng thủ giao thức

| Tấn công / lỗi | Cách chặn |
|---|---|
| Thiếu `Host` | `400` — bắt buộc với HTTP/1.1 |
| Trùng `Host` | `400` — chống host confusion |
| Request smuggling `TE + CL` | `400` trước khi xử lý chunked |
| Header injection (`\r\n` trong value) | Response builder loại CR/LF; parser từ chối control char |
| Header folding (obs-fold) | `400` |
| Body quá lớn | `413` (>1MB), header `431` (>64KB) |
| Path traversal (`../`) | Chặn `..`, `\`, NUL; normalize + root check |
| Lộ token trong log/trace | `getRawRequestRedacted()` che `Authorization`, `Cookie` |
| Replay FaceID | Challenge + faceToken dùng một lần, TTL 120s, gắn user/action |
| Gian lận cờ `faceVerified` | Server bỏ qua cờ client, chỉ tin `faceToken` |
| SQL injection | `PreparedStatement` cho truy vấn có tham số |

### 4.9. Giới hạn giao thức có chủ đích

- Không TLS → dữ liệu truyền thô trên LAN.
- Không chunked/pipelining → đơn giản hoá parser, đủ cho client hiện tại.
- Blocking I/O + pool 50 thread → số kết nối đồng thời bị giới hạn; request vượt pool phải chờ trong queue.
- Không nén `gzip`, không `ETag`/`If-None-Match`.
- `Date` lấy giờ hệ thống server, chưa đồng bộ NTP.

---

<a id="du-lieu"></a>

---

## 5. 🗄️ THIẾT KẾ DỮ LIỆU

```mermaid
erDiagram
    users ||--o| face_profiles : "1-0..1"
    users ||--o{ chamcong : "chấm công"
    users ||--o{ leave_requests : "gửi đơn"
    users ||--o{ work_shifts : "đăng ký ca"
    users ||--o{ work_notes : "ghi chú"

    users {
        varchar username PK
        varchar password
        varchar full_name
        varchar role
        varchar department
        varchar phone
    }
    face_profiles {
        varchar username PK, FK
        text descriptor
        double liveness_score
    }
    chamcong {
        varchar username PK, FK
        date work_date PK
        time check_in
        time check_out
        boolean checkin_face_verified
    }
    leave_requests {
        int id PK
        varchar username FK
        date start_date
        date end_date
        varchar leave_type
        varchar status
    }
    work_shifts {
        int id PK
        varchar username FK
        date shift_date
        varchar shift_type
    }
    work_notes {
        int id PK
        varchar username FK
        date note_date
        text content
    }
```

| Bảng | Vai trò | Ràng buộc đáng chú ý |
|---|---|---|
| `users` | Tài khoản, họ tên, role, phòng ban | PK `username` |
| `face_profiles` | Mẫu sinh trắc học 128D | PK/FK `username`, `ON DELETE CASCADE` |
| `chamcong` | Bản ghi chấm công theo ngày | **PK `(username, work_date)`** chống trùng |
| `leave_requests` | Đơn nghỉ / đi muộn / công tác | FK `username`, trạng thái `PENDING/APPROVED/REJECTED` |
| `work_shifts` | Ca làm theo ngày | FK `username`, loại `SANG/CHIEU/TOI` |
| `work_notes` | Ghi chú công việc | FK `username`, nội dung + kế hoạch |

---

<a id="api"></a>

---

## 6. 🔌 DANH SÁCH API

### 6.1. Xác thực & hệ thống

| Method | Endpoint | Mô tả | Auth |
|---|---|---|---|
| `POST` | `/api/login` | Đăng nhập, trả token + user | — |
| `POST` | `/api/logout` | Đăng xuất, xoá session | ✅ |
| `GET` | `/api/ping` | Health check | — |
| `GET` | `/api/profile` | Thông tin tài khoản | ✅ |
| `POST` | `/api/change-password` | Đổi mật khẩu | ✅ |
| `POST` | `/api/register` | Đăng ký tài khoản nhân viên (201/400/409) | — |

#### 6.1.1. Đăng ký tài khoản — `POST /api/register`

**Request JSON** (web và desktop dùng cùng API):

```json
{
  "username": "nhanvien01",
  "password": "Secret123",
  "fullName": "Nguyễn Văn A",
  "email": "nhanvien01@congty.vn",
  "role": "EMPLOYEE"
}
```

- `username`: 3–32 ký tự, chỉ chữ/số/`.`/`_`/`-`; unique.
- `password`: 6–128 ký tự; server băm PBKDF2 trước khi ghi MySQL.
- `fullName`: bắt buộc, tối đa 100 ký tự.
- `email`: bắt buộc, đúng định dạng, unique.
- `role`: tùy chọn; **mọi tài khoản tự đăng ký đều lưu `EMPLOYEE`**. Gửi `ADMIN` bị từ chối `400`; các role khác bị bỏ qua.

**Response thành công — `201 Created`:**

```json
{"message":"Dang ky thanh cong","userId":7}
```

**Lỗi:**

| Trường hợp | Status | Body |
|---|---|---|
| Thiếu trường bắt buộc | `400` | `{"error":"Thieu username, password, fullName hoac email"}` |
| Email sai định dạng | `400` | `{"error":"Email khong dung dinh dang"}` |
| Mật khẩu < 6 ký tự | `400` | `{"error":"Mat khau phai tu 6 den 128 ky tu"}` |
| Tự đăng ký ADMIN | `400` | `{"error":"Khong duoc tu dang ky tai khoan ADMIN"}` |
| Trùng username | `409` | `{"error":"Username da ton tai"}` |
| Trùng email | `409` | `{"error":"Email da duoc su dung"}` |

**Luồng client:** cả web và desktop validate phía client → gửi HTTP `POST` JSON → hiển thị thông báo lỗi rõ ràng hoặc thông báo thành công → quay lại form đăng nhập với `username` được điền sẵn.

> Đã kiểm thử thật trên MariaDB 3307: đăng ký mới trả `201` + `userId`, đăng nhập lại trả `200`, bản ghi trong MySQL có `role=EMPLOYEE` và mật khẩu dạng `pbkdf2_sha256$...`; trùng username/email trả `409`; thiếu password/email sai trả `400`.

### 6.2. Chấm công

| Method | Endpoint | Mô tả | Auth |
|---|---|---|---|
| `GET` | `/api/attendance/today` (alias `/api/today`) | Trạng thái hôm nay | ✅ |
| `POST` | `/api/checkin` | Check-in + `faceToken` (FaceID) **hoặc** `password` (dự phòng), `lat`, `lng`, `note` | ✅ |
| `POST` | `/api/checkout` | Check-out + `faceToken` (FaceID) **hoặc** `password` (dự phòng) | ✅ |
| `GET` | `/api/history` | Lịch sử, lọc `from`, `to`, `user`, `page`, `limit` | ✅ |
| `GET` | `/api/export/csv` | Xuất CSV | ✅ |

> **Hai phương thức chấm công:** FaceID là phương thức chính (camera + blink liveness + `faceToken` dùng một lần). Khi camera/FaceID không khả dụng, client có thể gửi mật khẩu đăng nhập để server tự xác minh bằng `UserDAO`:
>
> ```json
> {"password":"12345678","lat":10.7769,"lng":106.7009,"note":"Camera khong mo duoc"}
> ```
>
> Server không tin cờ `faceVerified` do client gửi. Với FaceID, response có `"authMethod":"FACEID"` và DB ghi `checkin_face_verified=1`/`checkout_face_verified=1`. Với mật khẩu dự phòng, response có `"authMethod":"PASSWORD"`, DB ghi `..._face_verified=0`, và ghi chú có marker `Xac thuc bang mat khau du phong`. Cả hai đường đều ghi audit log.

### 6.3. FaceID

| Method | Endpoint | Mô tả | Auth |
|---|---|---|---|
| `GET` | `/api/face/status` | Đã đăng ký khuôn mặt chưa | ✅ |
| `POST` | `/api/face/challenge` | Cấp challenge một lần | ✅ |
| `POST` | `/api/face/verify` | Xác thực/đăng ký + cấp `faceToken` | ✅ |
| `POST` | `/api/face/reset` | Xoá mẫu để đăng ký lại | ✅ |
| `POST` | `/api/face/desktop/start` | Tạo phiên quét cho Desktop | ✅ |
| `GET` | `/api/face/desktop/context` | Context trang quét | — |
| `POST` | `/api/face/desktop/verify` | Xác thực từ trang quét | — |
| `GET` | `/api/face/desktop/result` | Desktop poll kết quả | ✅ |

### 6.4. Nghỉ phép, ca làm, ghi chú

| Method | Endpoint | Mô tả | Auth |
|---|---|---|---|
| `GET` / `POST` | `/api/leaves` | Danh sách (ADMIN) / gửi đơn | ✅ |
| `POST` | `/api/leave-request`, `/api/leave-requests` | Gửi đơn (alias) | ✅ |
| `GET` | `/api/leave-list` | Đơn của chính mình | ✅ |
| `GET` / `DELETE` | `/api/leaves/{id}` | Xem / huỷ đơn | ✅ |
| `PUT` / `POST` | `/api/leave/approve` | Duyệt / từ chối | ✅ ADMIN |
| `POST` | `/api/admin/leave/update` | Duyệt / từ chối (route cũ) | ✅ ADMIN |
| `GET` | `/api/work-shifts/list` | Danh sách ca | ✅ |
| `POST` | `/api/work-shifts/register` | Đăng ký ca | ✅ |
| `DELETE` | `/api/work-shifts/{id}` | Xoá ca | ✅ |
| `GET` | `/api/admin/work-shifts` | Toàn bộ ca (ADMIN) | ✅ ADMIN |
| `POST` | `/api/notes/save` | Lưu ghi chú | ✅ |
| `GET` | `/api/notes/my`, `/api/notes/today` | Ghi chú của mình | ✅ |
| `GET` | `/api/notes/all` | Ghi chú toàn công ty | ✅ ADMIN |
| `DELETE` | `/api/notes/{id}` | Xoá ghi chú | ✅ |

### 6.5. Quản trị

| Method | Endpoint | Mô tả | Auth |
|---|---|---|---|
| `GET` | `/api/dashboard/stats` | Tổng NV, đi làm, vắng, muộn, online | ✅ ADMIN |
| `GET` | `/api/admin/all` | Toàn bộ chấm công | ✅ ADMIN |
| `GET` / `POST` | `/api/admin/users` | Danh sách / thêm nhân viên | ✅ ADMIN |
| `PATCH` / `DELETE` | `/api/admin/users/{username}` | Sửa / xoá nhân viên | ✅ ADMIN |
| `GET` | `/api/admin/leaves` | Đơn nghỉ toàn công ty | ✅ ADMIN |
| `GET` | `/api/admin/clients` (alias `/api/admin/monitor`) | Giám sát online/IP/request | ✅ ADMIN |

### 6.6. File tĩnh & tải file

| Method | Endpoint | Mô tả |
|---|---|---|
| `GET` | `/` | `web/index.html` |
| `GET` | `/assets/*` | CSS / JS / model / vendor |
| `GET` | `/face-scan.html` | Trang quét FaceID cho Desktop bridge |
| `GET` / `HEAD` | `/files/{filename}` | Tải file trong `web/assets` kèm `Content-Disposition` |
| `OPTIONS` | `*` | `204` + `Allow: GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS` |

**Quy ước method:**

- `GET`: đọc dữ liệu, an toàn, không thay đổi trạng thái.
- `POST`: tạo mới / hành động (login, check-in, gửi đơn).
- `PATCH`: cập nhật một phần (sửa user).
- `DELETE`: xoá tài nguyên.
- `HEAD`: giống GET nhưng không body.
- `OPTIONS`: hỏi method được hỗ trợ.

---

<a id="chay"></a>

---

## 7. 🛠️ CÀI ĐẶT & CHẠY CHƯƠNG TRÌNH

> Phần này hướng dẫn từ máy trắng đến lúc mở được giao diện. Nếu chỉ muốn chạy nhanh, dùng [⚡ Chạy thử trong 5 phút](#quick-start); phần dưới giải thích từng bước và cách xử lý lỗi.

### 7.1. Yêu cầu môi trường

| Thành phần | Bắt buộc | Phiên bản / ghi chú |
|---|:---:|---|
| **JDK** | Required | Java 17 for web headless; Java 21 for JavaFX Dashboard/Desktop; install both `java` and `javac` |
| **MySQL / MariaDB** | ✅ | MySQL 8+ hoặc MariaDB 10.4+; XAMPP dùng cổng `3307` |
| **MySQL Connector/J** | ✅ | Đã có tại `lib/mysql-connector-j-26.7.0.jar` |
| **Trình duyệt** | ✅ | Chrome, Edge hoặc Firefox |
| **JavaFX SDK 21.0.5** | ❌ chỉ desktop | Cần nếu chạy `ServerApp` / `ClientApp`; **không cần** cho web headless |

Kiểm tra nhanh:

```powershell
java -version
javac -version
mysql --version
```

Nếu PowerShell báo `mysql` không tồn tại, dùng đường dẫn XAMPP:

```powershell
& "C:\xampp\mysql\bin\mysql.exe" --version
```

> **Về JavaFX:** repo không commit toàn bộ SDK vì dung lượng lớn. Nếu cần chạy Dashboard/Desktop Client, tải **JavaFX 21.0.5** từ [Gluon](https://gluonhq.com/products/javafx/), giải nén để có đúng đường dẫn `lib/javafx-sdk-21.0.5/lib/javafx.controls.jar`.

> **Hệ điều hành:** các lệnh bên dưới viết cho **Windows/PowerShell**. Trên Linux/macOS, thay dấu `;` trong classpath bằng `:` và dùng `:` cho `--module-path` nếu cần.

### 7.2. Lấy source code

```powershell
git clone https://github.com/Chamm286/HttpSocketChamCong-v2.git
cd HttpSocketChamCong-v2
```

Nếu đã có source, bỏ qua bước này và mở terminal tại thư mục gốc project.

<a id="import-db"></a>

### 7.3. Import database

Chọn đúng cổng MySQL đang chạy:

```powershell
# XAMPP MySQL (thường 3307)
mysql -h 127.0.0.1 -P 3307 -u root -p -e "SOURCE database/chamcong_db.sql"

# MySQL cài trực tiếp (thường 3306)
mysql -h 127.0.0.1 -P 3306 -u root -p -e "SOURCE database/chamcong_db.sql"
```

Nếu `mysql` không có trong PATH:

```powershell
& "C:\xampp\mysql\bin\mysql.exe" -h 127.0.0.1 -P 3307 -u root -p -e "SOURCE database/chamcong_db.sql"
```

Kiểm tra database đã tạo:

```powershell
mysql -h 127.0.0.1 -P 3307 -u root -p -e "USE chamcong_db; SHOW TABLES;"
```

Kỳ vọng có **10 bảng**:

```text
users, face_profiles, face_challenges, face_sessions, face_tokens,
face_verification_logs, chamcong, leave_requests, work_shifts, work_notes
```

Nếu database đã import từ bản cũ (chưa có `users.id`, `users.email`, role `EMPLOYEE`), chạy migration một lần:

```powershell
mysql -h 127.0.0.1 -P 3307 -u root chamcong_db < database/migration_register.sql
```

> File `chamcong_db.sql` là bản cài mới đầy đủ; `migration_register.sql` chỉ dùng để nâng cấp database cũ.

> ⚠️ File SQL có `DROP DATABASE chamcong_db` — **chạy lại sẽ xoá dữ liệu hiện có**. Sao lưu trước nếu cần.

### 7.4. Cấu hình kết nối database

Server tự thử `localhost:3307` trước, sau đó `localhost:3306`; mặc định user `root`, mật khẩu rỗng.

| System property | Biến môi trường | Mặc định |
|---|---|---|
| `-Dchamcong.db.url=` | `CHAMCONG_DB_URL` | tự thử `3307` → `3306` |
| `-Dchamcong.db.user=` | `CHAMCONG_DB_USER` | `root` |
| `-Dchamcong.db.password=` | `CHAMCONG_DB_PASSWORD` | rỗng |
| `-Dchamcong.web.dir=` | `CHAMCONG_WEB_DIR` | tự tìm thư mục `web/` |

Ví dụ chỉ định MySQL cổng `3306` và mật khẩu:

```powershell
java -Dchamcong.db.url="jdbc:mysql://127.0.0.1:3306/chamcong_db?useUnicode=true&characterEncoding=UTF-8&serverTimezone=Asia/Ho_Chi_Minh&useSSL=false&allowPublicKeyRetrieval=true" `
     -Dchamcong.db.user=root -Dchamcong.db.password=your_password `
     -cp "bin;lib/mysql-connector-j-26.7.0.jar" com.httpchamcong.server.HttpSocketServer
```

### 7.5. Compile

#### Cách A — Headless, chỉ chạy web (khuyến nghị)

Không cần JavaFX. Cách này compile server + controller + DAO + model + util, bỏ hai file giao diện desktop và `ServerApp`:

```powershell
Remove-Item -Recurse -Force bin -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force bin | Out-Null

Get-ChildItem -Recurse -Filter *.java src |
  Where-Object { $_.FullName -notmatch '\\client\\' -and $_.Name -ne 'ServerApp.java' } |
  ForEach-Object FullName | Set-Content -Encoding ascii sources-server.txt

javac --release 21 -encoding UTF-8 -d bin -cp "lib\mysql-connector-j-26.7.0.jar" @sources-server.txt
```

#### Cách B — Full, có JavaFX Dashboard + Desktop Client

Cần JavaFX SDK đúng đường dẫn. Chạy trong **Command Prompt (cmd)** vì dùng dấu `^` nối dòng:

```bat
dir /s /b src\*.java > sources-all.txt

javac --release 21 -encoding UTF-8 -d bin ^
  --module-path "lib\javafx-sdk-21.0.5\lib" ^
  --add-modules javafx.controls,javafx.fxml ^
  -cp "lib\mysql-connector-j-26.7.0.jar;lib\ikonli-core-12.3.1.jar;lib\ikonli-javafx-12.3.1.jar;lib\ikonli-fontawesome5-pack-12.3.1.jar;lib\ikonli-fontawesome-pack-12.3.1.jar" ^
  @sources-all.txt
```

[`run.bat`](run.bat) tạo **cả hai** danh sách `sources-all.txt` và `sources-server.txt`, compile full rồi **chỉ mở Server Dashboard**. Script **không** tự bật ServerSocket/MySQL, **không** tự mở client — người dùng bấm **BẬT SERVER** trên UI. `run.bat` bắt buộc có JavaFX SDK.

### 7.6. Chạy server

**Cách A — Headless (web + API, không cần JavaFX):**

```powershell
java -cp "bin;lib/mysql-connector-j-26.7.0.jar" com.httpchamcong.server.HttpSocketServer
```

> **Linux/macOS:** thay dấu `;` trong classpath bằng `:`, ví dụ `-cp "bin:lib/mysql-connector-j-26.7.0.jar"`.

Log khởi động mong đợi:

```text
[SERVER] Started on port 2020 with 50 threads
[WEB] http://localhost:2020/  (web root: .../web)
```

**Cách B — Server Dashboard JavaFX (xem log realtime, Clients, Live JSON):**

```powershell
java --module-path "lib/javafx-sdk-21.0.5/lib" --add-modules javafx.controls,javafx.fxml `
  -cp "bin;lib/mysql-connector-j-26.7.0.jar;lib/ikonli-core-12.3.1.jar;lib/ikonli-javafx-12.3.1.jar;lib/ikonli-fontawesome5-pack-12.3.1.jar;lib/ikonli-fontawesome-pack-12.3.1.jar" `
  com.httpchamcong.server.ServerApp
```

→ bấm **BẬT SERVER** để mở `ServerSocket` TCP + kết nối MySQL. Server Dashboard mở ở trạng thái **SERVER: OFF / DB: Disconnected** và **không** tự kết nối database. Nút **TẮT SERVER** đóng cổng TCP, đóng các kết nối keep-alive và ngắt DB.

**Cách C — JavaFX Desktop Client (legacy/demo, tự build HTTP request bằng socket):**

```powershell
java --module-path "lib/javafx-sdk-21.0.5/lib" --add-modules javafx.controls,javafx.fxml `
  -cp "bin;lib/mysql-connector-j-26.7.0.jar;lib/ikonli-core-12.3.1.jar;lib/ikonli-javafx-12.3.1.jar;lib/ikonli-fontawesome5-pack-12.3.1.jar;lib/ikonli-fontawesome-pack-12.3.1.jar" `
  com.httpchamcong.client.ClientApp
```

Trỏ client sang máy khác:

```powershell
java -Dchamcong.server.host=192.168.1.100 -Dchamcong.server.port=2020 ...
```

> Server luôn lắng nghe cổng **2020** (`HttpSocketServer.PORT`). Chỉ chạy **một** tiến trình server trên máy để tránh `Address already in use`.

#### 7.6.1. Trạng thái Server OFF (bắt buộc của đồ án)

Khi mới mở Dashboard hoặc sau khi bấm **TẮT SERVER**:

- **Không** có `ServerSocket`, cổng `2020` không listen → client gọi API nhận **Connection Refused**.
- `DBConnection` chưa `initialize()` → mọi `getConnection()` ném `SQLException`, nên **không có truy vấn MySQL** nào chạy.
- Không có dữ liệu giả/in-memory được trả về.
- Dashboard hiển thị **SERVER: OFF**, **DB: Disconnected**, `Clients: 0`.

`run.bat` chỉ compile và mở Dashboard; **không** truyền `--autostart`, không tự gọi `server.start()`.

### 7.7. Mở web client & đăng nhập

```text
http://localhost:2020/
```

Web client được phục vụ bởi chính server Java — **không cần Apache/Nginx**. Nếu server chạy đúng, trang đăng nhập hiện ra ngay.

| Username | Password | Vai trò | Họ tên | Phòng ban |
|---|---|---|---|---|
| **Chamnee** | `12345678` | **ADMIN** | Nguyễn Thị Bích Trâm | Phòng Kỹ thuật |
| pvkhai | `12345678` | USER | Phan Văn Khải | Phòng Kỹ thuật |
| ttbtram | `12345678` | USER | Trần Thị Bích Trâm | Phòng Kinh doanh |
| lhcuong | `12345678` | USER | Lê Hoàng Cường | Phòng Kỹ thuật |
| ptdung | `12345678` | USER | Phạm Thị Dung | Phòng Nhân sự |
| vmduc | `12345678` | USER | Võ Minh Đức | Phòng Chăm sóc khách hàng |

> Mật khẩu demo `12345678` đã được băm **PBKDF2-HMAC-SHA256** (`pbkdf2_sha256$iterations$salt$hash`) trong `database/chamcong_db.sql`; không còn plaintext. Nếu database cũ còn plaintext, lần đăng nhập đầu tiên sẽ tự nâng cấp hash. Session token có **TTL 12 giờ**.

> **FaceID trên LAN:** `getUserMedia()` chỉ hoạt động trong **secure context** (`localhost` hoặc HTTPS). Nếu mở `http://192.168.x.x:2020/`, một số trình duyệt sẽ chặn camera. Khi demo LAN, dùng `localhost` trên máy server hoặc cấu hình HTTPS/reverse proxy. Nếu camera vẫn không mở, dùng nút **“Chấm công bằng mật khẩu (dự phòng)”** trên trang Chấm công — server sẽ xác minh mật khẩu thay vì FaceID.

> **Desktop Client:** nếu server chạy cùng máy, Desktop tự dùng `http://localhost:2020` cho trang quét FaceID (kể cả khi `chamcong.server.host=192.168.x.x`), vì `localhost` là secure context. Khi server ở máy khác, cần HTTPS hoặc dùng mật khẩu dự phòng.

### 7.8. Demo 2 máy LAN

1. Máy server chạy server và mở firewall cổng `2020`.
2. Lấy IP LAN của máy server bằng `ipconfig` (ví dụ `192.168.40.100`).
3. Máy client mở `http://192.168.40.100:2020/`.
4. Server Dashboard → tab **Clients** hiển thị IP, số request, trạng thái online.

Mở firewall bằng PowerShell **Administrator**:

```powershell
New-NetFirewallRule -DisplayName "ChamCong HTTP 2020" -Direction Inbound -Protocol TCP -LocalPort 2020 -Action Allow
```

### 7.9. Dừng server & chạy lại

- Dừng server: `Ctrl + C` tại terminal đang chạy.
- Kiểm tra cổng `2020` đang bị chiếm:

```powershell
netstat -ano | findstr :2020
taskkill /PID <PID> /F
```

<a id="troubleshooting"></a>

### 7.10. Xử lý sự cố thường gặp

| Hiện tượng | Nguyên nhân | Cách xử lý |
|---|---|---|
| `'java' is not recognized` | Chưa cài JDK hoặc chưa thêm vào `PATH` | Cài JDK 17/21, mở terminal mới, kiểm tra `java -version` |
| `'javac' is not recognized` | Chỉ có JRE, không có JDK | Cài JDK (không phải JRE), thêm `%JAVA_HOME%\bin` vào `PATH` |
| `package javafx... does not exist` | Compile full nhưng thiếu JavaFX SDK | Dùng **Cách A — Headless**, hoặc tải JavaFX 21.0.5 đúng thư mục |
| `ClassNotFoundException: com.mysql.cj.jdbc.Driver` | Thiếu Connector/J trong classpath | Thêm `lib\mysql-connector-j-26.7.0.jar` sau `bin;` |
| `Communications link failure` | MySQL chưa chạy / sai cổng | Bật MySQL, kiểm tra `3307` hoặc `3306`, dùng `-Dchamcong.db.url` |
| `Access denied for user 'root'` | Sai mật khẩu MySQL | Truyền `-Dchamcong.db.password=...` hoặc sửa cấu hình |
| `Unknown database 'chamcong_db'` | Chưa import SQL | Chạy lại bước [7.3](#import-db) |
| `Address already in use: bind` | Đã có server khác dùng cổng 2020 | `netstat -ano \| findstr :2020` rồi `taskkill /PID <PID> /F` |
| Mở trang web bị `404` | Sai thư mục làm việc | Chạy lệnh tại thư mục gốc project, hoặc đặt `-Dchamcong.web.dir=...` |
| Camera FaceID không mở | Trang chạy HTTP LAN, không phải secure context | Dùng `http://localhost:2020/`, cấu hình HTTPS, hoặc chọn **Chấm công bằng mật khẩu (dự phòng)** |
| Đăng nhập sai dù đúng tài khoản | DB chưa có dữ liệu mẫu | Import lại `database/chamcong_db.sql` |
| `UnsupportedClassVersionError` | `bin/` contains classes built by a newer JDK (class 69 requires Java 25; class 65 requires Java 21) | Delete `bin/`, use a matching JDK, and rebuild with section 7.5; check `java -version` and `javac -version` |

---

<a id="kiem-thu"></a>

---

## 8. 🧪 KIỂM THỬ RAW-SOCKET & BẰNG CHỨNG

### 8.1. Kết quả

```text
=== HttpSocketChamCong - Raw HTTP/1.1 compliance ===
...
RESULT: 47 / 47 passed
```

- **Thời điểm:** 2026-12-15
- **Môi trường:** Windows, Java 21, MariaDB 10.4 (cổng 3307), server `127.0.0.1:2020`
- **Công cụ:** [`docs/http-test.ps1`](docs/http-test.ps1) — dùng `TcpClient`, gửi byte thô, **không dùng thư viện HTTP**.

### 8.2. Nhóm test tiêu biểu

| Nhóm | Số case | Nội dung |
|---|---:|---|
| HTTP cơ bản | 4 | `200`, body JSON, `Server`, `Date` RFC 1123 |
| HEAD / OPTIONS / 204 | 6 | HEAD không body nhưng có `Content-Length`; 204 không body/CL; `Allow` |
| Auth & phân quyền | 7 | Login đúng/sai, thiếu token `401`, USER `403`, ADMIN `200` |
| Routing / JSON / CSV | 4 | History, `405 + Allow`, `404`, CSV attachment |
| Parse & bảo mật | 6 | `505`, thiếu Host, request line sai, trùng Host, chunked `501`, TE+CL `400` |
| Static file | 3 | HTML, CSS, path traversal `404` |
| Keep-alive | 3 | 2 request trên cùng socket, `Connection: keep-alive` |
| FaceID gate | 3 | Check-in/out thiếu token `400`, face status + threshold `0.58` |
| Đăng ký & MySQL | 7 | `201 + userId`, login lại `200/EMPLOYEE`, trùng username/email `409`, thiếu password/email sai/role ADMIN `400` |
| Method lạ / timeout / target | 4 | `TRACE 501`, `401 + WWW-Authenticate`, body timeout 10s `400`, absolute-form `400` |

### 8.3. Chạy lại

```powershell
# 1) Server đang chạy
java -cp "bin;lib/mysql-connector-j-26.7.0.jar" com.httpchamcong.server.HttpSocketServer

# 2) Chạy bộ test
powershell -NoProfile -ExecutionPolicy Bypass -File docs\http-test.ps1
```

Kỳ vọng: `RESULT: 47 / 47 passed`.

### 8.4. Bằng chứng trên giao diện

- **Server Dashboard → Live Log:** log từng bước `[TCP] Accepted`, `[HTTP] Parsing Request`, `[REQUEST] ... -> status`.
- **Server Dashboard → Live JSON:** raw JSON response body.
- **Header `X-Request-Trace`:** request thô đã che token, gắn cho check-in/check-out.
- **Fallback mật khẩu:** response check-in/out trả `authMethod=PASSWORD`; bản ghi `chamcong` có `..._face_verified=0` và note marker `Xac thuc bang mat khau du phong`.
- Chi tiết ma trận tuân thủ: [`docs/HTTP_AUDIT.md`](docs/HTTP_AUDIT.md).

---

<a id="demo"></a>

---

## 9. 🎙️ KỊCH BẢN DEMO KHI BẢO VỆ

> Mục tiêu: trong **8–10 phút**, chứng minh cả **nghiệp vụ chạy thật** và **giao thức tự cài đặt** — không chỉ đọc slide.

### 9.1. Chuẩn bị trước 5 phút

- [ ] MySQL/MariaDB đang chạy và đã import `database/chamcong_db.sql`.
- [ ] Server khởi động được, mở `http://localhost:2020/` thấy trang đăng nhập.
- [ ] Chuẩn bị **2 tab/profile trình duyệt**: một cho `ADMIN`, một cho `USER` (hoặc dùng ẩn danh).
- [ ] Cấp quyền camera cho `localhost`; kiểm tra FaceID trước một lần.
- [ ] Mở sẵn terminal để chạy `docs/http-test.ps1`.
- [ ] Mở sẵn `docs/HTTP_AUDIT.md` và thư mục `docs/screenshots/` làm phương án dự phòng.

### 9.2. Trình tự demo

| Thời lượng | Thao tác | Điểm cần chốt |
|---|---|---|
| 0:00–1:00 | Chạy server headless, chỉ vào log khởi động | `ServerSocket` bind cổng `2020`, pool **50 thread** |
| 1:00–2:00 | Đăng nhập `Chamnee`, mở Dashboard | Phân quyền `ADMIN`; dữ liệu lấy từ MySQL qua JDBC |
| 2:00–4:00 | Đăng nhập `pvkhai`, chấm công FaceID + GPS | Challenge → verify → `faceToken` → check-in; giờ do **server** ghi |
| 4:00–5:00 | Xem lịch sử, trạng thái `WORKING`, xuất CSV | Nghiệp vụ một lần/ngày; CSV đúng MIME + `Content-Disposition` |
| 5:00–6:00 | Gửi đơn nghỉ, quay lại `ADMIN` duyệt | Trạng thái `PENDING` → `APPROVED`, phân quyền route admin |
| 6:00–7:30 | Chạy `docs/http-test.ps1` | **47/47 passed**; log raw request/response |
| 7:30–8:30 | Mở Server Dashboard → Live Log / Live JSON | Thấy `[TCP]`, parse HTTP, status code và `X-Request-Trace` |
| 8:30–9:00 | Chốt lại kiến trúc và giới hạn | Nêu rõ phần tự viết, phần chưa làm (TLS, chunked…) |

### 9.3. Câu chốt khi kết thúc

> “Điểm em muốn thầy đánh giá không chỉ là giao diện, mà là **server HTTP/1.1 em tự viết trên TCP socket**: tự parse request line/header/body, tự build status line/header/body, tự quản lý keep-alive, routing, JSON API, file tĩnh và các lớp chống lỗi giao thức. Nghiệp vụ chấm công chỉ là **bài toán ứng dụng** để chứng minh hệ thống chạy thật.”

### 9.4. Phương án dự phòng

| Tình huống | Cách xử lý |
|---|---|
| Camera bị chặn | Demo trên `http://localhost:2020/`, hoặc dùng video quay sẵn; **không giả lập `faceToken`** vì server sẽ từ chối |
| Mạng LAN không vào được | Kiểm tra firewall cổng `2020`, dùng đúng IP `ipconfig`, thử `ping` |
| MySQL lỗi | Chạy lại MySQL, kiểm tra cổng `3307/3306`, import lại DB |
| Cổng 2020 bị chiếm | `netstat -ano \| findstr :2020` → `taskkill /PID <PID> /F` |
| Không kịp chạy test | Mở sẵn kết quả `47/47` trong `docs/HTTP_AUDIT.md` và ảnh chụp màn hình |

---

<a id="bao-ve"></a>

---

## 10. 💡 BỘ CÂU HỎI BẢO VỆ CHUYÊN SÂU

<details>
<summary><strong>1. Vì sao gọi đây là đồ án Lập trình mạng, không chỉ là ứng dụng web?</strong></summary>

Vì phần cốt lõi là **tự cài đặt giao thức tầng ứng dụng trên socket TCP**: `ServerSocket.accept()`, đọc byte, parse request line/header/body, build response, quản lý keep-alive và mã lỗi HTTP. Không có Tomcat/Spring/Nginx đứng sau. Web client chỉ là giao diện; giao thức vẫn do code Java xử lý.
</details>

<details>
<summary><strong>2. Vì sao dùng Socket thay vì framework có sẵn?</strong></summary>

Mục tiêu môn học là hiểu **bên dưới** HTTP. Dùng framework sẽ che mất request line, header, `Content-Length`, keep-alive, status code. Tự viết giúp trình diễn được toàn bộ vòng đời một request và chứng minh kiến thức TCP/IP. Đổi lại, code phải tự xử lý parse lỗi, bảo mật, giới hạn kích thước.
</details>

<details>
<summary><strong>3. TCP khác UDP thế nào? Vì sao HTTP dùng TCP?</strong></summary>

TCP là connection-oriented, tin cậy, đảm bảo thứ tự, có retransmission/flow control; UDP là datagram, không đảm bảo. HTTP cần gửi đủ byte của request/response theo đúng thứ tự nên dùng TCP. UDP phù hợp streaming/game hơn; nếu dùng UDP cho HTTP phải tự cài lại reliability.
</details>

<details>
<summary><strong>4. HTTP/1.1 khác HTTP/1.0 ở điểm nào trong đồ án?</strong></summary>

HTTP/1.1 bắt buộc `Host`, mặc định **persistent connection** (keep-alive), hỗ trợ `chunked` (đồ án chưa cài, trả `501`), có thêm nhiều status code. Server chỉ nhận `HTTP/1.1`; request `HTTP/1.0` trả `505`. Keep-alive giúp giảm chi phí mở TCP cho mỗi request.
</details>

<details>
<summary><strong>5. Mô tả chính xác một HTTP request/response?</strong></summary>

Request: `METHOD SP target SP HTTP/1.1` + CRLF, các header `Name: Value` + CRLF, CRLF trống, body. Response: `HTTP/1.1 code reason` + header + CRLF trống + body. `Content-Length` là **số byte UTF-8**, không phải số ký tự. Header kết thúc bằng `\r\n\r\n`. `Date` theo RFC 1123 GMT.
</details>

<details>
<summary><strong>6. Vì sao bắt buộc Host? Nếu có hai Host thì sao?</strong></summary>

HTTP/1.1 dùng `Host` để định danh virtual host/authority. Thiếu hoặc rỗng → `400`. Hai `Host` gây nhập nhằng (host confusion) nên parser trả `400`. Đây cũng là một dạng tấn công request smuggling/host header injection.
</details>

<details>
<summary><strong>7. Request smuggling là gì? Đồ án chặn thế nào?</strong></summary>

Là việc gửi cả `Content-Length` và `Transfer-Encoding` để frontend/backend hiểu khác nhau về độ dài body. Đồ án chặn bằng cách: nếu có cả TE và CL → `400`; nếu TE khác `identity` → `501`; `Content-Length` trùng lệch → `400`; header folding → `400`.
</details>

<details>
<summary><strong>8. Server chịu được bao nhiêu client? Điều gì xảy ra khi quá tải?</strong></summary>

Dùng `Executors.newFixedThreadPool(20)` và blocking I/O: tối đa 20 request đang xử lý đồng thời. Kết nối vượt quá sẽ nằm trong queue của executor (không bị từ chối ngay), nên nếu tải cao, độ trễ tăng. Mỗi kết nối tối đa 100 request và idle timeout 30 giây để giải phóng thread. Hướng nâng cấp: NIO/Netty hoặc thread-per-request có giới hạn + connection pool.
</details>

<details>
<summary><strong>9. Phân biệt 400, 401, 403, 404, 405, 501, 505?</strong></summary>

`400` request sai cú pháp/dữ liệu; `401` chưa xác thực hoặc token sai; `403` đã xác thực nhưng không đủ quyền; `404` không tìm thấy endpoint/file/bản ghi; `405` đúng endpoint nhưng sai method (kèm `Allow`); `501` server chưa hỗ trợ tính năng (chunked); `505` version HTTP không hỗ trợ.
</details>

<details>
<summary><strong>10. HEAD, OPTIONS và 204 khác gì?</strong></summary>

`HEAD` giống `GET` nhưng server không gửi body; vẫn gửi header và `Content-Length` của GET. `OPTIONS` trả các method được hỗ trợ, đồ án trả `204` + `Allow`. `204 No Content` nghĩa là thành công nhưng không có body, và theo chuẩn **không gửi `Content-Length`/`Content-Type`**.
</details>

<details>
<summary><strong>11. HTTP vốn stateless, vậy đăng nhập được duy trì thế nào?</strong></summary>

Sau `POST /api/login`, server tạo token UUID và lưu `token → User` trong `SessionManager` (bộ nhớ) với **TTL 12 giờ**. Client gửi `Authorization: Bearer <token>` (hoặc `X-Session-Token`) ở các request sau. Server tra token để xác thực; token hết hạn bị xoá và trả `401`. Đây là state phía server, không phải HTTP tự duy trì. Hạn chế: token mất khi restart server; chưa có refresh token/lưu Redis.
</details>

<details>
<summary><strong>12. FaceID chống replay và chống ảnh tĩnh thế nào?</strong></summary>

Client xin `challenge` dùng một lần (TTL 120s), gửi descriptor 128D + `livenessScore` + `detectionScore` + ảnh. Server kiểm tra ngưỡng (`liveness >= 0.60`, `detection >= 0.50`), so khớp Euclidean với mẫu (`<= 0.58`), rồi cấp `faceToken` dùng một lần gắn user/action. Check-in chỉ chấp nhận `faceToken`; server **không tin** cờ `faceVerified` từ client. Liveness blink giúp giảm ảnh tĩnh, nhưng không chống được deepfake tinh vi — cần model chống spoof chuyên dụng nếu triển khai thật.
</details>

<details>
<summary><strong>13. Vì sao lưu descriptor 128 chiều thay vì lưu ảnh?</strong></summary>

Descriptor là vector đặc trưng khuôn mặt, nhẹ hơn ảnh và không thể tái tạo ảnh gốc trực tiếp; so sánh bằng khoảng cách Euclidean nhanh. Ảnh chỉ lưu làm minh chứng (nếu có). Tuy nhiên descriptor vẫn là dữ liệu sinh trắc học nhạy cảm, cần mã hoá/ bảo vệ khi triển khai thật.
</details>

<details>
<summary><strong>14. Vì sao dùng JSON, không dùng XML? Parser JSON có đầy đủ không?</strong></summary>

JSON nhẹ, dễ đọc, JavaScript parse native, phù hợp REST API. Đồ án dùng `JsonUtil` tự viết để escape chuỗi và đọc các trường cố định; đây **không phải** JSON parser đầy đủ theo RFC 8259 (không hỗ trợ mọi cấu trúc lồng/unicode escape phức tạp). Nếu cần tổng quát hơn, dùng Jackson/Gson.
</details>

<details>
<summary><strong>15. JDBC hoạt động thế nào trong đồ án? Có SQL injection không?</strong></summary>

Server mở `Connection` qua `DriverManager`, dùng `PreparedStatement` cho các truy vấn có tham số (`?`) để bind giá trị, sau đó đọc `ResultSet` và map sang model. Các `SELECT` tĩnh không có input người dùng mới dùng `Statement`. Nhờ vậy giảm SQL injection; tuy nhiên chưa có connection pool và chưa có transaction bao quanh nhiều thao tác.
</details>

<details>
<summary><strong>16. Làm sao chứng minh bằng chứng giao thức khi bảo vệ?</strong></summary>

Mở Server Dashboard → **Live Log** để thấy log `[TCP] Accepted`, `[HTTP] Parsing Request`, `[REQUEST] ... -> 200`; tab **Live JSON** hiển thị raw response; header `X-Request-Trace` chứa request thô đã che token. Ngoài ra chạy `docs/http-test.ps1` để gửi byte thô bằng `TcpClient` và nhận kết quả `47/47`.
</details>

<details>
<summary><strong>17. Nếu thầy yêu cầu bỏ qua trình duyệt, chứng minh client tự viết HTTP?</strong></summary>

Chạy JavaFX Desktop Client (`ClientApp` + `SocketHttpClient`): client tự mở `Socket`, tự ghép request line/header/body, gửi qua `OutputStream` và tự đọc response. Ngoài ra có thể dùng PowerShell `TcpClient` trong `docs/http-test.ps1` để gửi chuỗi HTTP thủ công, không qua thư viện HTTP.
</details>

---

<a id="giao-dien"></a>

---

## 11. 🖥️ GIAO DIỆN

Giao diện dùng palette **Ocean Emerald**: xanh biển sâu + ngọc lục bảo + vàng amber, **không dùng tím/violet/magenta**. Có light/dark mode, responsive desktop/tablet/mobile, card thống kê, bảng dữ liệu, modal, toast và hiệu ứng chuyển động nhẹ.

| Đăng nhập | Dashboard quản trị |
|---|---|
| ![Login](docs/screenshots/web-login-enterprise.png) | ![Dashboard](docs/screenshots/web-dashboard-enterprise.png) |

| Chấm công + FaceID | Quản lý nhân viên |
|---|---|
| ![Attendance](docs/screenshots/web-attendance.png) | ![Admin users](docs/screenshots/web-admin-users.png) |

| Dark mode | Server Dashboard (JavaFX) |
|---|---|
| ![Dark mode](docs/screenshots/web-dashboard-dark.png) | ![Server dashboard](docs/screenshots/server-dashboard-enterprise.png) |

> Ảnh chụp ở kích thước **1440×1000**. Web client dùng HTML/CSS/JS thuần, không framework, không CDN.

---

<a id="cau-truc"></a>

---

## 12. 📁 CẤU TRÚC PROJECT

```text
HttpSocketChamCong/
├── web/                              # Web client (SPA thuần)
│   ├── index.html                    # Shell + login + icon sprite
│   ├── face-scan.html                # Trang quét FaceID cho Desktop bridge
│   ├── favicon.svg
│   └── assets/
│       ├── app.css                   # Giao diện + dark mode + responsive
│       ├── app.js                    # Router SPA + fetch API
│       ├── face-engine.js            # Camera + face-api.js
│       ├── vendor/face-api.min.js
│       └── models/                   # Model weights face-api
│
├── src/com/httpchamcong/
│   ├── model/                        # User, ChamCong, LeaveRequest, ...
│   ├── dao/                          # DBConnection + các DAO JDBC
│   ├── util/                         # JsonUtil, SessionManager, ValidationUtil
│   ├── server/
│   │   ├── HttpSocketServer.java     # ServerSocket + thread pool
│   │   ├── ClientHandler.java        # Vòng đời một TCP connection
│   │   ├── HttpRequestParser.java    # Parse HTTP/1.1 request
│   │   ├── HttpResponseBuilder.java  # Build HTTP/1.1 response
│   │   ├── Router.java               # Auth + routing
│   │   ├── StaticFileHandler.java    # Phục vụ web/
│   │   ├── FaceAuthStore.java        # Challenge/faceToken một lần
│   │   ├── FaceRecognitionService.java
│   │   ├── ClientManager.java        # Online/offline
│   │   ├── ServerStats.java          # Thống kê request
│   │   ├── ServerApp.java            # Server Dashboard JavaFX
│   │   └── controller/               # Auth, ChamCong, Admin, Face, ...
│   └── client/                       # JavaFX client legacy
│       ├── SocketHttpClient.java     # Tự build HTTP request
│       └── ClientApp.java
│
├── database/chamcong_db.sql          # Schema + dữ liệu mẫu
├── run.bat                           # Compile + chạy full (JavaFX)
├── docs/
│   ├── assets/banner.svg             # Hero banner của README
│   ├── HTTP_AUDIT.md                 # Ma trận tuân thủ HTTP/1.1
│   ├── http-test.ps1                 # 47 test raw-socket
│   └── screenshots/
├── lib/                              # JDBC, JavaFX, Ikonli
├── bin/                              # Bytecode sau khi compile
├── README.md
└── LICENSE
```

---

<a id="han-che"></a>

---

## 13. 🚀 HẠN CHẾ & HƯỚNG PHÁT TRIỂN

| # | Hạn chế hiện tại | Hướng khắc phục |
|---|---|---|
| 1 | Không TLS/HTTPS | Thêm `SSLServerSocket` hoặc reverse proxy TLS |
| 2 | Mật khẩu plaintext (DB cũ) | Đã băm **PBKDF2-HMAC-SHA256 + salt**; tự nâng cấp hash cũ khi login |
| 3 | Token session trong bộ nhớ | Đã thêm **TTL 12 giờ**; hướng nâng cấp: refresh token, Redis/DB |
| 4 | Chưa rate-limit / chống brute-force | Giới hạn theo IP/user, exponential backoff |
| 5 | Không hỗ trợ chunked request | Cài chunked parser hoặc yêu cầu `Content-Length` |
| 6 | Không pipelining, blocking I/O | NIO/Netty hoặc virtual threads (Java 21) |
| 7 | Chưa có connection pool DB | HikariCP |
| 8 | GPS chỉ kiểm tra miền, chưa geofence | So khoảng cách tới toạ độ công ty (Haversine) |
| 9 | FaceID phụ thuộc model client, chưa chống deepfake | Thêm model anti-spoofing phía server |
| 10 | Chưa có `ETag`/nén `gzip` | Thêm cache validator + compression |
| 11 | JSON parser tự viết chưa đầy đủ RFC 8259 | Dùng Jackson/Gson nếu mở rộng schema |
| 12 | Chưa có audit log bảo mật | Ghi log đăng nhập thất bại, thay đổi quyền |

---

<a id="tac-gia"></a>

---

## 14. 👥 TÁC GIẢ & LICENSE

**Nguyễn Thị Bích Trâm**

- Sinh viên ngành Công nghệ Thông tin
- Môn: **Lập trình mạng**
- Năm học: 2025–2026
- GitHub: [Chamm286](https://github.com/Chamm286)

**License:** MIT — xem [LICENSE](LICENSE).

---

<div align="center">

<sub>Hệ thống Chấm công Trực tuyến · Đồ án Lập trình mạng · HTTP/1.1 trên Socket TCP/IP · Java · MySQL</sub>

</div>
