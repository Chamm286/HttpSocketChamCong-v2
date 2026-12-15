'use strict';

/* ============================================================
   HttpSocketChamCong — Web client
   Vanilla JS, gọi API JSON qua HTTP/1.1 bằng fetch().
   ============================================================ */

/* ---------------- DOM helpers ---------------- */
const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const pad2 = n => String(n).padStart(2, '0');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const icon = (name, cls = '') =>
  `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

/* ---------------- Session state ---------------- */
const state = {
  token: sessionStorage.getItem('cc.token') || '',
  user: null,
  offsetMs: 0,
  timers: [],
  historyView: null,
  currentPage: '',
  httpLog: [],
  lastAttendanceTrace: null,
};

try {
  state.user = JSON.parse(sessionStorage.getItem('cc.user') || 'null');
} catch { state.user = null; }

function persistSession(token, user) {
  state.token = token;
  state.user = user;
  sessionStorage.setItem('cc.token', token);
  sessionStorage.setItem('cc.user', JSON.stringify(user));
}

function clearSession() {
  state.token = '';
  state.user = null;
  state.historyView = null;
  adminStatsRange = 'all';
  userStatsRange = 'all';
  sessionStorage.removeItem('cc.token');
  sessionStorage.removeItem('cc.user');
}

/* ---------------- API client ---------------- */
class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function api(path, { method = 'GET', body } = {}) {
  const httpMethod = String(method || 'GET').toUpperCase();
  const headers = {};
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json; charset=UTF-8';
  const requestText = body !== undefined ? JSON.stringify(body) : '';
  const startTime = nowMs();

  let res;
  try {
    res = await fetch(path, {
      method: httpMethod,
      headers,
      body: body !== undefined ? requestText : undefined,
      cache: 'no-store',
    });
  } catch (err) {
    recordHttpExchange({
      method: httpMethod,
      path,
      status: 0,
      statusText: 'TCP connection failed',
      protocol: 'HTTP/1.1 over TCP',
      duration: Math.round(nowMs() - startTime),
      requestBytes: textBytes(requestText),
      responseBytes: 0,
      headers: {},
      trace: '',
      error: err?.message || 'Network error',
      at: new Date().toISOString(),
    });
    throw new ApiError('Không thể kết nối tới máy chủ. Kiểm tra server đang chạy.', 0, null);
  }

  const text = await res.text();
  const responseHeaders = {};
  try { res.headers.forEach((v, k) => { responseHeaders[k] = v; }); } catch {}
  const trace = decodeBase64Utf8(res.headers.get('x-request-trace') || '');
  const exchange = {
    method: httpMethod,
    path,
    status: res.status,
    statusText: res.statusText,
    protocol: res.headers.get('x-protocol') || 'HTTP/1.1',
    duration: Math.round(nowMs() - startTime),
    requestBytes: textBytes(requestText),
    responseBytes: textBytes(text),
    headers: responseHeaders,
    trace,
    at: new Date().toISOString(),
  };
  recordHttpExchange(exchange);

  let data = null;
  if (text) {
    try { data = JSON.parse(text); }
    catch { data = { error: text }; }
  }

  if (res.status === 401 && state.token && path !== '/api/login') {
    handleUnauthorized();
    throw new ApiError('Phiên đăng nhập đã hết hạn', 401, data);
  }
  if (!res.ok) {
    const error = new ApiError(data?.error || `Lỗi ${res.status} ${res.statusText}`, res.status, data);
    error.exchange = exchange;
    throw error;
  }
  return data;
}

/* ---------------- Network protocol evidence ---------------- */
const FACE_TRACE_PATHS = new Set([
  '/api/face/status',
  '/api/face/challenge',
  '/api/face/verify',
  '/api/checkin',
  '/api/checkout',
  '/api/face/desktop/start',
  '/api/face/desktop/verify',
]);

const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

function textBytes(text) {
  const value = String(text ?? '');
  try { return new TextEncoder().encode(value).length; }
  catch { return value.length; }
}

function decodeBase64Utf8(value) {
  if (!value) return '';
  try {
    const binary = atob(value);
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  } catch { return ''; }
}

function recordHttpExchange(entry) {
  state.httpLog.push(entry);
  if (state.httpLog.length > 80) {
    state.httpLog.splice(0, state.httpLog.length - 80);
  }
  window.dispatchEvent(new CustomEvent('cc:http', { detail: entry }));
}

function faceExchanges(since = 0) {
  return state.httpLog.slice(since).filter(e => {
    const path = String(e.path || '').split('?')[0];
    return FACE_TRACE_PATHS.has(path);
  });
}

function fmtBytes(n) {
  const value = Number(n) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

function netStatusClass(e) {
  return e.status >= 200 && e.status < 400 ? 'ok' : 'err';
}

function netRowHtml(e) {
  const code = e.status ? `${e.status} ${e.statusText || ''}`.trim() : 'TCP lỗi';
  return `<div class="net-step ${netStatusClass(e)}">
    <span class="net-method">${esc(e.method || 'GET')}</span>
    <span class="net-path">${esc(e.path || '')}</span>
    <span class="net-code">${esc(code)}</span>
    <span class="net-timing">${e.duration || 0} ms · ${fmtBytes(e.responseBytes)}</span>
  </div>`;
}

function renderNetEvidence(root, since = 0) {
  const panel = $('#net-evidence', root);
  if (!panel) return;
  const rows = faceExchanges(since);
  const last = rows[rows.length - 1];
  const summary = $('#net-summary', root);
  const storage = $('#net-storage', root);
  const steps = $('#net-steps', root);
  const traceEl = $('#net-trace', root);

  if (summary) {
    summary.textContent = last
      ? `HTTP/1.1 · ${last.headers.connection || 'keep-alive'} · ${last.duration} ms`
      : 'HTTP/1.1 over TCP · chưa có request';
  }
  if (steps) {
    steps.innerHTML = rows.length
      ? rows.map(netRowHtml).join('')
      : '<div class="net-empty">Chưa có request FaceID.</div>';
  }
  if (storage) {
    const s = state.lastFaceStorage;
    storage.textContent = s
      ? `Lưu trữ: ${s.storage || 'MySQL'} · ${s.persistence || 'face_challenges, face_tokens, face_sessions, face_verification_logs'}`
      : 'Lưu trữ: MySQL · challenge/token/session/audit ghi trực tiếp database';
  }
  if (traceEl) {
    const traced = [...rows].reverse().find(e => e.trace);
    traceEl.textContent = traced ? traced.trace : 'Chưa có X-Request-Trace.';
  }
}

function protocolEvidenceCard() {
  const rows = Array.isArray(state.lastAttendanceTrace) ? state.lastAttendanceTrace : [];
  if (!rows.length) return '';
  const last = rows[rows.length - 1];
  const trace = [...rows].reverse().find(e => e.trace)?.trace || '';
  return `
    <section class="card card-pad" style="margin-top:20px">
      <div class="card-head">
        <div>
          <div class="card-title-row">${icon('info')}<span class="card-title">Bằng chứng giao thức lần chấm công gần nhất</span></div>
          <div class="card-sub">Request/response HTTP/1.1 thật trên TCP socket · dữ liệu FaceID đã lưu MySQL</div>
        </div>
        <span class="badge info">${rows.length} request</span>
      </div>
      <div class="net-evidence">
        <div class="net-evidence-head">
          <strong>HTTP/1.1 over TCP</strong>
          <span>${esc(last.headers.connection || 'keep-alive')} · ${last.duration} ms</span>
        </div>
        <div class="net-steps">${rows.map(netRowHtml).join('')}</div>
        <div class="net-storage">Lưu trữ: MySQL · face_challenges, face_tokens, face_sessions, face_verification_logs</div>
        <pre class="net-trace">${esc(trace || 'X-Request-Trace không có trong response.')}</pre>
      </div>
    </section>`;
}

function handleUnauthorized() {
  clearSession();
  showLogin('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
}

/* ---------------- Formatting ---------------- */
function serverNow() { return new Date(Date.now() + state.offsetMs); }

function setServerTime(dateISO, hhmmss) {
  if (!dateISO || !hhmmss) return;
  const [y, mo, d] = dateISO.split('-').map(Number);
  const [h, mi, s] = hhmmss.split(':').map(Number);
  if (!y || !mo || !d) return;
  const server = new Date(y, mo - 1, d, h || 0, mi || 0, s || 0);
  state.offsetMs = server.getTime() - Date.now();
}

function isoOf(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}
function isoToday() { return isoOf(serverNow()); }
function firstOfMonthISO() {
  const d = serverNow();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`;
}
function daysAgoISO(days) {
  const d = serverNow();
  return isoOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - days));
}
function nowHMSS() {
  const d = serverNow();
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}
function hmss(date) {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

function fmtDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
function weekdayName(iso) {
  const names = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
  const d = new Date(`${iso}T00:00:00`);
  return isNaN(d) ? '' : names[d.getDay()];
}
function parseMinutes(t) {
  if (!t) return null;
  const p = String(t).split(':').map(Number);
  if (p.length < 2 || p.some(isNaN)) return null;
  return p[0] * 60 + p[1] + (p[2] || 0) / 60;
}
function workedMinutes(checkIn, checkOut) {
  const a = parseMinutes(checkIn);
  const b = checkOut ? parseMinutes(checkOut) : (serverNow().getHours() * 60 + serverNow().getMinutes() + serverNow().getSeconds() / 60);
  if (a === null || b === null) return 0;
  let m = b - a;
  if (m < 0) m += 24 * 60;
  return Math.max(0, Math.round(m));
}
function fmtDuration(minutes) {
  const m = Math.max(0, Math.round(minutes || 0));
  if (m < 60) return `${m} phút`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}g ${r}p` : `${h} giờ`;
}
function fmtHours(minutes) {
  return `${(Math.max(0, minutes || 0) / 60).toFixed(1)}h`;
}
function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/* ---------------- Toast ---------------- */
function toast(title, message = '', type = 'success') {
  const root = $('#toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  const ic = type === 'error' ? 'alert' : type === 'info' ? 'info' : 'check-circle';
  el.innerHTML = `
    <span class="toast-ic">${icon(ic)}</span>
    <div>
      <strong>${esc(title)}</strong>
      ${message ? `<p>${esc(message)}</p>` : ''}
    </div>`;
  root.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 220);
  }, 3800);
}

/* ---------------- Modal ---------------- */
function openModal({
  title,
  subtitle = '',
  body = '',
  confirmText = 'Xác nhận',
  cancelText = 'Hủy',
  tone = 'primary',
  iconName = 'info',
  wide = false,
  hideCancel = false,
  onConfirm = null,
  onClose = null,
}) {
  return new Promise(resolve => {
    const root = $('#modal-root');
    const confirmClass = tone === 'danger' ? 'btn-danger'
      : tone === 'success' ? 'btn-success' : 'btn-primary';

    root.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal ${wide ? 'modal-wide' : ''}" role="dialog" aria-modal="true">
          <div class="modal-head">
            <div class="modal-ic ${tone === 'primary' ? '' : tone}">${icon(iconName)}</div>
            <div>
              <h3>${esc(title)}</h3>
              ${subtitle ? `<p>${esc(subtitle)}</p>` : ''}
            </div>
          </div>
          <div class="modal-body">${body}</div>
          <div class="modal-error" role="alert"></div>
          <div class="modal-foot">
            ${hideCancel ? '' : `<button type="button" class="btn btn-ghost modal-cancel">${esc(cancelText)}</button>`}
            <button type="button" class="btn ${confirmClass} modal-confirm">${esc(confirmText)}</button>
          </div>
        </div>
      </div>`;

    const backdrop = $('.modal-backdrop', root);
    const errBox = $('.modal-error', root);
    let done = false;

    const close = value => {
      if (done) return;
      done = true;
      try { onClose?.(value); } catch (e) { console.warn(e); }
      root.innerHTML = '';
      document.removeEventListener('keydown', onKey);
      resolve(value);
    };

    const onKey = e => {
      if (e.key === 'Escape') close(false);
      if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') {
        // Enter trong input của modal = xác nhận
        if (e.target.closest('.modal')) $('.modal-confirm', root)?.click();
      }
    };
    document.addEventListener('keydown', onKey);

    $('.modal-cancel', root)?.addEventListener('click', () => close(false));
    backdrop.addEventListener('mousedown', e => { if (e.target === backdrop) close(false); });

    $('.modal-confirm', root).addEventListener('click', async e => {
      const btn = e.currentTarget;
      btn.disabled = true;
      errBox.textContent = '';
      try {
        const result = onConfirm ? await onConfirm(root) : true;
        if (result !== false) close(true);
      } catch (err) {
        errBox.textContent = err?.message || String(err);
      } finally {
        btn.disabled = false;
      }
    });

    setTimeout(() => {
      const first = $('input, select, textarea', root);
      if (first) first.focus();
    }, 40);
  });
}

function confirmDialog({ title, message, confirmText = 'Xác nhận', tone = 'danger', iconName = 'alert' }) {
  return openModal({
    title,
    body: `<p>${message}</p>`,
    confirmText,
    tone,
    iconName,
    onConfirm: () => true,
  });
}

/* ---------------- Theme ---------------- */
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('cc.theme', theme); } catch {}
  const btn = $('#theme-btn');
  if (btn) btn.innerHTML = icon(theme === 'dark' ? 'sun' : 'moon');
}

/* ---------------- Header clock ---------------- */
let globalClockTimer = null;

function startGlobalClock() {
  clearInterval(globalClockTimer);
  const tick = () => {
    const d = serverNow();
    const text = hmss(d);
    $$('[data-clock]').forEach(el => { el.textContent = text; });
    const top = $('#top-clock');
    if (top) top.textContent = text;
  };
  tick();
  globalClockTimer = setInterval(tick, 1000);
}

function cleanupTimers() {
  state.timers.forEach(t => clearInterval(t));
  state.timers = [];
}

/* ---------------- Sidebar ---------------- */
function openSidebar() {
  $('#sidebar')?.classList.add('open');
  $('#sidebar-backdrop')?.classList.add('show');
}
function closeSidebar() {
  $('#sidebar')?.classList.remove('open');
  $('#sidebar-backdrop')?.classList.remove('show');
}

/* ---------------- Route table ---------------- */
const ROUTES = {
  dashboard: {
    title: 'Trang chủ',
    sub: 'Tổng quan hệ thống chấm công',
    render: renderDashboard,
  },
  attendance: {
    title: 'Chấm công hôm nay',
    sub: 'Điểm danh vào / ra — giờ do server ghi nhận',
    render: renderAttendance,
  },
  history: {
    title: 'Lịch sử chấm công',
    sub: 'Tra cứu theo khoảng ngày',
    render: root => renderHistory(root, false),
  },
  stats: {
    title: 'Thống kê',
    sub: 'Số liệu chấm công của bạn',
    render: renderStats,
  },
  leaves: {
    title: 'Xin nghỉ phép',
    sub: 'Gửi đơn và theo dõi trạng thái',
    render: root => renderLeaves(root, false),
  },
  shifts: {
    title: 'Ca làm việc',
    sub: 'Đăng ký ca sáng / chiều / tối',
    render: renderShifts,
  },
  notes: {
    title: 'Ghi chú công việc',
    sub: 'Kế hoạch và nội dung trong ngày',
    render: root => renderNotes(root, false),
  },
  profile: {
    title: 'Hồ sơ & mật khẩu',
    sub: 'Thông tin tài khoản và bảo mật',
    render: renderProfile,
  },
  'admin-attendance': {
    title: 'Bảng chấm công',
    sub: 'Toàn bộ nhân viên — lọc và xuất CSV',
    admin: true,
    render: root => renderHistory(root, true),
  },
  'admin-users': {
    title: 'Quản lý nhân viên',
    sub: 'Thêm, sửa, xóa tài khoản',
    admin: true,
    render: renderAdminUsers,
  },
  'admin-leaves': {
    title: 'Duyệt nghỉ phép',
    sub: 'Xử lý đơn của nhân viên',
    admin: true,
    render: root => renderLeaves(root, true),
  },
  'admin-notes': {
    title: 'Ghi chú nhân viên',
    sub: 'Xem ghi chú công việc toàn công ty',
    admin: true,
    render: root => renderNotes(root, true),
  },
  'admin-monitor': {
    title: 'Giám sát Online / Offline',
    sub: 'Theo dõi kết nối và hoạt động của nhân viên',
    admin: true,
    render: renderAdminMonitor,
  },
};

function navigate(page) {
  if (location.hash !== `#/${page}`) location.hash = `#/${page}`;
  else renderRoute();
}

function renderRoute() {
  if (!state.user) { showLogin(); return; }

  let key = (location.hash || '').replace(/^#\/?/, '') || 'dashboard';
  let route = ROUTES[key];
  if (!route) { key = 'dashboard'; route = ROUTES.dashboard; }

  if (route.admin && state.user.role !== 'ADMIN') {
    location.hash = '#/dashboard';
    return;
  }

  cleanupTimers();
  state.currentPage = key;
  closeSidebar();

  $$('#nav .nav-item[data-page]').forEach(a => {
    a.classList.toggle('active', a.dataset.page === key);
  });

  const titleEl = $('#page-title');
  const subEl = $('#page-subtitle');
  const isAdminStats = key === 'stats' && state.user.role === 'ADMIN';
  if (titleEl) titleEl.textContent = isAdminStats ? 'Thống kê toàn công ty' : route.title;
  if (subEl) subEl.textContent = isAdminStats
    ? 'Tổng hợp chấm công của tất cả nhân viên — đọc trực tiếp từ MySQL'
    : route.sub;

  const page = $('#page');
  page.innerHTML = `
    <div class="skeleton sk-hero"></div>
    <div class="stat-grid">
      <div class="skeleton sk-row"></div>
      <div class="skeleton sk-row"></div>
      <div class="skeleton sk-row"></div>
      <div class="skeleton sk-row"></div>
    </div>
    <div class="card card-pad" style="margin-top:20px">
      <div class="sk-lines">
        <div class="skeleton sk-line short"></div>
        <div class="skeleton sk-line"></div>
        <div class="skeleton sk-line"></div>
      </div>
    </div>`;

  window.scrollTo({ top: 0, behavior: 'smooth' });

  Promise.resolve(route.render(page)).catch(err => {
    if (err?.status === 401) return;
    page.innerHTML = pageError(err);
  });
}

function pageError(err) {
  return `
    <div class="page-error card">
      ${icon('alert-triangle', 'icon-xl')}
      <strong>Không tải được dữ liệu</strong>
      <p>${esc(err?.message || 'Lỗi không xác định')}</p>
      <button type="button" class="btn btn-primary" onclick="renderRoute()">${icon('refresh')} Thử lại</button>
    </div>`;
}

/* ---------------- Auth flow ---------------- */
function showLogin(message = '', success = false) {
  cleanupTimers();
  clearInterval(globalClockTimer);
  document.body.classList.remove('is-admin');
  $('#app-view').hidden = true;
  const loginView = $('#login-view');
  loginView.hidden = false;
  const errBox = $('#login-error');
  errBox.textContent = message;
  errBox.classList.toggle('is-success', !!success);
  switchAuthTab('login');
  const hash = location.hash;
  if (hash) history.replaceState(null, '', location.pathname + location.search);
  setTimeout(() => $('#login-username')?.focus(), 60);
}

/** Chuyển tab Đăng nhập / Đăng ký trong màn hình auth. */
function switchAuthTab(tab) {
  const isRegister = tab === 'register';
  $$('[data-auth-tab]').forEach(btn => {
    const active = btn.dataset.authTab === (isRegister ? 'register' : 'login');
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  const loginPane = $('#auth-login-pane');
  const registerPane = $('#auth-register-pane');
  if (loginPane) loginPane.hidden = isRegister;
  if (registerPane) registerPane.hidden = !isRegister;
  const title = $('#auth-title');
  const sub = $('#auth-sub');
  if (title) title.textContent = isRegister ? 'Tạo tài khoản mới' : 'Chào mừng trở lại';
  if (sub) sub.textContent = isRegister
    ? 'Đăng ký tài khoản nhân viên để bắt đầu chấm công'
    : 'Đăng nhập để bắt đầu ngày làm việc';
  if (isRegister) setTimeout(() => $('#register-username')?.focus(), 50);
}

function showApp() {
  if (!state.user) { showLogin(); return; }
  $('#login-view').hidden = true;
  $('#app-view').hidden = false;

  const isAdmin = state.user.role === 'ADMIN';
  document.body.classList.toggle('is-admin', isAdmin);

  const name = state.user.fullName || state.user.username;
  const roleText = isAdmin ? 'Quản trị viên' : 'Nhân viên';
  const ini = initials(name);

  ['sidebar-avatar', 'topbar-avatar'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = ini;
  });
  ['sidebar-name', 'topbar-name'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = name;
  });
  ['sidebar-role', 'topbar-role'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = roleText;
  });

  startGlobalClock();

  if (!location.hash) location.hash = '#/dashboard';
  else renderRoute();
}

async function login(username, password) {
  const data = await api('/api/login', { method: 'POST', body: { username, password } });
  persistSession(data.token, data.user);
  showApp();
  toast('Đăng nhập thành công', `Xin chào ${data.user.fullName || data.user.username}!`);
}

async function logout() {
  try {
    if (state.token) await api('/api/logout', { method: 'POST', body: {} });
  } catch { /* bỏ qua */ }
  clearSession();
  showLogin();
  toast('Đã đăng xuất', 'Hẹn gặp lại bạn!', 'info');
}

/* ---------------- Shared render helpers ---------------- */
function userCell(row) {
  const name = row.fullName || row.username;
  return `
    <div class="cell-user">
      <div class="avatar">${esc(initials(name))}</div>
      <div>
        <strong>${esc(name)}</strong>
        <small>@${esc(row.username)}</small>
      </div>
    </div>`;
}

function rowStatus(row) {
  if (row.checkOut) return 'COMPLETED';
  if (row.checkIn) return 'WORKING';
  return 'ABSENT';
}

function rowStatusBadge(row) {
  const s = rowStatus(row);
  if (s === 'COMPLETED') return '<span class="badge success">Hoàn thành</span>';
  if (s === 'WORKING') return '<span class="badge warning">Đang làm</span>';
  return '<span class="badge neutral">Chưa vào</span>';
}

function isLate(row) {
  return row.checkIn && row.checkIn > '08:00:00';
}

function roleBadge(role) {
  return role === 'ADMIN'
    ? '<span class="badge teal">Quản trị</span>'
    : '<span class="badge info">Nhân viên</span>';
}

function leaveStatusBadge(status) {
  if (status === 'APPROVED') return '<span class="badge success">Đã duyệt</span>';
  if (status === 'REJECTED') return '<span class="badge danger">Từ chối</span>';
  return '<span class="badge warning">Chờ duyệt</span>';
}

function leaveTypeLabel(type) {
  return ({ NGHI_PHEP: 'Nghỉ phép', DI_MUON: 'Đi muộn', CONG_TAC: 'Công tác' })[type] || type || 'Nghỉ phép';
}

function leaveTypeBadge(type) {
  const cls = type === 'DI_MUON' ? 'warning' : type === 'CONG_TAC' ? 'info' : 'teal';
  return `<span class="badge ${cls}">${esc(leaveTypeLabel(type))}</span>`;
}

function shiftLabel(type) {
  return ({ SANG: 'Ca sáng', CHIEU: 'Ca chiều', TOI: 'Ca tối' })[type] || type;
}
function shiftTime(type) {
  return ({ SANG: '08:00 – 12:00', CHIEU: '13:00 – 17:00', TOI: '18:00 – 22:00' })[type] || '';
}

function emptyState(title, text, iconName = 'info') {
  return `
    <div class="empty">
      <div class="empty-ic">${icon(iconName)}</div>
      <strong>${esc(title)}</strong>
      <p>${esc(text)}</p>
    </div>`;
}

function historyTable(rows, showUser) {
  if (!rows.length) {
    return emptyState('Chưa có dữ liệu', 'Chưa có bản ghi chấm công nào trong khoảng thời gian này.', 'history');
  }
  return `
    <div class="table-wrap">
      <table class="data">
        <thead>
          <tr>
            ${showUser ? '<th>Nhân viên</th>' : ''}
            <th>Ngày</th>
            <th>Giờ vào</th>
            <th>Giờ ra</th>
            <th>Thời gian</th>
            <th>Trạng thái</th>
            <th>FaceID</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(row => {
            const done = row.checkOut ? workedMinutes(row.checkIn, row.checkOut) : null;
            const inScore = row.checkinFaceScore != null
              ? `<span class="badge success">In ${Math.round(row.checkinFaceScore * 100)}%</span>` : '';
            const outScore = row.checkoutFaceScore != null
              ? `<span class="badge success">Out ${Math.round(row.checkoutFaceScore * 100)}%</span>` : '';
            const faceCell = row.checkinFaceVerified || row.checkoutFaceVerified
              ? `<div class="face-badges">${inScore}${outScore}</div>`
              : '<span class="muted">—</span>';
            return `
              <tr>
                ${showUser ? `<td>${userCell(row)}</td>` : ''}
                <td class="strong nowrap">${esc(fmtDate(row.date))}</td>
                <td class="mono nowrap">${row.checkIn ? esc(row.checkIn) : '—'}${isLate(row) ? ' <span class="badge warning" style="margin-left:6px">Muộn</span>' : ''}</td>
                <td class="mono nowrap">${row.checkOut ? esc(row.checkOut) : '—'}</td>
                <td class="nowrap">${done === null ? '<span class="muted">Đang tính…</span>' : esc(fmtDuration(done))}</td>
                <td>${rowStatusBadge(row)}</td>
                <td>${faceCell}</td>
              </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
}

function weekChart(rows, days = 7, large = false) {
  const map = new Map(rows.map(r => [r.date, r]));
  const items = [];
  const base = serverNow();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i);
    const iso = isoOf(d);
    const row = map.get(iso);
    let mins = 0;
    if (row?.checkIn) mins = workedMinutes(row.checkIn, row.checkOut);
    items.push({
      iso,
      label: `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`,
      wd: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][d.getDay()],
      mins,
      today: i === 0,
    });
  }
  const max = Math.max(60, ...items.map(it => it.mins));
  return `
    <div class="chart ${large ? 'chart-lg' : ''}">
      ${items.map(it => {
        const pct = it.mins ? Math.max(3, Math.round(it.mins / max * 100)) : 0;
        return `
          <div class="bar-col ${it.today ? 'today' : ''}" title="${esc(it.label)}: ${esc(fmtDuration(it.mins))}">
            <span class="bar-value">${it.mins ? esc(fmtHours(it.mins)) : ''}</span>
            <div class="bar-track"><div class="bar" style="height:${pct}%;${it.mins ? '' : 'min-height:0;opacity:0'}"></div></div>
            <span class="bar-label">${esc(it.wd)}<br>${esc(it.label.slice(0, 5))}</span>
          </div>`;
      }).join('')}
    </div>`;
}

/* ============================================================
   DASHBOARD
   ============================================================ */
async function renderDashboard(root) {
  if (state.user?.role === 'ADMIN') return renderAdminDashboard(root);
  const today = isoToday();
  const from = isoOf(new Date(serverNow().getFullYear(), serverNow().getMonth(), serverNow().getDate() - 6));

  const [att, hist] = await Promise.all([
    api('/api/attendance/today'),
    api(`/api/history?page=1&limit=7&from=${from}&to=${today}&user=${encodeURIComponent(state.user.username)}`),
  ]);

  setServerTime(att.date, att.serverTime);

  const rows = hist.data || [];
  const st = att.status;
  const statusLabel = st === 'WORKING' ? 'Đang làm việc' : st === 'COMPLETED' ? 'Đã hoàn thành' : 'Chưa chấm công';
  const statusCls = st === 'WORKING' ? 'working' : st === 'COMPLETED' ? 'done' : 'not';
  const firstName = (state.user.fullName || state.user.username).trim().split(/\s+/).pop();
  const completed = rows.filter(r => r.checkOut).length;
  const totalMins = rows.reduce((s, r) => s + (r.checkIn ? workedMinutes(r.checkIn, r.checkOut) : 0), 0);
  const lateCount = rows.filter(isLate).length;

  root.innerHTML = `
    <section class="hero">
      <div>
        <span class="eyebrow">${icon('sparkles', 'icon-sm')} ${esc(weekdayName(today))}, ${esc(fmtDate(today))}</span>
        <h2>Xin chào, ${esc(firstName)}!</h2>
        <p>${st === 'WORKING'
          ? 'Bạn đang trong ca làm việc. Đừng quên CHECK-OUT khi kết thúc ngày.'
          : st === 'COMPLETED'
            ? 'Hôm nay bạn đã chấm công đầy đủ. Chúc bạn một ngày tốt lành!'
            : 'Bạn chưa chấm công hôm nay. Bắt đầu ngày làm việc bằng một cú nhấp.'}</p>
        <div class="hero-meta">
          <span class="hero-chip">${icon('clock')} Vào: ${esc(att.checkIn || '—')}</span>
          <span class="hero-chip">${icon('timer')} Làm việc: ${esc(fmtDuration(att.workedMinutes))}</span>
          <span class="hero-chip">${icon('calendar')} ${esc(completed)}/${rows.length} ngày đủ giờ</span>
        </div>
      </div>
      <div class="hero-side">
        <span class="status-pill ${statusCls}">${esc(statusLabel)}</span>
        <div>
          <div class="hero-clock" data-clock>--:--:--</div>
          <div class="hero-clock-sub">Giờ máy chủ</div>
        </div>
        <a class="btn btn-light" href="#/attendance">${icon('clock')} Mở trang chấm công</a>
      </div>
    </section>

    <div class="stat-grid">
      <div class="stat-card green">
        <div class="stat-top"><span class="stat-ic">${icon('check-circle')}</span><span class="stat-label">Trạng thái</span></div>
        <div class="stat-value">${esc(statusLabel)}</div>
        <div class="stat-foot">Cập nhật theo thời gian thực</div>
      </div>
      <div class="stat-card blue">
        <div class="stat-top"><span class="stat-ic">${icon('login')}</span><span class="stat-label">Giờ vào</span></div>
        <div class="stat-value mono">${esc(att.checkIn || '—')}</div>
        <div class="stat-foot">${att.checkIn ? 'Server đã ghi nhận' : 'Chưa check-in hôm nay'}</div>
      </div>
      <div class="stat-card orange">
        <div class="stat-top"><span class="stat-ic">${icon('logout')}</span><span class="stat-label">Giờ ra</span></div>
        <div class="stat-value mono">${esc(att.checkOut || '—')}</div>
        <div class="stat-foot">${att.checkOut ? 'Đã kết thúc ngày' : 'Chưa check-out'}</div>
      </div>
      <div class="stat-card teal">
        <div class="stat-top"><span class="stat-ic">${icon('timer')}</span><span class="stat-label">Thời gian làm</span></div>
        <div class="stat-value">${esc(fmtDuration(att.workedMinutes))}</div>
        <div class="stat-foot">Trong ngày hôm nay</div>
      </div>
    </div>

    <div class="dash-grid">
      <section class="card card-pad">
        <div class="card-head">
          <div>
            <div class="card-title-row">${icon('chart')}<span class="card-title">7 ngày gần nhất</span></div>
            <div class="card-sub">Tổng thời gian làm việc theo ngày</div>
          </div>
          <span class="badge info">${esc(fmtHours(totalMins))} tổng</span>
        </div>
        ${weekChart(rows, 7)}
      </section>

      <div class="stack">
        <section class="card card-pad">
          <div class="card-head">
            <div>
              <div class="card-title-row">${icon('sparkles')}<span class="card-title">Tóm tắt nhanh</span></div>
              <div class="card-sub">7 ngày gần nhất</div>
            </div>
          </div>
          <div class="metric-list">
            <div class="metric-row"><span>${icon('check-circle')} Ngày đủ giờ</span><strong>${completed}/${rows.length}</strong></div>
            <div class="metric-row"><span>${icon('timer')} Tổng thời gian</span><strong>${esc(fmtHours(totalMins))}</strong></div>
            <div class="metric-row"><span>${icon('alert-triangle')} Lần đi muộn</span><strong>${lateCount}</strong></div>
            <div class="metric-row"><span>${icon('coffee')} Ngày nghỉ / thiếu</span><strong>${Math.max(0, 7 - rows.length)}</strong></div>
          </div>
        </section>

        <section class="card card-pad">
          <div class="card-head">
            <div>
              <div class="card-title-row">${icon('arrow-right')}<span class="card-title">Truy cập nhanh</span></div>
            </div>
          </div>
          <div class="quick-grid">
            <a class="quick-card" href="#/attendance"><span class="quick-ic">${icon('clock')}</span><strong>Chấm công</strong><small>Vào / ra hôm nay</small></a>
            <a class="quick-card" href="#/history"><span class="quick-ic">${icon('history')}</span><strong>Lịch sử</strong><small>Tra cứu chấm công</small></a>
            <a class="quick-card" href="#/leaves"><span class="quick-ic">${icon('calendar')}</span><strong>Nghỉ phép</strong><small>Gửi đơn mới</small></a>
          </div>
        </section>
      </div>
    </div>

    <section class="card card-pad" style="margin-top:20px">
      <div class="card-head">
        <div>
          <div class="card-title-row">${icon('history')}<span class="card-title">Chấm công gần đây</span></div>
          <div class="card-sub">7 ngày gần nhất</div>
        </div>
        <a class="btn btn-soft btn-sm" href="#/history">Xem tất cả ${icon('arrow-right', 'icon-sm')}</a>
      </div>
      ${historyTable(rows, false)}
    </section>`;
}

/* ============================================================
   ADMIN DASHBOARD
   ============================================================ */
async function renderAdminDashboard(root) {
  const [stats, leaves, clients, attendance] = await Promise.all([
    api('/api/dashboard/stats'),
    api('/api/admin/leaves'),
    api('/api/admin/clients'),
    api('/api/admin/all'),
  ]);

  const pending = (leaves.data || []).filter(r => r.status === 'PENDING');
  const staff = clients.data || [];
  const online = staff.filter(c => c.status === 'ONLINE').length;
  const rows = (attendance.data || []).slice(0, 10);
  const today = stats.date || isoToday();

  root.innerHTML = `
    <section class="hero admin-hero">
      <div>
        <span class="eyebrow">${icon('shield', 'icon-sm')} Quản trị hệ thống · ${esc(weekdayName(today))}, ${esc(fmtDate(today))}</span>
        <h2>Xin chào, ${esc(state.user.fullName || 'Quản trị viên')}!</h2>
        <p>Tổng quan realtime toàn công ty. Duyệt đơn, theo dõi chấm công và giám sát nhân viên online.</p>
        <div class="hero-meta">
          <span class="hero-chip">${icon('users')} ${stats.totalEmployees} nhân viên</span>
          <span class="hero-chip">${icon('check-circle')} ${stats.present} đi làm</span>
          <span class="hero-chip">${icon('alert-triangle')} ${stats.pendingLeaves} đơn chờ duyệt</span>
          <span class="hero-chip">${icon('activity')} ${online} online</span>
        </div>
      </div>
      <div class="hero-side">
        <span class="status-pill working">ADMIN</span>
        <div>
          <div class="hero-clock" data-clock>--:--:--</div>
          <div class="hero-clock-sub">Giờ máy chủ</div>
        </div>
        <a class="btn btn-light" href="#/admin-monitor">${icon('activity')} Giám sát online</a>
      </div>
    </section>

    <div class="stat-grid">
      <div class="stat-card blue">
        <div class="stat-top"><span class="stat-ic">${icon('users')}</span><span class="stat-label">Tổng nhân viên</span></div>
        <div class="stat-value">${stats.totalEmployees}</div>
        <div class="stat-foot">${stats.totalUsers} tài khoản hệ thống</div>
      </div>
      <div class="stat-card green">
        <div class="stat-top"><span class="stat-ic">${icon('check-circle')}</span><span class="stat-label">Đi làm hôm nay</span></div>
        <div class="stat-value">${stats.present}</div>
        <div class="stat-foot">${stats.attendanceRate}% tỉ lệ có mặt · ${stats.working} đang làm</div>
      </div>
      <div class="stat-card orange">
        <div class="stat-top"><span class="stat-ic">${icon('coffee')}</span><span class="stat-label">Vắng / chưa chấm</span></div>
        <div class="stat-value">${stats.absent}</div>
        <div class="stat-foot">${stats.completed} đã hoàn thành hôm nay</div>
      </div>
      <div class="stat-card teal">
        <div class="stat-top"><span class="stat-ic">${icon('alert-triangle')}</span><span class="stat-label">Đi muộn</span></div>
        <div class="stat-value">${stats.late}</div>
        <div class="stat-foot">${stats.pendingLeaves} đơn đang chờ duyệt</div>
      </div>
    </div>

    <div class="dash-grid" style="margin-top:20px">
      <section class="card card-pad">
        <div class="card-head">
          <div>
            <div class="card-title-row">${icon('history')}<span class="card-title">Chấm công gần đây</span></div>
            <div class="card-sub">Dữ liệu mới nhất toàn công ty</div>
          </div>
          <a class="btn btn-soft btn-sm" href="#/admin-attendance">Xem tất cả ${icon('arrow-right', 'icon-sm')}</a>
        </div>
        ${historyTable(rows, true)}
      </section>

      <div class="stack">
        <section class="card card-pad">
          <div class="card-head">
            <div>
              <div class="card-title-row">${icon('calendar')}<span class="card-title">Đơn chờ duyệt</span></div>
              <div class="card-sub">${pending.length} đơn cần xử lý</div>
            </div>
            <a class="btn btn-soft btn-sm" href="#/admin-leaves">Mở trang duyệt</a>
          </div>
          ${pending.length ? pending.slice(0, 4).map(r => `
            <div class="pending-row">
              <div class="pending-main">
                ${userCell(r)}
                <div class="pending-meta">${leaveTypeBadge(r.leaveType)} <span>${esc(fmtDate(r.startDate))}</span></div>
              </div>
              <div class="table-actions">
                <button type="button" class="icon-btn success" data-admin-approve="${r.id}" title="Duyệt">${icon('check')}</button>
                <button type="button" class="icon-btn danger" data-admin-reject="${r.id}" title="Từ chối">${icon('x')}</button>
              </div>
            </div>`).join('') : emptyState('Không có đơn chờ', 'Tất cả đơn đã được xử lý.', 'check-circle')}
        </section>

        <section class="card card-pad">
          <div class="card-head">
            <div>
              <div class="card-title-row">${icon('activity')}<span class="card-title">Giám sát Online</span></div>
              <div class="card-sub">${online} online · ${Math.max(0, staff.length - online)} offline</div>
            </div>
            <a class="btn btn-soft btn-sm" href="#/admin-monitor">Chi tiết</a>
          </div>
          <div class="monitor-mini-list">
            ${staff.slice(0, 5).map(c => `
              <div class="monitor-mini">
                ${userCell(c)}
                <span class="monitor-status ${c.status === 'ONLINE' ? 'on' : 'off'}">
                  <span class="monitor-dot"></span>${c.status === 'ONLINE' ? 'Online' : 'Offline'}
                </span>
              </div>`).join('') || emptyState('Chưa có dữ liệu', 'Chưa có nhân viên đăng nhập.', 'users')}
          </div>
        </section>
      </div>
    </div>`;

  const resolveLeave = async (id, status) => {
    try {
      await api('/api/leave/approve', { method: 'PUT', body: { id: Number(id), status } });
      toast(status === 'APPROVED' ? 'Đã duyệt đơn' : 'Đã từ chối đơn', '', 'success');
      await renderAdminDashboard(root);
    } catch (err) {
      toast('Không cập nhật được', err.message, 'error');
    }
  };

  $$('[data-admin-approve]', root).forEach(btn =>
    btn.addEventListener('click', () => resolveLeave(btn.dataset.adminApprove, 'APPROVED')));
  $$('[data-admin-reject]', root).forEach(btn =>
    btn.addEventListener('click', () => resolveLeave(btn.dataset.adminReject, 'REJECTED')));
}

async function renderAdminMonitor(root) {
  const data = await api('/api/admin/clients');
  const rows = data.data || [];
  const online = rows.filter(c => c.status === 'ONLINE').length;

  root.innerHTML = `
    <section class="card card-pad">
      <div class="card-head">
        <div>
          <div class="card-title-row">${icon('activity')}<span class="card-title">Giám sát nhân viên Online / Offline</span></div>
          <div class="card-sub">${rows.length} tài khoản · ${online} online · ${Math.max(0, rows.length - online)} offline</div>
        </div>
        <button type="button" class="btn btn-soft btn-sm" id="monitor-refresh">${icon('refresh')} Làm mới</button>
      </div>
      ${rows.length ? `
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>Nhân viên</th><th>Phòng ban</th><th>Trạng thái</th><th>IP</th><th>Đăng nhập</th><th>Hoạt động cuối</th><th>Requests</th></tr></thead>
          <tbody>
            ${rows.map(c => `
              <tr>
                <td>${userCell(c)}</td>
                <td>${esc(c.department || '—')}</td>
                <td><span class="monitor-status ${c.status === 'ONLINE' ? 'on' : 'off'}"><span class="monitor-dot"></span>${c.status === 'ONLINE' ? 'Online' : 'Offline'}</span></td>
                <td class="mono">${esc(c.ip || '—')}${c.port ? `:${c.port}` : ''}</td>
                <td class="mono">${esc(c.loginTime || '—')}</td>
                <td class="mono">${esc(c.lastActivity || '—')}</td>
                <td>${c.requestCount || 0}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>` : emptyState('Chưa có dữ liệu', 'Chưa có nhân viên kết nối.', 'users')}
    </section>`;

  $('#monitor-refresh')?.addEventListener('click', () => renderAdminMonitor(root));
}

/* ============================================================
   ATTENDANCE — FaceID mô phỏng + GPS
   ============================================================ */
function getGeo() {
  const fallback = {
    lat: null,
    lng: null,
    accuracy: 0,
    source: 'none',
    error: 'Trình duyệt không hỗ trợ GPS',
  };
  return new Promise(resolve => {
    if (!navigator.geolocation) return resolve(fallback);
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(fallback);
    }, 5000);
    navigator.geolocation.getCurrentPosition(
      pos => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy || 0),
          source: 'gps',
          error: '',
        });
      },
      err => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ ...fallback, error: err?.message || 'Không lấy được GPS' });
      },
      { enableHighAccuracy: true, timeout: 4500, maximumAge: 30000 }
    );
  });
}

function faceScanMarkup(actionName) {
  return `
    <div class="face-scan face-scan-live">
      <div class="face-stage">
        <video id="face-video" class="face-video" autoplay playsinline muted></video>
        <canvas id="face-overlay" class="face-overlay"></canvas>
        <div class="face-frame">
          <span class="face-corner tl"></span><span class="face-corner tr"></span>
          <span class="face-corner bl"></span><span class="face-corner br"></span>
          <div class="face-oval"></div>
          <div class="scan-line"></div>
        </div>
        <div class="face-live-badge"><span class="live-dot"></span> CAMERA LIVE</div>
        <div class="face-loading" id="face-loading"><span class="spinner"></span> Đang khởi động camera…</div>
      </div>
      <div class="face-status-row">
        <div class="face-status" id="face-status">Đang mở camera và tải model FaceID…</div>
        <button type="button" class="btn btn-ghost btn-sm" id="face-retry" hidden>Quét lại</button>
      </div>
      <div class="face-progress"><span id="face-progress-bar"></span></div>
      <div class="face-steps">
        <span class="face-step" data-step="detect">1 · Khuôn mặt</span>
        <span class="face-step" data-step="blink">2 · Chớp mắt</span>
        <span class="face-step" data-step="match">3 · So khớp</span>
      </div>
      <div class="geo-chip" id="geo-info">${icon('info')} Đang lấy vị trí GPS…</div>
    </div>
    <div class="metric-list" style="margin-top:14px">
      <div class="metric-row"><span>Hành động</span><strong>${esc(actionName)}</strong></div>
      <div class="metric-row"><span>Xác thực</span><strong id="face-engine-state">Camera thật + blink liveness</strong></div>
      <div class="metric-row"><span>Ghi nhận</span><strong>Server tự ghi giờ &amp; xác thực faceToken</strong></div>
    </div>
    <div class="net-evidence" id="net-evidence">
      <div class="net-evidence-head">
        <strong>Network Protocol Evidence</strong>
        <span class="net-summary" id="net-summary">HTTP/1.1 over TCP · chưa có request</span>
      </div>
      <div class="net-steps" id="net-steps"><div class="net-empty">Chưa có request FaceID.</div></div>
      <div class="net-storage" id="net-storage">Lưu trữ: MySQL · challenge/token/session/audit ghi trực tiếp database</div>
      <pre class="net-trace" id="net-trace">Chưa có X-Request-Trace.</pre>
    </div>
    <div class="field" style="margin-top:14px">
      <label>Ghi chú (không bắt buộc)</label>
      <div class="input-wrap"><input id="att-note" placeholder="VD: Đi muộn do kẹt xe…" /></div>
    </div>`;
}

async function renderAttendance(root) {
  const today = isoToday();

  const [att, hist] = await Promise.all([
    api('/api/attendance/today'),
    api(`/api/history?page=1&limit=5&to=${today}`),
  ]);

  setServerTime(att.date, att.serverTime);
  const rows = hist.data || [];
  const st = att.status;

  const statusLabel = st === 'WORKING' ? 'Đang làm việc' : st === 'COMPLETED' ? 'Đã hoàn thành' : 'Chưa check-in';
  const stateName = st === 'WORKING' ? 'working' : st === 'COMPLETED' ? 'completed' : 'not';
  const hint = st === 'WORKING'
    ? 'Đã ghi nhận giờ vào. Khi kết thúc, nhấn CHECK-OUT để chốt giờ ra.'
    : st === 'COMPLETED'
      ? 'Hôm nay bạn đã chấm công đầy đủ. Hẹn gặp lại vào ngày mai!'
      : 'Nhấn CHECK-IN để bắt đầu ngày làm việc. Giờ vào sẽ do server ghi lại.';

  const actionClass = st === 'WORKING' ? 'checkout' : st === 'COMPLETED' ? 'done' : 'checkin';
  const actionText = st === 'WORKING' ? 'CHECK-OUT NGAY' : st === 'COMPLETED' ? 'ĐÃ HOÀN THÀNH HÔM NAY' : 'CHECK-IN NGAY';
  const actionIcon = st === 'WORKING' ? 'logout' : st === 'COMPLETED' ? 'check-circle' : 'login';

  root.innerHTML = `
    <section class="att-hero" data-state="${stateName}">
      <div class="att-hero-left">
        <div class="att-date">${icon('calendar', 'icon-sm')} ${esc(weekdayName(att.date))}, ${esc(fmtDate(att.date))}</div>
        <h2 class="att-title">${esc(statusLabel)}</h2>
        <p class="att-hint">${esc(hint)}</p>
      </div>
      <div class="att-hero-right">
        <div class="att-clock" data-clock>--:--:--</div>
        <div class="att-clock-label">Giờ máy chủ</div>
      </div>
    </section>

    <div class="att-info-grid">
      <div class="info-card green">
        <span class="stat-ic">${icon('login')}</span>
        <div><div class="label">Giờ vào</div><div class="value mono">${esc(att.checkIn || '—')}</div></div>
      </div>
      <div class="info-card orange">
        <span class="stat-ic">${icon('logout')}</span>
        <div><div class="label">Giờ ra</div><div class="value mono">${esc(att.checkOut || '—')}</div></div>
      </div>
      <div class="info-card blue">
        <span class="stat-ic">${icon('timer')}</span>
        <div><div class="label">Thời gian làm</div><div class="value" id="att-worked">${esc(fmtDuration(att.workedMinutes))}</div></div>
      </div>
      <div class="info-card teal">
        <span class="stat-ic">${icon('check-circle')}</span>
        <div><div class="label">Trạng thái</div><div class="value">${esc(statusLabel)}</div></div>
      </div>
    </div>

    <div class="att-layout">
      <section class="card action-card">
        <h3>Một nút duy nhất — đúng trạng thái</h3>
        <p>Lần đầu trong ngày là CHECK-IN. Khi kết thúc là CHECK-OUT. Hệ thống tự đổi nút theo trạng thái thực tế.</p>

        <div class="att-timeline">
          <div class="tl-step ${att.checkIn ? 'done' : ''}">
            <span class="tl-dot">${icon(att.checkIn ? 'check' : 'login')}</span> Check-in
          </div>
          <div class="tl-line ${att.checkIn ? 'done' : ''}"></div>
          <div class="tl-step ${att.checkOut ? 'done' : ''}">
            <span class="tl-dot">${icon(att.checkOut ? 'check' : 'logout')}</span> Check-out
          </div>
        </div>

        <button type="button" class="btn att-action-btn ${actionClass}" id="att-action"
          ${st === 'COMPLETED' ? 'disabled' : ''}>
          ${icon(actionIcon)} ${actionText}
        </button>
        <button type="button" class="btn btn-ghost" id="att-password" style="width:100%;margin-top:10px"
          ${st === 'COMPLETED' ? 'disabled' : ''}>
          ${icon('key')} Chấm công bằng mật khẩu (dự phòng)
        </button>
        <div class="att-result" id="att-result"></div>
      </section>

      <section class="rules-card">
        <h3>${icon('info')} Quy tắc chấm công</h3>
        <ul class="rules-list">
          <li><span class="tick">${icon('check')}</span> Mỗi ngày chỉ CHECK-IN một lần.</li>
          <li><span class="tick">${icon('check')}</span> Phải CHECK-IN trước khi CHECK-OUT.</li>
          <li><span class="tick">${icon('check')}</span> Giờ vào / ra do server ghi nhận, không sửa được từ client.</li>
          <li><span class="tick">${icon('check')}</span> Ca làm chuẩn: 08:00 — 17:00.</li>
        </ul>
      </section>
    </div>

    <section class="card card-pad" style="margin-top:20px">
      <div class="card-head">
        <div>
          <div class="card-title-row">${icon('history')}<span class="card-title">5 ngày chấm công gần nhất</span></div>
          <div class="card-sub">Dữ liệu lấy trực tiếp từ server</div>
        </div>
        <span class="badge info">${rows.length} bản ghi</span>
      </div>
      ${historyTable(rows, false)}
    </section>

    ${protocolEvidenceCard()}`;

  // Live worked-time + clock
  const tick = () => {
    const workedEl = $('#att-worked');
    if (!workedEl) return;
    if (st === 'WORKING' && att.checkIn) {
      workedEl.textContent = fmtDuration(workedMinutes(att.checkIn, null));
    }
  };
  tick();
  state.timers.push(setInterval(tick, 1000));

  const btn = $('#att-action');
  if (btn && st !== 'COMPLETED') {
    btn.addEventListener('click', async () => {
      const isCheckIn = st !== 'WORKING';
      const actionName = isCheckIn ? 'CHECK-IN' : 'CHECK-OUT';
      const actionCode = isCheckIn ? 'CHECKIN' : 'CHECKOUT';
      const traceStart = state.httpLog.length;
      const geoPromise = getGeo();

      let scanner = null;
      let challengeId = '';
      let faceToken = '';
      let closed = false;

      const modalPromise = openModal({
        title: `FaceID & GPS — ${actionName}`,
        subtitle: 'Camera thật, phát hiện khuôn mặt, blink liveness và server tự so khớp trước khi chấm công.',
        iconName: isCheckIn ? 'login' : 'logout',
        tone: isCheckIn ? 'success' : 'warning',
        confirmText: `Xác nhận ${actionName}`,
        wide: true,
        body: faceScanMarkup(actionName),
        onClose: () => {
          closed = true;
          try { scanner?.stop(); } catch (e) {}
        },
        onConfirm: async modal => {
          const g = await geoPromise;
          if (!faceToken) {
            throw new Error('Chưa có faceToken. Hãy hoàn tất quét khuôn mặt và blink.');
          }
          const note = $('#att-note', modal)?.value.trim() || '';
          const res = await api(isCheckIn ? '/api/checkin' : '/api/checkout', {
            method: 'POST',
            body: {
              lat: g.lat,
              lng: g.lng,
              faceToken,
              note,
            },
          });
          state.lastAttendanceTrace = faceExchanges(traceStart);
          renderNetEvidence($('#modal-root'), traceStart);
          toast(
            isCheckIn ? 'Check-in thành công' : 'Check-out thành công',
            `FaceID server xác thực · ${g.source === 'gps' ? 'GPS thật' : 'Không có GPS'} · Server ghi nhận lúc ${res.time}`,
            'success'
          );
          renderRoute();
          return true;
        },
      });

      const root = $('#modal-root');
      const confirmBtn = $('.modal-confirm', root);
      const retryBtn = $('#face-retry', root);
      const loading = $('#face-loading', root);

      const statusEl = () => $('#face-status', root);
      const barEl = () => $('#face-progress-bar', root);
      const setStatus = (text, tone = '') => {
        const el = statusEl();
        if (!el) return;
        el.textContent = text;
        el.dataset.tone = tone;
      };
      const setProgress = p => {
        const bar = barEl();
        if (bar) bar.style.width = Math.max(0, Math.min(100, p)) + '%';
        const detect = $('[data-step="detect"]', root);
        const blink = $('[data-step="blink"]', root);
        const match = $('[data-step="match"]', root);
        if (detect && blink && match) {
          detect.classList.toggle('active', p >= 18 && p < 62);
          detect.classList.toggle('done', p >= 62);
          blink.classList.toggle('active', p >= 38 && p < 82);
          blink.classList.toggle('done', p >= 82);
          match.classList.toggle('active', p >= 82 && p < 100);
          match.classList.toggle('done', p >= 100);
        }
      };
      const setConfirm = (enabled, text) => {
        if (!confirmBtn) return;
        confirmBtn.disabled = !enabled;
        confirmBtn.textContent = text || `Xác nhận ${actionName}`;
      };
      const showError = err => {
        const message = err?.message || String(err || 'FaceID thất bại');
        setStatus(message, 'error');
        setProgress(0);
        setConfirm(false, 'Chưa xác thực FaceID');
        if (retryBtn) retryBtn.hidden = false;
        if (loading) loading.hidden = true;
        try { scanner?.stop(); } catch (e) {}
        scanner = null;
      };

      setConfirm(false, 'Đang quét FaceID...');

      geoPromise.then(g => {
        const info = $('#geo-info', root);
        if (!info) return;
        const source = g.source === 'gps' ? 'GPS thật' : 'Không lấy được GPS';
        const coords = g.lat != null ? `${g.lat}, ${g.lng}` : '—';
        const accuracy = g.source === 'gps' && g.accuracy ? ` · sai số ~${g.accuracy}m` : '';
        info.innerHTML = `${icon('info')} ${source}: ${coords}${accuracy}`;
      });

      const startScan = async () => {
        if (closed) return;
        faceToken = '';
        challengeId = '';
        setConfirm(false, 'Đang quét FaceID...');
        setProgress(6);
        setStatus('Bước 1/3 · GET /api/face/status — kiểm tra dữ liệu FaceID trong MySQL...');
        if (retryBtn) retryBtn.hidden = true;

        try {
          if (window.isSecureContext === false) {
            throw new Error('Camera bị chặn vì trang đang mở qua HTTP LAN. Hãy mở http://localhost:2020 hoặc dùng HTTPS, hoặc chọn "Chấm công bằng mật khẩu (dự phòng)".');
          }
          const faceStatus = await api('/api/face/status');
          state.lastFaceStorage = faceStatus;
          renderNetEvidence(root, traceStart);

          setStatus('Bước 2/3 · POST /api/face/challenge — xin challenge một lần...');
          const ch = await api('/api/face/challenge', {
            method: 'POST',
            body: { action: actionCode },
          });
          challengeId = ch.challengeId;
          renderNetEvidence(root, traceStart);
          if (closed) return;

          if (!window.FaceEngine) {
            throw new Error('Thiếu face-engine.js hoặc face-api.js trên trang');
          }

          scanner = new FaceEngine.FaceScanner({
            video: $('#face-video', root),
            overlay: $('#face-overlay', root),
            onStatus: text => {
              if (!closed) setStatus(text);
            },
            onProgress: p => {
              if (!closed) setProgress(p);
            },
            onError: err => {
              if (!closed) showError(err);
            },
            onReady: async payload => {
              if (closed) return;
              setProgress(90);
              setStatus('Khuôn mặt hợp lệ — server đang so khớp descriptor...');
              try {
                const res = await api('/api/face/verify', {
                  method: 'POST',
                  body: {
                    challengeId,
                    action: actionCode,
                    descriptor: payload.descriptor,
                    livenessScore: payload.livenessScore,
                    detectionScore: payload.detectionScore,
                    image: payload.image,
                  },
                });
                if (closed) return;
                faceToken = res.faceToken;
                renderNetEvidence(root, traceStart);
                try { scanner?.stop(); } catch (e) {}
                setProgress(100);
                setStatus(
                  res.enrolled
                    ? 'Đã đăng ký khuôn mặt lần đầu · FaceID hợp lệ'
                    : `FaceID hợp lệ · độ khớp ${Math.round((res.score || 0) * 100)}% · liveness ${Math.round((res.liveness || 0) * 100)}%`,
                  'success'
                );
                if (loading) loading.hidden = true;
                setConfirm(true, `Xác nhận ${actionName}`);
                if (res.enrolled) {
                  toast('Đã đăng ký FaceID', 'Lần quét đầu tiên đã lưu mẫu khuôn mặt của bạn.', 'info');
                }
              } catch (err) {
                renderNetEvidence(root, traceStart);
                showError(err);
              }
            },
          });

          await scanner.start();
          if (!closed && loading) loading.hidden = true;
          if (!closed) setStatus('Camera đã sẵn sàng — nhìn thẳng và chớp mắt.');
        } catch (err) {
          if (!closed) {
            renderNetEvidence(root, traceStart);
            showError(err);
          }
        }
      };

      retryBtn?.addEventListener('click', () => {
        setProgress(6);
        startScan();
      });

      setTimeout(startScan, 80);
      await modalPromise;
    });
  }

  const pwdBtn = $('#att-password');
  if (pwdBtn && st !== 'COMPLETED') {
    pwdBtn.addEventListener('click', async () => {
      const isCheckIn = st !== 'WORKING';
      const actionName = isCheckIn ? 'CHECK-IN' : 'CHECK-OUT';
      await openModal({
        title: `Xác thực bằng mật khẩu — ${actionName}`,
        subtitle: 'Phương án dự phòng khi camera/FaceID không khả dụng.',
        iconName: 'key',
        tone: isCheckIn ? 'success' : 'warning',
        confirmText: `Xác nhận ${actionName}`,
        body: `
          <div class="field">
            <label>Mật khẩu đăng nhập</label>
            <div class="input-wrap"><input id="manual-password" type="password" autocomplete="current-password" placeholder="Nhập mật khẩu..." /></div>
          </div>
          <div class="field">
            <label>Ghi chú (không bắt buộc)</label>
            <div class="input-wrap"><input id="manual-note" placeholder="VD: Camera không mở được..." /></div>
          </div>
          <p class="muted">Server tự xác minh mật khẩu với tài khoản đang đăng nhập; phương thức PASSWORD được ghi audit và lưu vào bản ghi chấm công.</p>`,
        onConfirm: async modal => {
          const password = $('#manual-password', modal)?.value || '';
          if (!password.trim()) throw new Error('Nhập mật khẩu để xác nhận.');
          const note = $('#manual-note', modal)?.value.trim() || '';
          const g = await getGeo();
          const res = await api(isCheckIn ? '/api/checkin' : '/api/checkout', {
            method: 'POST',
            body: {
              password,
              note,
              lat: g.lat,
              lng: g.lng,
              method: 'PASSWORD',
            },
          });
          toast(
            isCheckIn ? 'Check-in thành công' : 'Check-out thành công',
            `Xác thực bằng mật khẩu · Server ghi nhận lúc ${res.time}`,
            'success'
          );
          renderRoute();
          return true;
        },
      });
    });
  }
}

/* ============================================================
   HISTORY
   ============================================================ */
async function renderHistory(root, admin) {
  if (!state.historyView) {
    state.historyView = {
      page: 1,
      limit: 20,
      from: daysAgoISO(89),
      to: isoToday(),
      user: '',
      admin,
    };
  }
  const v = state.historyView;
  v.admin = admin;

  root.innerHTML = `
    <div class="filter-bar">
      <div class="field"><label>Từ ngày</label><input type="date" id="h-from" value="${esc(v.from)}" /></div>
      <div class="field"><label>Đến ngày</label><input type="date" id="h-to" value="${esc(v.to)}" /></div>
      ${admin ? `<div class="field grow"><label>Nhân viên</label><input type="text" id="h-user" placeholder="username (để trống = tất cả)" value="${esc(v.user)}" /></div>` : ''}
      <div class="field">
        <label>Số dòng</label>
        <select id="h-limit">
          ${[10, 20, 50, 100].map(n => `<option value="${n}" ${n === v.limit ? 'selected' : ''}>${n}</option>`).join('')}
        </select>
      </div>
      <button type="button" class="btn btn-primary" id="h-apply">${icon('search', 'icon-sm')} Lọc</button>
      <button type="button" class="btn btn-ghost" id="h-reset">${icon('refresh', 'icon-sm')} Đặt lại</button>
      <div class="spacer"></div>
      <button type="button" class="btn btn-soft" id="h-export">${icon('download', 'icon-sm')} Xuất CSV</button>
    </div>

    <section class="card card-pad">
      <div class="card-head">
        <div>
          <div class="card-title-row">${icon('history')}<span class="card-title">${admin ? 'Bảng chấm công toàn công ty' : 'Lịch sử chấm công'}</span></div>
          <div class="card-sub" id="h-summary">Đang tải…</div>
        </div>
        <span class="badge info" id="h-count">—</span>
      </div>
      <div id="h-body">
        <div class="sk-lines">
          <div class="skeleton sk-line"></div>
          <div class="skeleton sk-line"></div>
          <div class="skeleton sk-line short"></div>
        </div>
      </div>
    </section>`;

  const body = $('#h-body');
  const summary = $('#h-summary');
  const count = $('#h-count');

  const readFilters = () => {
    v.from = $('#h-from').value || daysAgoISO(89);
    v.to = $('#h-to').value || isoToday();
    v.limit = Number($('#h-limit').value) || 20;
    if (admin) v.user = ($('#h-user').value || '').trim();
    v.page = 1;
  };

  const load = async () => {
    body.innerHTML = `<div class="sk-lines"><div class="skeleton sk-line"></div><div class="skeleton sk-line"></div><div class="skeleton sk-line short"></div></div>`;
    const params = new URLSearchParams({
      page: String(v.page),
      limit: String(v.limit),
      from: v.from,
      to: v.to,
    });
    if (admin && v.user) params.set('user', v.user);

    const data = await api(`/api/history?${params}`);
    const rows = data.data || [];
    const total = data.total || 0;
    const totalPages = data.totalPages || 1;

    summary.textContent = `${fmtDate(v.from)} → ${fmtDate(v.to)} · ${total} bản ghi`;
    count.textContent = `${rows.length} / ${total}`;

    body.innerHTML = `
      ${historyTable(rows, admin)}
      <div class="pagination">
        <span class="info">Trang ${data.page || v.page} / ${Math.max(1, totalPages)}</span>
        <div class="controls">
          <button type="button" class="page-btn" data-page="${v.page - 1}" ${v.page <= 1 ? 'disabled' : ''}>${icon('chevron-left', 'icon-sm')}</button>
          <span class="page-btn current">${v.page}</span>
          <button type="button" class="page-btn" data-page="${v.page + 1}" ${v.page >= totalPages ? 'disabled' : ''}>${icon('chevron-right', 'icon-sm')}</button>
        </div>
      </div>`;

    $$('.page-btn[data-page]', body).forEach(btn => {
      btn.addEventListener('click', () => {
        const p = Number(btn.dataset.page);
        if (!p || p < 1 || p > totalPages) return;
        v.page = p;
        load().catch(err => toast('Lỗi tải dữ liệu', err.message, 'error'));
      });
    });
  };

  $('#h-apply').addEventListener('click', () => {
    readFilters();
    load().catch(err => toast('Lỗi tải dữ liệu', err.message, 'error'));
  });

  $('#h-reset').addEventListener('click', () => {
    v.page = 1;
    v.limit = 20;
    v.from = daysAgoISO(89);
    v.to = isoToday();
    v.user = '';
    $('#h-from').value = v.from;
    $('#h-to').value = v.to;
    $('#h-limit').value = '20';
    if (admin) $('#h-user').value = '';
    load().catch(err => toast('Lỗi tải dữ liệu', err.message, 'error'));
  });

  $('#h-export').addEventListener('click', async () => {
    try {
      readFilters();
      const params = new URLSearchParams({ from: v.from, to: v.to });
      const res = await fetch(`/api/export/csv?${params}`, {
        headers: state.token ? { Authorization: `Bearer ${state.token}` } : {},
      });
      if (!res.ok) throw new Error(`Máy chủ trả về ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `chamcong_${isoToday()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('Đã xuất CSV', 'File đang được tải xuống.', 'info');
    } catch (err) {
      toast('Không xuất được CSV', err.message, 'error');
    }
  });

  await load();
}

/* ============================================================
   STATS — ADMIN: tổng hợp toàn công ty, đọc trực tiếp MySQL
   GET /api/admin/stats?from=...&to=...
   ============================================================ */
let adminStatsRange = 'all';
const ADMIN_STATS_RANGES = [
  { key: 'all', label: 'Toàn bộ', days: 0 },
  { key: '7', label: '7 ngày', days: 7 },
  { key: '30', label: '30 ngày', days: 30 },
  { key: '90', label: '90 ngày', days: 90 },
];

function adminStatsQuery() {
  const range = ADMIN_STATS_RANGES.find(r => r.key === adminStatsRange) || ADMIN_STATS_RANGES[0];
  if (!range.days) return '';
  const base = serverNow();
  const from = isoOf(new Date(base.getFullYear(), base.getMonth(), base.getDate() - (range.days - 1)));
  return `?from=${from}&to=${isoToday()}`;
}

function miniStat(label, value, foot) {
  return `<div class="mini-stat">
    <span>${esc(label)}</span>
    <strong>${esc(String(value))}</strong>
    <small>${esc(foot)}</small>
  </div>`;
}

function rowsDaily(rows) {
  const map = new Map();
  rows.forEach(r => {
    if (!r.date || !r.checkIn) return;
    const cur = map.get(r.date) || { date: r.date, records: 0, totalMinutes: 0 };
    cur.records++;
    if (r.checkOut) cur.totalMinutes += workedMinutes(r.checkIn, r.checkOut);
    map.set(r.date, cur);
  });
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function dailyChart(daily) {
  if (!daily.length) {
    return emptyState('Chưa có dữ liệu', 'Chưa có bản ghi chấm công nào trong khoảng thời gian này.', 'chart');
  }
  const max = Math.max(60, ...daily.map(d => d.totalMinutes));
  return `<div class="chart chart-lg">
    ${daily.map(d => {
      const pct = d.totalMinutes ? Math.max(3, Math.round(d.totalMinutes / max * 100)) : 0;
      const [, m, day] = d.date.split('-');
      return `<div class="bar-col" title="${esc(d.date)} · ${esc(fmtHours(d.totalMinutes))} · ${d.records} bản ghi">
        <span class="bar-value">${d.totalMinutes ? esc(fmtHours(d.totalMinutes)) : ''}</span>
        <div class="bar-track"><div class="bar" style="height:${pct}%${d.totalMinutes ? '' : ';min-height:0;opacity:0'}"></div></div>
        <span class="bar-label">${esc(day)}/${esc(m)}<br>${d.records} lượt</span>
      </div>`;
    }).join('')}
  </div>`;
}

function adminEmployeeTable(employees) {
  if (!employees.length) return emptyState('Chưa có tài khoản', 'Chưa có nhân viên nào trong hệ thống.', 'users');
  return `<div class="table-wrap"><table class="data">
    <thead><tr>
      <th>Nhân viên</th><th>Phòng ban</th><th>Ngày có mặt</th><th>Hoàn thành</th>
      <th>Đi muộn</th><th>Tổng giờ</th><th>Tỷ lệ</th><th>Gần nhất</th><th>Hôm nay</th>
    </tr></thead>
    <tbody>${employees.map(e => {
      const rate = e.days ? Math.round(e.completed / e.days * 100) : 0;
      const t = e.todayStatus || 'NOT_CHECKED_IN';
      const todayBadge = t === 'WORKING' ? '<span class="badge warning">Đang làm</span>'
        : t === 'COMPLETED' ? '<span class="badge success">Đủ giờ</span>'
        : '<span class="badge neutral">Chưa chấm</span>';
      return `<tr>
        <td>${userCell(e)}</td>
        <td><div>${esc(e.department)}</div><div style="margin-top:4px">${roleBadge(e.role)}</div></td>
        <td class="strong">${e.days}</td>
        <td>${e.completed}</td>
        <td>${e.late ? `<span class="badge warning">${e.late}</span>` : '<span class="muted">0</span>'}</td>
        <td class="nowrap strong">${esc(fmtHours(e.totalMinutes))}</td>
        <td><div class="rate"><span style="width:${rate}%"></span></div><small class="muted">${rate}%</small></td>
        <td class="nowrap">${e.lastDate ? esc(fmtDate(e.lastDate)) : '—'}</td>
        <td>${todayBadge}</td>
      </tr>`;
    }).join('')}</tbody>
  </table></div>`;
}

function departmentCards(departments) {
  if (!departments.length) {
    return emptyState('Chưa có dữ liệu phòng ban', 'Chưa có bản ghi chấm công để tổng hợp.', 'building');
  }
  return `<div class="dept-grid">${departments.map(d => `
    <div class="dept-card">
      <div class="dept-head">${icon('building')}<strong>${esc(d.department)}</strong></div>
      <div class="dept-stats">
        <div><span>Nhân sự</span><b>${d.employees}</b></div>
        <div><span>Bản ghi</span><b>${d.records}</b></div>
        <div><span>Đi muộn</span><b>${d.late}</b></div>
        <div><span>Tổng giờ</span><b>${esc(fmtHours(d.totalMinutes))}</b></div>
      </div>
    </div>`).join('')}</div>`;
}

async function renderAdminStats(root) {
  const data = await api('/api/admin/stats' + adminStatsQuery());
  const t = data.totals || {};
  const employees = data.employees || [];
  const departments = data.departments || [];
  const daily = data.daily || [];
  const completionRate = t.records ? Math.round(t.completed / t.records * 100) : 0;
  const period = data.dataFrom
    ? `${fmtDate(data.dataFrom)} → ${fmtDate(data.dataTo)}`
    : 'Chưa có bản ghi';

  root.innerHTML = `
    <section class="card card-pad stats-toolbar">
      <div>
        <div class="card-title-row">${icon('chart')}<span class="card-title">Thống kê chấm công toàn công ty</span></div>
        <div class="card-sub">Nguồn dữ liệu: <b>MySQL</b> · ${esc(data.tables || 'chamcong, users')} · ${esc(period)}</div>
      </div>
      <div class="range-chips">
        ${ADMIN_STATS_RANGES.map(r => `<button type="button" class="chip-btn ${r.key === adminStatsRange ? 'active' : ''}" data-stats-range="${r.key}">${esc(r.label)}</button>`).join('')}
      </div>
    </section>

    <div class="stat-grid" style="margin-top:18px">
      <div class="stat-card blue">
        <div class="stat-top"><span class="stat-ic">${icon('users')}</span><span class="stat-label">Nhân viên</span></div>
        <div class="stat-value">${t.employees ?? 0}</div>
        <div class="stat-foot">${t.accounts ?? 0} tài khoản · ${t.online ?? 0} online</div>
      </div>
      <div class="stat-card teal">
        <div class="stat-top"><span class="stat-ic">${icon('history')}</span><span class="stat-label">Bản ghi chấm công</span></div>
        <div class="stat-value">${t.records ?? 0}</div>
        <div class="stat-foot">${t.days ?? 0} ngày có dữ liệu</div>
      </div>
      <div class="stat-card green">
        <div class="stat-top"><span class="stat-ic">${icon('check-circle')}</span><span class="stat-label">Hoàn thành</span></div>
        <div class="stat-value">${t.completed ?? 0}</div>
        <div class="stat-foot">${completionRate}% có đủ giờ vào/ra</div>
      </div>
      <div class="stat-card orange">
        <div class="stat-top"><span class="stat-ic">${icon('timer')}</span><span class="stat-label">Tổng giờ làm</span></div>
        <div class="stat-value">${esc(fmtHours(t.totalMinutes || 0))}</div>
        <div class="stat-foot">TB ${esc(fmtDuration(t.avgMinutes || 0))}/bản ghi</div>
      </div>
    </div>

    <div class="mini-stats">
      ${miniStat('Đi làm hôm nay', `${t.presentToday ?? 0}/${t.employees ?? 0}`, `${t.attendanceRate ?? 0}% có mặt`)}
      ${miniStat('Đang làm', t.workingToday ?? 0, 'chưa check-out')}
      ${miniStat('Đi muộn hôm nay', t.lateToday ?? 0, `tổng ${t.late ?? 0} lượt trong kỳ`)}
      ${miniStat('Đơn chờ duyệt', t.pendingLeaves ?? 0, 'nghỉ phép')}
    </div>

    <div class="dash-grid" style="margin-top:20px">
      <section class="card card-pad">
        <div class="card-head">
          <div>
            <div class="card-title-row">${icon('chart')}<span class="card-title">Giờ làm theo ngày</span></div>
            <div class="card-sub">Tổng hợp từ bảng chamcong</div>
          </div>
          <span class="badge success">${esc(fmtHours(t.totalMinutes || 0))} tổng</span>
        </div>
        ${dailyChart(daily)}
      </section>
      <section class="card card-pad">
        <div class="card-head">
          <div>
            <div class="card-title-row">${icon('building')}<span class="card-title">Theo phòng ban</span></div>
            <div class="card-sub">${departments.length} phòng ban</div>
          </div>
        </div>
        ${departmentCards(departments)}
      </section>
    </div>

    <section class="card card-pad" style="margin-top:20px">
      <div class="card-head">
        <div>
          <div class="card-title-row">${icon('users')}<span class="card-title">Chi tiết theo nhân viên</span></div>
          <div class="card-sub">Số liệu đọc trực tiếp từ MySQL · ${esc(period)}</div>
        </div>
        <span class="badge info">${employees.length} tài khoản</span>
      </div>
      ${adminEmployeeTable(employees)}
    </section>`;

  $$('[data-stats-range]', root).forEach(btn => btn.addEventListener('click', () => {
    adminStatsRange = btn.dataset.statsRange;
    renderRoute();
  }));
}

/* ============================================================
   STATS
   ============================================================ */
let userStatsRange = 'all';

function userStatsQuery() {
  const range = ADMIN_STATS_RANGES.find(r => r.key === userStatsRange) || ADMIN_STATS_RANGES[0];
  if (!range.days) return '';
  const base = serverNow();
  const from = isoOf(new Date(base.getFullYear(), base.getMonth(), base.getDate() - (range.days - 1)));
  return `&from=${from}&to=${isoToday()}`;
}

function rangeChips(selected, attr) {
  return ADMIN_STATS_RANGES.map(r =>
    `<button type="button" class="chip-btn ${r.key === selected ? 'active' : ''}" ${attr}="${r.key}">${esc(r.label)}</button>`
  ).join('');
}

async function renderStats(root) {
  if (state.user?.role === 'ADMIN') return renderAdminStats(root);

  const today = isoToday();
  const data = await api(`/api/history?page=1&limit=100&user=${encodeURIComponent(state.user.username)}${userStatsQuery()}`);
  const rows = data.data || [];

  const completedRows = rows.filter(r => r.checkOut);
  const presentRows = rows.filter(r => r.checkIn);
  const lateRows = rows.filter(isLate);
  const totalMins = completedRows.reduce((s, r) => s + workedMinutes(r.checkIn, r.checkOut), 0);
  const avgMins = completedRows.length ? totalMins / completedRows.length : 0;
  const rate = rows.length ? Math.round(completedRows.length / rows.length * 100) : 0;

  const bestDay = completedRows
    .map(r => ({ date: r.date, mins: workedMinutes(r.checkIn, r.checkOut) }))
    .sort((a, b) => b.mins - a.mins)[0];

  const dates = rows.map(r => r.date).filter(Boolean).sort();
  const period = dates.length
    ? `${fmtDate(dates[0])} → ${fmtDate(dates[dates.length - 1])}`
    : 'Chưa có bản ghi';

  root.innerHTML = `
    <section class="card card-pad stats-toolbar">
      <div>
        <div class="card-title-row">${icon('chart')}<span class="card-title">Thống kê chấm công của bạn</span></div>
        <div class="card-sub">Nguồn dữ liệu: <b>MySQL</b> · bảng chamcong · ${esc(period)}</div>
      </div>
      <div class="range-chips">${rangeChips(userStatsRange, 'data-user-stats-range')}</div>
    </section>

    <div class="stats-grid" style="margin-top:18px">
      <div class="stat-card blue">
        <div class="stat-top"><span class="stat-ic">${icon('calendar')}</span><span class="stat-label">Ngày có dữ liệu</span></div>
        <div class="stat-value">${rows.length}</div>
        <div class="stat-foot">${esc(period)}</div>
      </div>
      <div class="stat-card green">
        <div class="stat-top"><span class="stat-ic">${icon('check-circle')}</span><span class="stat-label">Ngày hoàn thành</span></div>
        <div class="stat-value">${completedRows.length}</div>
        <div class="stat-foot">${rate}% trên tổng số ngày</div>
      </div>
      <div class="stat-card orange">
        <div class="stat-top"><span class="stat-ic">${icon('alert-triangle')}</span><span class="stat-label">Lần đi muộn</span></div>
        <div class="stat-value">${lateRows.length}</div>
        <div class="stat-foot">Sau 08:00:00</div>
      </div>
      <div class="stat-card teal">
        <div class="stat-top"><span class="stat-ic">${icon('timer')}</span><span class="stat-label">Tổng thời gian</span></div>
        <div class="stat-value">${esc(fmtHours(totalMins))}</div>
        <div class="stat-foot">Trung bình ${esc(fmtDuration(avgMins))}/ngày</div>
      </div>
    </div>

    <div class="dash-grid" style="margin-top:20px">
      <section class="card card-pad">
        <div class="card-head">
          <div>
            <div class="card-title-row">${icon('chart')}<span class="card-title">Giờ làm theo ngày</span></div>
            <div class="card-sub">Tổng hợp từ bảng chamcong</div>
          </div>
          <span class="badge success">${esc(fmtHours(totalMins))} tổng</span>
        </div>
        ${dailyChart(rowsDaily(rows))}
      </section>

      <div class="stack">
        <section class="card donut-card">
          <div class="donut" style="--p:${rate}">
            <div class="donut-value">${rate}%</div>
          </div>
          <div class="donut-meta">
            <strong>Tỷ lệ hoàn thành</strong>
            <p>${completedRows.length} ngày đủ giờ vào/ra trên ${rows.length} ngày có dữ liệu.</p>
          </div>
        </section>

        <section class="card card-pad">
          <div class="card-head">
            <div>
              <div class="card-title-row">${icon('sparkles')}<span class="card-title">Điểm nổi bật</span></div>
              <div class="card-sub">${esc(period)}</div>
            </div>
          </div>
          <div class="metric-list">
            <div class="metric-row"><span>${icon('check-circle')} Ngày có mặt</span><strong>${presentRows.length}</strong></div>
            <div class="metric-row"><span>${icon('clock')} Giờ trung bình</span><strong>${esc(fmtDuration(avgMins))}</strong></div>
            <div class="metric-row"><span>${icon('timer')} Ngày làm dài nhất</span><strong>${bestDay ? `${esc(fmtDate(bestDay.date))} · ${esc(fmtDuration(bestDay.mins))}` : '—'}</strong></div>
            <div class="metric-row"><span>${icon('alert-triangle')} Tỷ lệ đi muộn</span><strong>${presentRows.length ? Math.round(lateRows.length / presentRows.length * 100) : 0}%</strong></div>
          </div>
        </section>
      </div>
    </div>`;

  $$('[data-user-stats-range]', root).forEach(btn => btn.addEventListener('click', () => {
    userStatsRange = btn.dataset.userStatsRange;
    renderRoute();
  }));
}

/* ============================================================
   LEAVES
   ============================================================ */
async function renderLeaves(root, adminMode) {
  const listPath = adminMode ? '/api/admin/leaves' : '/api/leave-list';

  root.innerHTML = `
    ${adminMode ? '' : `
    <section class="card form-card" style="margin-bottom:18px">
      <h3>Gửi đơn xin nghỉ</h3>
      <div class="form-sub">Đơn sẽ ở trạng thái chờ duyệt cho đến khi quản trị viên xử lý.</div>
      <form id="leave-form">
        <div class="form-grid">
          <div class="field"><label>Từ ngày</label><div class="input-wrap"><input type="date" id="leave-from" required /></div></div>
          <div class="field"><label>Đến ngày</label><div class="input-wrap"><input type="date" id="leave-to" required /></div></div>
          <div class="field full"><label>Loại đơn</label><div class="input-wrap">
            <select id="leave-type">
              <option value="NGHI_PHEP">Nghỉ phép</option>
              <option value="DI_MUON">Đi muộn</option>
              <option value="CONG_TAC">Công tác</option>
            </select>
          </div></div>
          <div class="field full"><label>Lý do</label><textarea id="leave-reason" placeholder="Ví dụ: Việc gia đình, khám bệnh…"></textarea></div>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary">${icon('calendar')} Gửi đơn</button>
        </div>
      </form>
    </section>`}

    <section class="card card-pad">
      <div class="card-head">
        <div>
          <div class="card-title-row">${icon('calendar')}<span class="card-title">${adminMode ? 'Đơn nghỉ phép toàn công ty' : 'Đơn nghỉ phép của bạn'}</span></div>
          <div class="card-sub" id="leave-summary">Đang tải…</div>
        </div>
        <span class="badge info" id="leave-count">—</span>
      </div>
      <div id="leave-body">
        <div class="sk-lines"><div class="skeleton sk-line"></div><div class="skeleton sk-line short"></div></div>
      </div>
    </section>`;

  if (!adminMode) {
    $('#leave-from').value = isoToday();
    $('#leave-to').value = isoToday();
    $('#leave-form').addEventListener('submit', async e => {
      e.preventDefault();
      const startDate = $('#leave-from').value;
      const endDate = $('#leave-to').value;
      const leaveType = $('#leave-type').value;
      const reason = $('#leave-reason').value.trim();
      if (!startDate || !endDate) return toast('Thiếu thông tin', 'Chọn ngày bắt đầu và kết thúc.', 'error');
      if (endDate < startDate) return toast('Ngày không hợp lệ', 'Ngày kết thúc phải sau ngày bắt đầu.', 'error');
      try {
        await api('/api/leaves', { method: 'POST', body: { startDate, endDate, leaveType, reason } });
        toast('Đã gửi đơn', 'Đơn xin nghỉ đang chờ duyệt.', 'success');
        $('#leave-reason').value = '';
        await loadLeaves();
      } catch (err) {
        toast('Không gửi được đơn', err.message, 'error');
      }
    });
  }

  async function loadLeaves() {
    const body = $('#leave-body');
    const data = await api(listPath);
    const rows = data.data || [];
    const summary = $('#leave-summary');
    const count = $('#leave-count');
    if (summary) summary.textContent = `${rows.length} đơn`;
    if (count) count.textContent = `${rows.length} đơn`;

    if (!rows.length) {
      body.innerHTML = emptyState('Chưa có đơn nghỉ phép', adminMode ? 'Chưa có nhân viên nào gửi đơn.' : 'Bạn chưa gửi đơn nghỉ phép nào.', 'calendar');
      return;
    }

    body.innerHTML = `
      <div class="table-wrap">
        <table class="data">
          <thead>
            <tr>
              ${adminMode ? '<th>Nhân viên</th>' : ''}
              <th>Loại đơn</th><th>Từ ngày</th><th>Đến ngày</th><th>Lý do</th><th>Trạng thái</th>
              <th class="text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                ${adminMode ? `<td>${userCell(r)}</td>` : ''}
                <td>${leaveTypeBadge(r.leaveType)}</td>
                <td class="strong nowrap">${esc(fmtDate(r.startDate))}</td>
                <td class="nowrap">${esc(fmtDate(r.endDate))}</td>
                <td>${esc(r.reason || '—')}</td>
                <td>${leaveStatusBadge(r.status)}</td>
                <td>
                  <div class="table-actions">
                    ${adminMode && r.status === 'PENDING' ? `
                      <button type="button" class="icon-btn" data-approve="${r.id}" title="Duyệt">${icon('check')}</button>
                      <button type="button" class="icon-btn danger" data-reject="${r.id}" title="Từ chối">${icon('x')}</button>
                    ` : !adminMode && r.status === 'PENDING' ? `
                      <button type="button" class="icon-btn danger" data-cancel="${r.id}" title="Hủy đơn">${icon('trash')}</button>
                    ` : '<span class="muted">—</span>'}
                  </div>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;

    if (adminMode) {
      $$('[data-approve]', body).forEach(btn => {
        btn.addEventListener('click', () => updateLeave(btn.dataset.approve, 'APPROVED'));
      });
      $$('[data-reject]', body).forEach(btn => {
        btn.addEventListener('click', () => updateLeave(btn.dataset.reject, 'REJECTED'));
      });
    } else {
      $$('[data-cancel]', body).forEach(btn => {
        btn.addEventListener('click', async () => {
          const ok = await confirmDialog({
            title: 'Hủy đơn nghỉ phép',
            message: 'Bạn chắc chắn muốn hủy đơn đang chờ duyệt này?',
            confirmText: 'Hủy đơn',
          });
          if (!ok) return;
          try {
            await api(`/api/leaves/${btn.dataset.cancel}`, { method: 'DELETE' });
            toast('Đã hủy đơn', '', 'info');
            await loadLeaves();
          } catch (err) {
            toast('Không hủy được', err.message, 'error');
          }
        });
      });
    }
  }

  async function updateLeave(id, status) {
    const ok = await confirmDialog({
      title: status === 'APPROVED' ? 'Duyệt đơn nghỉ phép' : 'Từ chối đơn nghỉ phép',
      message: status === 'APPROVED' ? 'Xác nhận duyệt đơn này?' : 'Xác nhận từ chối đơn này?',
      confirmText: status === 'APPROVED' ? 'Duyệt' : 'Từ chối',
      tone: status === 'APPROVED' ? 'success' : 'danger',
      iconName: status === 'APPROVED' ? 'check-circle' : 'x',
    });
    if (!ok) return;
    try {
      await api('/api/leave/approve', { method: 'PUT', body: { id: Number(id), status } });
      toast('Đã cập nhật đơn', '', 'success');
      await loadLeaves();
    } catch (err) {
      toast('Không cập nhật được', err.message, 'error');
    }
  }

  await loadLeaves();
}

/* ============================================================
   SHIFTS
   ============================================================ */
async function renderShifts(root) {
  root.innerHTML = `
    <section class="card form-card" style="margin-bottom:18px">
      <h3>Đăng ký ca làm việc</h3>
      <div class="form-sub">Chọn ngày và ca bạn muốn đăng ký. Mỗi ca / ngày chỉ đăng ký một lần.</div>
      <form id="shift-form">
        <div class="form-grid">
          <div class="field"><label>Ngày làm</label><div class="input-wrap"><input type="date" id="shift-date" required /></div></div>
          <div class="field"><label>Ca làm</label><div class="input-wrap">
            <select id="shift-type">
              <option value="SANG">Ca sáng · 08:00 – 12:00</option>
              <option value="CHIEU">Ca chiều · 13:00 – 17:00</option>
              <option value="TOI">Ca tối · 18:00 – 22:00</option>
            </select>
          </div></div>
          <div class="field full"><label>Ghi chú</label><textarea id="shift-note" placeholder="Ghi chú thêm (không bắt buộc)…"></textarea></div>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary">${icon('plus')} Đăng ký ca</button>
        </div>
      </form>
    </section>

    <section class="card card-pad">
      <div class="card-head">
        <div>
          <div class="card-title-row">${icon('briefcase')}<span class="card-title">Ca làm đã đăng ký</span></div>
          <div class="card-sub" id="shift-summary">Đang tải…</div>
        </div>
        <span class="badge info" id="shift-count">—</span>
      </div>
      <div id="shift-body">
        <div class="sk-lines"><div class="skeleton sk-line"></div><div class="skeleton sk-line short"></div></div>
      </div>
    </section>`;

  $('#shift-date').value = isoToday();

  async function loadShifts() {
    const body = $('#shift-body');
    const data = await api('/api/work-shifts/list');
    const rows = (data.data || []).slice().sort((a, b) => (b.shiftDate || '').localeCompare(a.shiftDate || ''));
    $('#shift-summary').textContent = `${rows.length} ca đã đăng ký`;
    $('#shift-count').textContent = `${rows.length} ca`;

    if (!rows.length) {
      body.innerHTML = emptyState('Chưa đăng ký ca nào', 'Chọn ngày và ca làm ở phía trên để bắt đầu.', 'briefcase');
      return;
    }

    body.innerHTML = `
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>Ngày</th><th>Ca làm</th><th>Khung giờ</th><th>Ghi chú</th><th>Nhân viên</th><th class="text-right">Thao tác</th></tr></thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                <td class="strong nowrap">${esc(fmtDate(r.shiftDate))}</td>
                <td><span class="badge ${r.shiftType === 'SANG' ? 'info' : r.shiftType === 'CHIEU' ? 'teal' : 'neutral'}">${esc(shiftLabel(r.shiftType))}</span></td>
                <td class="nowrap">${esc(shiftTime(r.shiftType))}</td>
                <td>${esc(r.note || '—')}</td>
                <td>${r.username === state.user.username ? '<span class="badge success">Bạn</span>' : esc(r.fullName || r.username)}</td>
                <td>
                  <div class="table-actions">
                    ${(r.username === state.user.username || state.user.role === 'ADMIN') ? `
                      <button type="button" class="icon-btn danger" data-del-shift="${r.id}" title="Xóa ca">${icon('trash')}</button>
                    ` : '<span class="muted">—</span>'}
                  </div>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;

    $$('[data-del-shift]', body).forEach(btn => {
      btn.addEventListener('click', async () => {
        const ok = await confirmDialog({
          title: 'Xóa ca làm việc',
          message: 'Bạn muốn xóa đăng ký ca này?',
          confirmText: 'Xóa',
        });
        if (!ok) return;
        try {
          await api(`/api/work-shifts/${btn.dataset.delShift}`, { method: 'DELETE' });
          toast('Đã xóa ca', '', 'info');
          await loadShifts();
        } catch (err) {
          toast('Không xóa được', err.message, 'error');
        }
      });
    });
  }

  $('#shift-form').addEventListener('submit', async e => {
    e.preventDefault();
    const shiftDate = $('#shift-date').value;
    const shiftType = $('#shift-type').value;
    const note = $('#shift-note').value.trim();
    if (!shiftDate) return toast('Thiếu ngày', 'Chọn ngày làm việc.', 'error');
    try {
      await api('/api/work-shifts/register', { method: 'POST', body: { shiftDate, shiftType, note } });
      toast('Đăng ký thành công', `${shiftLabel(shiftType)} · ${fmtDate(shiftDate)}`, 'success');
      $('#shift-note').value = '';
      await loadShifts();
    } catch (err) {
      toast('Không đăng ký được', err.message, 'error');
    }
  });

  await loadShifts();
}

/* ============================================================
   NOTES
   ============================================================ */
async function renderNotes(root, adminMode) {
  const listPath = adminMode ? '/api/notes/all' : '/api/notes/my';

  root.innerHTML = `
    ${adminMode ? '' : `
    <section class="card form-card" style="margin-bottom:18px">
      <h3>Ghi chú hôm nay</h3>
      <div class="form-sub">Lưu nội dung đã làm và kế hoạch tiếp theo. Mỗi ngày một ghi chú.</div>
      <form id="note-form">
        <div class="form-grid">
          <div class="field"><label>Ngày</label><div class="input-wrap"><input type="date" id="note-date" required /></div></div>
          <div class="field full"><label>Nội dung đã làm</label><textarea id="note-content" placeholder="Hôm nay bạn đã xử lý những việc gì?"></textarea></div>
          <div class="field full"><label>Kế hoạch tiếp theo</label><textarea id="note-plan" placeholder="Việc cần làm tiếp theo…"></textarea></div>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary">${icon('check')} Lưu ghi chú</button>
        </div>
      </form>
    </section>`}

    <section class="card card-pad">
      <div class="card-head">
        <div>
          <div class="card-title-row">${icon('note')}<span class="card-title">${adminMode ? 'Ghi chú của nhân viên' : 'Ghi chú của bạn'}</span></div>
          <div class="card-sub" id="note-summary">Đang tải…</div>
        </div>
        <span class="badge info" id="note-count">—</span>
      </div>
      <div id="note-body">
        <div class="sk-lines"><div class="skeleton sk-line"></div><div class="skeleton sk-line short"></div></div>
      </div>
    </section>`;

  if (!adminMode) {
    $('#note-date').value = isoToday();
    try {
      const today = await api('/api/notes/today');
      if (today?.data) {
        $('#note-date').value = today.data.noteDate || isoToday();
        $('#note-content').value = today.data.content || '';
        $('#note-plan').value = today.data.plan || '';
      }
    } catch { /* không có ghi chú hôm nay */ }

    $('#note-form').addEventListener('submit', async e => {
      e.preventDefault();
      const noteDate = $('#note-date').value;
      const content = $('#note-content').value.trim();
      const plan = $('#note-plan').value.trim();
      if (!noteDate || !content) return toast('Thiếu nội dung', 'Chọn ngày và nhập nội dung ghi chú.', 'error');
      try {
        await api('/api/notes/save', { method: 'POST', body: { noteDate, content, plan } });
        toast('Đã lưu ghi chú', fmtDate(noteDate), 'success');
        await loadNotes();
      } catch (err) {
        toast('Không lưu được', err.message, 'error');
      }
    });
  }

  async function loadNotes() {
    const body = $('#note-body');
    const data = await api(listPath);
    const rows = (data.data || []).slice().sort((a, b) => (b.noteDate || '').localeCompare(a.noteDate || ''));
    $('#note-summary').textContent = `${rows.length} ghi chú`;
    $('#note-count').textContent = `${rows.length} ghi chú`;

    if (!rows.length) {
      body.innerHTML = emptyState('Chưa có ghi chú', adminMode ? 'Chưa có nhân viên nào ghi chú.' : 'Lưu ghi chú đầu tiên của bạn ở phía trên.', 'note');
      return;
    }

    body.innerHTML = `
      <div class="item-list">
        ${rows.map(r => `
          <article class="list-item">
            <div class="li-ic">${icon('note')}</div>
            <div class="li-body">
              <div class="li-top">
                <strong>${esc(fmtDate(r.noteDate))}</strong>
                ${adminMode ? `<span class="badge info">${esc(r.fullName || r.username)}</span>` : ''}
                ${r.createdAt ? `<span class="muted" style="font-size:11px">Tạo lúc ${esc(String(r.createdAt).replace('T', ' ').slice(0, 16))}</span>` : ''}
              </div>
              <div class="li-text">${esc(r.content)}</div>
              ${r.plan ? `<div class="li-plan"><strong>Kế hoạch:</strong> ${esc(r.plan)}</div>` : ''}
            </div>
            <div class="li-actions">
              <button type="button" class="icon-btn danger" data-del-note="${r.id}" title="Xóa ghi chú">${icon('trash')}</button>
            </div>
          </article>`).join('')}
      </div>`;

    $$('[data-del-note]', body).forEach(btn => {
      btn.addEventListener('click', async () => {
        const ok = await confirmDialog({
          title: 'Xóa ghi chú',
          message: 'Bạn chắc chắn muốn xóa ghi chú này?',
          confirmText: 'Xóa',
        });
        if (!ok) return;
        try {
          await api(`/api/notes/${btn.dataset.delNote}`, { method: 'DELETE' });
          toast('Đã xóa ghi chú', '', 'info');
          await loadNotes();
        } catch (err) {
          toast('Không xóa được', err.message, 'error');
        }
      });
    });
  }

  await loadNotes();
}

/* ============================================================
   PROFILE
   ============================================================ */
async function renderProfile(root) {
  const user = await api('/api/profile');
  state.user = { ...state.user, ...user };
  sessionStorage.setItem('cc.user', JSON.stringify(state.user));

  root.innerHTML = `
    <div class="profile-grid">
      <section class="card card-pad">
        <div class="profile-head">
          <div class="avatar avatar-lg">${esc(initials(user.fullName || user.username))}</div>
          <div>
            <h3>${esc(user.fullName || user.username)}</h3>
            <p>@${esc(user.username)} · ${user.role === 'ADMIN' ? 'Quản trị viên' : 'Nhân viên'}</p>
          </div>
        </div>
        <div class="kv">
          <div class="kv-row"><span>Tên đăng nhập</span><strong>@${esc(user.username)}</strong></div>
          <div class="kv-row"><span>Họ và tên</span><strong>${esc(user.fullName || '—')}</strong></div>
          <div class="kv-row"><span>Vai trò</span><strong>${roleBadge(user.role)}</strong></div>
          <div class="kv-row"><span>Giao thức</span><strong>HTTP/1.1 · Socket TCP</strong></div>
          <div class="kv-row"><span>Máy chủ</span><strong>${esc(location.host || '192.168.2.77:2020')}</strong></div>
        </div>
      </section>

      <section class="card form-card">
        <h3>Đổi mật khẩu</h3>
        <div class="form-sub">Mật khẩu mới nên có ít nhất 6 ký tự.</div>
        <form id="password-form">
          <div class="field"><label>Mật khẩu hiện tại</label><div class="input-wrap"><input type="password" id="pw-old" autocomplete="current-password" required /></div></div>
          <div class="field"><label>Mật khẩu mới</label><div class="input-wrap"><input type="password" id="pw-new" autocomplete="new-password" required /></div></div>
          <div class="field"><label>Nhập lại mật khẩu mới</label><div class="input-wrap"><input type="password" id="pw-confirm" autocomplete="new-password" required /></div></div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary">${icon('key')} Cập nhật mật khẩu</button>
          </div>
        </form>
      </section>
    </div>`;

  $('#password-form').addEventListener('submit', async e => {
    e.preventDefault();
    const oldPassword = $('#pw-old').value;
    const newPassword = $('#pw-new').value;
    const confirm = $('#pw-confirm').value;

    if (!oldPassword || !newPassword) return toast('Thiếu thông tin', 'Nhập đầy đủ mật khẩu.', 'error');
    if (newPassword.length < 6) return toast('Mật khẩu quá ngắn', 'Cần ít nhất 6 ký tự.', 'error');
    if (newPassword !== confirm) return toast('Không khớp', 'Mật khẩu nhập lại không khớp.', 'error');

    try {
      await api('/api/change-password', { method: 'POST', body: { oldPassword, newPassword } });
      toast('Đã đổi mật khẩu', 'Lần đăng nhập sau dùng mật khẩu mới.', 'success');
      $('#pw-old').value = '';
      $('#pw-new').value = '';
      $('#pw-confirm').value = '';
    } catch (err) {
      toast('Không đổi được mật khẩu', err.message, 'error');
    }
  });
}

/* ============================================================
   ADMIN — USERS
   ============================================================ */
async function renderAdminUsers(root) {
  root.innerHTML = `
    <div class="filter-bar">
      <div class="field grow">
        <label>Tìm kiếm</label>
        <input type="text" id="u-search" placeholder="Tên hoặc username…" />
      </div>
      <button type="button" class="btn btn-primary" id="u-add">${icon('plus')} Thêm nhân viên</button>
    </div>

    <section class="card card-pad">
      <div class="card-head">
        <div>
          <div class="card-title-row">${icon('users')}<span class="card-title">Danh sách nhân viên</span></div>
          <div class="card-sub" id="u-summary">Đang tải…</div>
        </div>
        <span class="badge info" id="u-count">—</span>
      </div>
      <div id="u-body">
        <div class="sk-lines"><div class="skeleton sk-line"></div><div class="skeleton sk-line short"></div></div>
      </div>
    </section>`;

  let users = [];

  const draw = () => {
    const q = ($('#u-search').value || '').trim().toLowerCase();
    const rows = users.filter(u =>
      !q || u.username.toLowerCase().includes(q) || (u.fullName || '').toLowerCase().includes(q));

    $('#u-summary').textContent = `${users.length} tài khoản`;
    $('#u-count').textContent = `${rows.length} hiển thị`;

    const body = $('#u-body');
    if (!rows.length) {
      body.innerHTML = emptyState('Không tìm thấy', 'Thử từ khóa khác hoặc thêm nhân viên mới.', 'users');
      return;
    }

    body.innerHTML = `
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>Nhân viên</th><th>Username</th><th>Phòng ban</th><th>Số điện thoại</th><th>Vai trò</th><th class="text-right">Thao tác</th></tr></thead>
          <tbody>
            ${rows.map(u => `
              <tr>
                <td>${userCell(u)}</td>
                <td class="mono">@${esc(u.username)}</td>
                <td>${esc(u.department || '—')}</td>
                <td class="mono">${esc(u.phone || '—')}</td>
                <td>${roleBadge(u.role)}</td>
                <td>
                  <div class="table-actions">
                    <button type="button" class="icon-btn" data-edit-user="${esc(u.username)}" title="Sửa">${icon('edit')}</button>
                    ${u.username === state.user.username ? '' : `<button type="button" class="icon-btn danger" data-del-user="${esc(u.username)}" title="Xóa">${icon('trash')}</button>`}
                  </div>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;

    $$('[data-edit-user]', body).forEach(btn => {
      btn.addEventListener('click', () => editUser(users.find(u => u.username === btn.dataset.editUser)));
    });
    $$('[data-del-user]', body).forEach(btn => {
      btn.addEventListener('click', () => deleteUser(btn.dataset.delUser));
    });
  };

  const load = async () => {
    const data = await api('/api/admin/users');
    users = data.data || [];
    draw();
  };

  $('#u-search').addEventListener('input', draw);

  $('#u-add').addEventListener('click', async () => {
    const ok = await openModal({
      title: 'Thêm nhân viên',
      subtitle: 'Tạo tài khoản đăng nhập mới.',
      iconName: 'users',
      confirmText: 'Tạo tài khoản',
      wide: true,
      body: `
        <div class="form-grid">
          <div class="field"><label>Username</label><div class="input-wrap"><input id="nu-username" placeholder="vd: nhanvien6" /></div></div>
          <div class="field"><label>Mật khẩu</label><div class="input-wrap"><input id="nu-password" type="password" placeholder="Tối thiểu 6 ký tự" /></div></div>
          <div class="field full"><label>Họ và tên</label><div class="input-wrap"><input id="nu-fullname" placeholder="Nguyễn Văn A" /></div></div>
          <div class="field"><label>Phòng ban</label><div class="input-wrap"><input id="nu-department" placeholder="Phòng Kỹ thuật" /></div></div>
          <div class="field"><label>Số điện thoại</label><div class="input-wrap"><input id="nu-phone" placeholder="0901 234 567" /></div></div>
          <div class="field full"><label>Vai trò</label><div class="input-wrap"><select id="nu-role"><option value="USER">Nhân viên</option><option value="ADMIN">Quản trị viên</option></select></div></div>
        </div>`,
      onConfirm: async modal => {
        const username = $('#nu-username', modal).value.trim();
        const password = $('#nu-password', modal).value;
        const fullName = $('#nu-fullname', modal).value.trim();
        const department = $('#nu-department', modal).value.trim();
        const phone = $('#nu-phone', modal).value.trim();
        const role = $('#nu-role', modal).value;
        if (!username || !password || !fullName) throw new Error('Nhập đầy đủ username, mật khẩu và họ tên.');
        if (password.length < 6) throw new Error('Mật khẩu cần ít nhất 6 ký tự.');
        await api('/api/admin/user/add', { method: 'POST', body: { username, password, fullName, role, department, phone } });
        toast('Đã thêm nhân viên', `${fullName} (@${username})`, 'success');
        await load();
        return true;
      },
    });
    if (!ok) return;
  });

  async function editUser(u) {
    if (!u) return;
    await openModal({
      title: 'Sửa nhân viên',
      subtitle: `@${u.username}`,
      iconName: 'edit',
      confirmText: 'Lưu thay đổi',
      wide: true,
      body: `
        <div class="field"><label>Họ và tên</label><div class="input-wrap"><input id="eu-fullname" value="${esc(u.fullName || '')}" /></div></div>
        <div class="field"><label>Phòng ban</label><div class="input-wrap"><input id="eu-department" value="${esc(u.department || '')}" /></div></div>
        <div class="field"><label>Số điện thoại</label><div class="input-wrap"><input id="eu-phone" value="${esc(u.phone || '')}" /></div></div>
        <div class="field"><label>Vai trò</label><div class="input-wrap">
          <select id="eu-role">
            <option value="USER" ${u.role === 'USER' ? 'selected' : ''}>Nhân viên</option>
            <option value="EMPLOYEE" ${u.role === 'EMPLOYEE' ? 'selected' : ''}>Nhân viên (mới)</option>
            <option value="ADMIN" ${u.role === 'ADMIN' ? 'selected' : ''}>Quản trị viên</option>
          </select>
        </div></div>`,
      onConfirm: async modal => {
        const fullName = $('#eu-fullname', modal).value.trim();
        const department = $('#eu-department', modal).value.trim();
        const phone = $('#eu-phone', modal).value.trim();
        const role = $('#eu-role', modal).value;
        if (!fullName) throw new Error('Họ tên không được để trống.');
        await api(`/api/admin/users/${encodeURIComponent(u.username)}`, { method: 'PATCH', body: { fullName, department, phone, role } });
        toast('Đã cập nhật', `@${u.username}`, 'success');
        await load();
        return true;
      },
    });
  }

  async function deleteUser(username) {
    const ok = await confirmDialog({
      title: 'Xóa nhân viên',
      message: `Bạn chắc chắn muốn xóa tài khoản <strong>@${esc(username)}</strong>? Thao tác này không thể hoàn tác.`,
      confirmText: 'Xóa tài khoản',
    });
    if (!ok) return;
    try {
      await api(`/api/admin/users/${encodeURIComponent(username)}`, { method: 'DELETE' });
      toast('Đã xóa tài khoản', `@${username}`, 'info');
      await load();
    } catch (err) {
      toast('Không xóa được', err.message, 'error');
    }
  }

  await load();
}

/* ============================================================
   INIT
   ============================================================ */
function bindGlobalEvents() {
  // Login
  $('#login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const username = $('#login-username').value.trim();
    const password = $('#login-password').value;
    const errBox = $('#login-error');
    const btn = $('#login-submit');
    errBox.textContent = '';
    errBox.classList.remove('is-success');

    if (!username || !password) {
      errBox.textContent = 'Nhập đầy đủ tài khoản và mật khẩu.';
      return;
    }

    btn.disabled = true;
    btn.innerHTML = `<span>Đang đăng nhập…</span>`;
    try {
      await login(username, password);
      $('#login-password').value = '';
    } catch (err) {
      errBox.textContent = err.message || 'Đăng nhập thất bại.';
    } finally {
      btn.disabled = false;
      btn.innerHTML = `<span>Đăng nhập</span><svg class="icon"><use href="#i-arrow-right"/></svg>`;
    }
  });

  $('#toggle-password').addEventListener('click', () => {
    const input = $('#login-password');
    const isPassword = input.type === 'password';
    input.type = isPassword ? 'text' : 'password';
    $('#toggle-password').innerHTML = icon(isPassword ? 'eye-off' : 'eye');
  });

  // Tab Đăng nhập / Đăng ký
  $$('[data-auth-tab]').forEach(btn => {
    btn.addEventListener('click', () => switchAuthTab(btn.dataset.authTab));
  });

  // Đăng ký tài khoản — POST /api/register (JSON qua HTTP/1.1)
  $('#register-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const username = $('#register-username').value.trim();
    const fullName = $('#register-fullname').value.trim();
    const email = $('#register-email').value.trim();
    const password = $('#register-password').value;
    const confirm = $('#register-confirm').value;
    const errBox = $('#register-error');
    const btn = $('#register-submit');
    errBox.textContent = '';
    errBox.classList.remove('is-success');

    if (!/^[A-Za-z0-9_.-]{3,32}$/.test(username)) {
      errBox.textContent = 'Tên đăng nhập phải 3-32 ký tự: chữ, số, dấu chấm, gạch dưới hoặc gạch ngang.';
      return;
    }
    if (!fullName) {
      errBox.textContent = 'Vui lòng nhập họ và tên.';
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      errBox.textContent = 'Email không đúng định dạng.';
      return;
    }
    if (password.length < 6) {
      errBox.textContent = 'Mật khẩu phải có ít nhất 6 ký tự.';
      return;
    }
    if (password !== confirm) {
      errBox.textContent = 'Mật khẩu xác nhận không khớp.';
      return;
    }

    btn.disabled = true;
    btn.innerHTML = '<span>Đang tạo tài khoản…</span>';
    try {
      const data = await api('/api/register', {
        method: 'POST',
        body: { username, password, fullName, email },
      });
      $('#register-form').reset();
      $('#login-username').value = username;
      $('#login-password').value = '';
      showLogin(data?.message || 'Đăng ký thành công. Vui lòng đăng nhập.', true);
      toast('Đăng ký thành công', `Tài khoản @${username} đã được tạo trong MySQL.`, 'success');
    } catch (err) {
      errBox.textContent = err.message || 'Đăng ký thất bại.';
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<span>Tạo tài khoản</span><svg class="icon"><use href="#i-arrow-right"/></svg>';
    }
  });

  $$('[data-demo-user]').forEach(btn => {
    btn.addEventListener('click', () => {
      $('#login-username').value = btn.dataset.demoUser;
      $('#login-password').value = btn.dataset.demoPass;
      const e = $('#login-error');
      e.textContent = '';
      e.classList.remove('is-success');
      $('#login-submit').focus();
    });
  });

  // Logout
  $('#sidebar-logout')?.addEventListener('click', logout);
  $('#sidebar-logout-2')?.addEventListener('click', logout);

  // Theme
  $('#theme-btn')?.addEventListener('click', () => {
    const current = document.documentElement.dataset.theme;
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });


  // Mobile sidebar
  $('#menu-btn')?.addEventListener('click', openSidebar);
  $('#sidebar-backdrop')?.addEventListener('click', closeSidebar);
  $$('#nav a.nav-item').forEach(a => a.addEventListener('click', closeSidebar));

  // Router
  window.addEventListener('hashchange', renderRoute);
}

function init() {
  let theme = 'light';
  try { theme = localStorage.getItem('cc.theme') || 'light'; } catch {}
  applyTheme(theme);

  const host = location.host || '192.168.2.77:2020';
  const hostEl = $('#login-server-host');
  if (hostEl) hostEl.textContent = host;

  bindGlobalEvents();

  if (state.token) {
    api('/api/profile')
      .then(user => {
        state.user = { ...(state.user || {}), ...user };
        sessionStorage.setItem('cc.user', JSON.stringify(state.user));
        showApp();
      })
      .catch(() => {
        clearSession();
        showLogin();
      });
  } else {
    showLogin();
  }
}

init();
