# ============================================================
#  HttpSocketChamCong - Raw Socket HTTP/1.1 compliance test
#  Khong dung thu vien HTTP nao: gui byte truc tiep qua TcpClient.
#
#  Chay:
#    powershell -NoProfile -ExecutionPolicy Bypass -File docs/http-test.ps1
#
#  Yeu cau: server dang chay tai 127.0.0.1:2020, database da import.
# ============================================================
param(
    [string]$ServerHost = '127.0.0.1',
    [int]$Port = 2020
)

$ErrorActionPreference = 'Stop'
$script:Passed = 0
$script:Failed = 0
$script:Failures = @()

function Write-Result {
    param([string]$Name, [bool]$Ok, [string]$Detail = '')
    if ($Ok) {
        $script:Passed++
        Write-Host ("[PASS] {0}" -f $Name) -ForegroundColor Green
    } else {
        $script:Failed++
        $script:Failures += $Name
        Write-Host ("[FAIL] {0}  {1}" -f $Name, $Detail) -ForegroundColor Red
    }
}

function Parse-HttpText {
    param([string]$Text)
    $idx = $Text.IndexOf("`r`n`r`n")
    if ($idx -lt 0) { throw "Response khong co phan header/body separator" }
    $head = $Text.Substring(0, $idx)
    $body = $Text.Substring($idx + 4)
    $lines = $head -split "`r`n"
    $m = [regex]::Match($lines[0], '^HTTP/1\.1 (\d{3}) (.*)$')
    if (-not $m.Success) { throw "Status line khong hop le: $($lines[0])" }

    $headers = @{}
    for ($i = 1; $i -lt $lines.Count; $i++) {
        $line = $lines[$i]
        $p = $line.IndexOf(':')
        if ($p -gt 0) {
            $name = $line.Substring(0, $p).Trim().ToLowerInvariant()
            $value = $line.Substring($p + 1).Trim()
            $headers[$name] = $value
        }
    }
    [pscustomobject]@{
        Status  = [int]$m.Groups[1].Value
        Reason  = $m.Groups[2].Value
        Headers = $headers
        Body    = $body
        Raw     = $Text
    }
}

function Send-Raw {
    param(
        [string]$Raw,
        [int]$ReadTimeoutMs = 4000
    )
    $client = [System.Net.Sockets.TcpClient]::new()
    try {
        $client.Connect($ServerHost, $Port)
        $stream = $client.GetStream()
        $stream.ReadTimeout = $ReadTimeoutMs
        $bytes = [Text.Encoding]::UTF8.GetBytes($Raw)
        $stream.Write($bytes, 0, $bytes.Length)
        $stream.Flush()

        $ms = [IO.MemoryStream]::new()
        $buf = New-Object byte[] 8192
        try {
            while (($n = $stream.Read($buf, 0, $buf.Length)) -gt 0) {
                $ms.Write($buf, 0, $n)
            }
        } catch [IO.IOException] {
            # Het timeout / server dong ket noi: chap nhan du lieu da doc.
        }
        return Parse-HttpText ([Text.Encoding]::UTF8.GetString($ms.ToArray()))
    } finally {
        $client.Close()
    }
}

function Read-OneResponse {
    param([System.Net.Sockets.NetworkStream]$Stream)
    $head = [System.Collections.Generic.List[byte]]::new()
    while ($true) {
        $b = $Stream.ReadByte()
        if ($b -lt 0) { throw "Ket noi bi dong khi dang doc header" }
        $head.Add([byte]$b)
        $n = $head.Count
        if ($n -ge 4 -and
            $head[$n - 4] -eq 13 -and $head[$n - 3] -eq 10 -and
            $head[$n - 2] -eq 13 -and $head[$n - 1] -eq 10) { break }
    }
    $headText = [Text.Encoding]::UTF8.GetString($head.ToArray())
    $contentLength = 0
    $m = [regex]::Match($headText, '(?im)^Content-Length:\s*(\d+)\s*$')
    if ($m.Success) { $contentLength = [int]$m.Groups[1].Value }

    $body = New-Object byte[] $contentLength
    $read = 0
    while ($read -lt $contentLength) {
        $n = $Stream.Read($body, $read, $contentLength - $read)
        if ($n -le 0) { break }
        $read += $n
    }
    $bodyText = [Text.Encoding]::UTF8.GetString($body, 0, $read)
    return Parse-HttpText ($headText + $bodyText)
}

function Build-Request {
    param(
        [string]$Method,
        [string]$Path,
        [string]$Token = '',
        [string]$Body = '',
        [string[]]$ExtraHeaders = @()
    )
    $lines = @(
        ("{0} {1} HTTP/1.1" -f $Method, $Path),
        ("Host: {0}:{1}" -f $ServerHost, $Port)
    )
    if ($Token) { $lines += ("Authorization: Bearer {0}" -f $Token) }
    if ($Body) { $lines += 'Content-Type: application/json; charset=UTF-8' }
    $len = [Text.Encoding]::UTF8.GetByteCount($Body)
    $lines += ("Content-Length: {0}" -f $len)
    $lines += 'Connection: close'
    if ($ExtraHeaders.Count -gt 0) { $lines += $ExtraHeaders }
    return (($lines -join "`r`n") + "`r`n`r`n" + $Body)
}

function Get-JsonString {
    param([string]$Json, [string]$Key)
    $m = [regex]::Match($Json, ('"' + [regex]::Escape($Key) + '"\s*:\s*"([^"]*)"'))
    if ($m.Success) { return $m.Groups[1].Value }
    return ''
}

# ------------------------------------------------------------
#  Chuan bi token
# ------------------------------------------------------------
$loginBody = '{"username":"Chamnee","password":"12345678"}'
$login = Send-Raw (Build-Request -Method 'POST' -Path '/api/login' -Body $loginBody)
$adminToken = Get-JsonString $login.Body 'token'

$userLogin = Send-Raw (Build-Request -Method 'POST' -Path '/api/login' -Body '{"username":"pvkhai","password":"12345678"}')
$userToken = Get-JsonString $userLogin.Body 'token'

Write-Host ''
Write-Host '=== HttpSocketChamCong - Raw HTTP/1.1 compliance ===' -ForegroundColor Cyan
Write-Host ''

# ------------------------------------------------------------
#  1. Co ban
# ------------------------------------------------------------
$r = Send-Raw (Build-Request -Method 'GET' -Path '/api/ping')
Write-Result '01. GET /api/ping -> 200' ($r.Status -eq 200) ("status=" + $r.Status)
Write-Result '02. Body JSON pong' ($r.Body -match '"msg"\s*:\s*"pong"') $r.Body
Write-Result '03. Header Server dung ten' ($r.Headers['server'] -eq 'JavaChamCongServer/1.1') ("Server=" + $r.Headers['server'])
$dateOk = $r.Headers['date'] -match '^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$'
Write-Result '04. Header Date RFC 1123 GMT' $dateOk ("Date=" + $r.Headers['date'])

# ------------------------------------------------------------
#  2. HEAD / OPTIONS / 204
# ------------------------------------------------------------
$r = Send-Raw ("HEAD /api/ping HTTP/1.1`r`nHost: ${ServerHost}:${Port}`r`nConnection: close`r`n`r`n")
Write-Result '05. HEAD /api/ping -> 200' ($r.Status -eq 200) ("status=" + $r.Status)
Write-Result '06. HEAD khong co body' ($r.Body.Length -eq 0) ("bodyLen=" + $r.Body.Length)
Write-Result '07. HEAD van co Content-Length' ([int]$r.Headers['content-length'] -gt 0) ("CL=" + $r.Headers['content-length'])

$r = Send-Raw ("OPTIONS /api/ping HTTP/1.1`r`nHost: ${ServerHost}:${Port}`r`nConnection: close`r`n`r`n")
Write-Result '08. OPTIONS -> 204' ($r.Status -eq 204) ("status=" + $r.Status)
Write-Result '09. 204 khong body / khong Content-Length' (($r.Body.Length -eq 0) -and (-not $r.Headers.ContainsKey('content-length'))) ("bodyLen=" + $r.Body.Length)
Write-Result '10. OPTIONS co Allow' ($r.Headers['allow'] -match 'GET' -and $r.Headers['allow'] -match 'POST') ("Allow=" + $r.Headers['allow'])

# ------------------------------------------------------------
#  3. Auth + phan quyen
# ------------------------------------------------------------
Write-Result '11. POST /api/login dung -> 200 + token' (($login.Status -eq 200) -and ($adminToken.Length -gt 10)) ("status=" + $login.Status)
$bad = Send-Raw (Build-Request -Method 'POST' -Path '/api/login' -Body '{"username":"Chamnee","password":"sai-mat-khau"}')
Write-Result '12. POST /api/login sai -> 401' ($bad.Status -eq 401) ("status=" + $bad.Status)

$r = Send-Raw (Build-Request -Method 'GET' -Path '/api/attendance/today')
Write-Result '13. Today khong token -> 401' ($r.Status -eq 401) ("status=" + $r.Status)

$r = Send-Raw (Build-Request -Method 'GET' -Path '/api/attendance/today' -Token $adminToken)
$statusOk = $r.Body -match '"status"\s*:\s*"(NOT_CHECKED_IN|WORKING|COMPLETED)"'
Write-Result '14. Today co token -> 200 + status hop le' (($r.Status -eq 200) -and $statusOk) ("status=" + $r.Status + " body=" + $r.Body)

$r = Send-Raw (Build-Request -Method 'GET' -Path '/api/admin/all' -Token $userToken)
Write-Result '15. USER goi /api/admin/all -> 403' ($r.Status -eq 403) ("status=" + $r.Status)

$r = Send-Raw (Build-Request -Method 'GET' -Path '/api/admin/all' -Token $adminToken)
Write-Result '16. ADMIN goi /api/admin/all -> 200' ($r.Status -eq 200) ("status=" + $r.Status)

$r = Send-Raw (Build-Request -Method 'GET' -Path '/api/admin/all')
Write-Result '17. Admin route khong token -> 401' ($r.Status -eq 401) ("status=" + $r.Status)

# ------------------------------------------------------------
#  4. Routing / method / JSON / CSV
# ------------------------------------------------------------
$r = Send-Raw (Build-Request -Method 'GET' -Path '/api/history?page=1&limit=2' -Token $adminToken)
Write-Result '18. GET /api/history -> 200 + total' (($r.Status -eq 200) -and ($r.Body -match '"total"')) ("status=" + $r.Status)

$r = Send-Raw (Build-Request -Method 'POST' -Path '/api/history' -Token $adminToken -Body '{}')
Write-Result '19. POST /api/history -> 405 + Allow GET' (($r.Status -eq 405) -and ($r.Headers['allow'] -eq 'GET')) ("status=" + $r.Status + " allow=" + $r.Headers['allow'])

$r = Send-Raw (Build-Request -Method 'GET' -Path '/api/khong-ton-tai')
Write-Result '20. Endpoint la -> 404' ($r.Status -eq 404) ("status=" + $r.Status)

$r = Send-Raw (Build-Request -Method 'GET' -Path '/api/export/csv' -Token $adminToken)
Write-Result '21. CSV dung Content-Type + attachment' (($r.Status -eq 200) -and ($r.Headers['content-type'] -match 'text/csv') -and ($r.Headers['content-disposition'] -match 'attachment')) ("status=" + $r.Status)

# ------------------------------------------------------------
#  5. Parse HTTP / loi giao thuc
# ------------------------------------------------------------
$r = Send-Raw ("GET / HTTP/1.0`r`nHost: ${ServerHost}:${Port}`r`n`r`n")
Write-Result '22. HTTP/1.0 -> 505' ($r.Status -eq 505) ("status=" + $r.Status)

$r = Send-Raw ("GET / HTTP/1.1`r`n`r`n")
Write-Result '23. HTTP/1.1 thieu Host -> 400' ($r.Status -eq 400) ("status=" + $r.Status)

$r = Send-Raw ("GET /`r`n`r`n")
Write-Result '24. Request line sai (thieu version) -> 400' ($r.Status -eq 400) ("status=" + $r.Status)

$r = Send-Raw ("GET / HTTP/1.1`r`nHost: a`r`nHost: b`r`n`r`n")
Write-Result '25. Duplicate Host -> 400' ($r.Status -eq 400) ("status=" + $r.Status)

$r = Send-Raw ("POST /api/login HTTP/1.1`r`nHost: ${ServerHost}:${Port}`r`nTransfer-Encoding: chunked`r`n`r`n0`r`n`r`n")
Write-Result '26. Transfer-Encoding chunked -> 501' ($r.Status -eq 501) ("status=" + $r.Status)

$r = Send-Raw ("POST /api/login HTTP/1.1`r`nHost: ${ServerHost}:${Port}`r`nContent-Length: 2`r`nTransfer-Encoding: chunked`r`n`r`n{}")
Write-Result '27. TE + Content-Length -> 400' ($r.Status -eq 400) ("status=" + $r.Status)

# ------------------------------------------------------------
#  6. Static file + path traversal
# ------------------------------------------------------------
$r = Send-Raw (Build-Request -Method 'GET' -Path '/')
Write-Result '28. GET / -> 200 HTML' (($r.Status -eq 200) -and ($r.Headers['content-type'] -match 'text/html')) ("status=" + $r.Status + " type=" + $r.Headers['content-type'])

$r = Send-Raw (Build-Request -Method 'GET' -Path '/assets/app.css')
Write-Result '29. GET /assets/app.css -> 200 CSS' (($r.Status -eq 200) -and ($r.Headers['content-type'] -match 'text/css')) ("status=" + $r.Status + " type=" + $r.Headers['content-type'])

$r = Send-Raw (Build-Request -Method 'GET' -Path '/../README.md')
Write-Result '30. Path traversal -> 404' ($r.Status -eq 404) ("status=" + $r.Status)

# ------------------------------------------------------------
#  7. Keep-alive: 2 request tren cung 1 socket
# ------------------------------------------------------------
$client = [System.Net.Sockets.TcpClient]::new()
try {
    $client.Connect($ServerHost, $Port)
    $stream = $client.GetStream()
    $stream.ReadTimeout = 4000

    $req1 = "GET /api/ping HTTP/1.1`r`nHost: ${ServerHost}:${Port}`r`nConnection: keep-alive`r`n`r`n"
    $b1 = [Text.Encoding]::UTF8.GetBytes($req1)
    $stream.Write($b1, 0, $b1.Length); $stream.Flush()
    $keep1 = Read-OneResponse $stream

    $req2 = "GET /api/ping HTTP/1.1`r`nHost: ${ServerHost}:${Port}`r`nConnection: close`r`n`r`n"
    $b2 = [Text.Encoding]::UTF8.GetBytes($req2)
    $stream.Write($b2, 0, $b2.Length); $stream.Flush()
    $keep2 = Read-OneResponse $stream
} finally {
    $client.Close()
}
Write-Result '31. Keep-alive: request 1 -> 200' ($keep1.Status -eq 200) ("status=" + $keep1.Status)
Write-Result '32. Keep-alive: request 2 tren cung socket -> 200' ($keep2.Status -eq 200) ("status=" + $keep2.Status)
Write-Result '33. Response 1 co Connection: keep-alive' ($keep1.Headers['connection'] -match 'keep-alive') ("Connection=" + $keep1.Headers['connection'])

# ------------------------------------------------------------
#  8. FaceID gate + Face status
# ------------------------------------------------------------
$r = Send-Raw (Build-Request -Method 'POST' -Path '/api/checkin' -Token $adminToken -Body '{}')
Write-Result '34. Check-in khong faceToken -> 400' ($r.Status -eq 400) ("status=" + $r.Status)

$r = Send-Raw (Build-Request -Method 'POST' -Path '/api/checkout' -Token $adminToken -Body '{}')
Write-Result '35. Check-out khong faceToken -> 400' ($r.Status -eq 400) ("status=" + $r.Status)

$r = Send-Raw (Build-Request -Method 'GET' -Path '/api/face/status' -Token $adminToken)
Write-Result '36. Face status -> 200 + threshold 0.58' (($r.Status -eq 200) -and ($r.Body -match '"threshold"\s*:\s*0\.58')) ("status=" + $r.Status + " body=" + $r.Body)

# ------------------------------------------------------------
#  9. Đăng ký tài khoản (MySQL thật) + method lạ + body timeout
# ------------------------------------------------------------
$regUser = 'rawtest' + (Get-Date -Format 'HHmmss') + (Get-Random -Minimum 100 -Maximum 999)
$regEmail = "$regUser@example.test"
$regBody = '{"username":"' + $regUser + '","password":"Secret123","fullName":"Raw Socket Test","email":"' + $regEmail + '"}'

$r = Send-Raw (Build-Request -Method 'POST' -Path '/api/register' -Body $regBody)
Write-Result '37. Register hop le -> 201 + userId' (($r.Status -eq 201) -and ($r.Body -match '"userId"\s*:\s*\d+')) ("status=" + $r.Status + " body=" + $r.Body)

$r = Send-Raw (Build-Request -Method 'POST' -Path '/api/login' -Body ('{"username":"' + $regUser + '","password":"Secret123"}'))
$roleEmployee = $r.Body -match '"role"\s*:\s*"EMPLOYEE"'
Write-Result '38. Login tai khoan moi -> 200 + role EMPLOYEE' (($r.Status -eq 200) -and $roleEmployee) ("status=" + $r.Status + " body=" + $r.Body)

$r = Send-Raw (Build-Request -Method 'POST' -Path '/api/register' -Body $regBody)
Write-Result '39. Register trung username -> 409' ($r.Status -eq 409) ("status=" + $r.Status)

$dupEmailBody = '{"username":"' + $regUser + 'b","password":"Secret123","fullName":"Raw Socket Test","email":"' + $regEmail + '"}'
$r = Send-Raw (Build-Request -Method 'POST' -Path '/api/register' -Body $dupEmailBody)
Write-Result '40. Register trung email -> 409' ($r.Status -eq 409) ("status=" + $r.Status)

$r = Send-Raw (Build-Request -Method 'POST' -Path '/api/register' -Body ('{"username":"' + $regUser + 'c","fullName":"No Password","email":"' + $regUser + 'c@example.test"}'))
Write-Result '41. Register thieu password -> 400' ($r.Status -eq 400) ("status=" + $r.Status)

$r = Send-Raw (Build-Request -Method 'POST' -Path '/api/register' -Body ('{"username":"' + $regUser + 'd","password":"Secret123","fullName":"Bad Email","email":"bad-email"}'))
Write-Result '42. Register email sai -> 400' ($r.Status -eq 400) ("status=" + $r.Status)

$r = Send-Raw (Build-Request -Method 'POST' -Path '/api/register' -Body ('{"username":"' + $regUser + 'e","password":"Secret123","fullName":"Try Admin","email":"' + $regUser + 'e@example.test","role":"ADMIN"}'))
Write-Result '43. Tu dang ky ADMIN -> 400' ($r.Status -eq 400) ("status=" + $r.Status)

$r = Send-Raw ("TRACE /api/ping HTTP/1.1`r`nHost: ${ServerHost}:${Port}`r`nConnection: close`r`n`r`n")
Write-Result '44. Method la TRACE -> 501' ($r.Status -eq 501) ("status=" + $r.Status)

$r = Send-Raw (Build-Request -Method 'GET' -Path '/api/admin/all')
Write-Result '45. 401 co WWW-Authenticate: Bearer' (($r.Status -eq 401) -and ($r.Headers['www-authenticate'] -match 'Bearer')) ("status=" + $r.Status + " header=" + $r.Headers['www-authenticate'])

$partialBody = "POST /api/login HTTP/1.1`r`nHost: ${ServerHost}:${Port}`r`nContent-Type: application/json`r`nContent-Length: 100`r`nConnection: close`r`n`r`n{`"u"
$r = Send-Raw $partialBody -ReadTimeoutMs 15000
Write-Result '46. Body thieu + timeout 10s -> 400' (($r.Status -eq 400) -and ($r.Body -match 'Body timeout')) ("status=" + $r.Status + " body=" + $r.Body)

$r = Send-Raw ("GET http://${ServerHost}:${Port}/api/ping HTTP/1.1`r`nHost: ${ServerHost}:${Port}`r`nConnection: close`r`n`r`n")
Write-Result '47. Absolute-form khong ho tro -> 400' ($r.Status -eq 400) ("status=" + $r.Status)

# ------------------------------------------------------------
#  Tong ket
# ------------------------------------------------------------
$total = $script:Passed + $script:Failed
Write-Host ''
Write-Host ('RESULT: {0} / {1} passed' -f $script:Passed, $total) -ForegroundColor $(if ($script:Failed -eq 0) { 'Green' } else { 'Red' })
if ($script:Failed -gt 0) {
    Write-Host ('FAILED: ' + ($script:Failures -join ', ')) -ForegroundColor Red
    exit 1
}
exit 0
