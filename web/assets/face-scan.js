/* Trang quét FaceID dùng cho Desktop Client (browser bridge). */
(function () {
  'use strict';

  const params = new URLSearchParams(location.search);
  const sessionId = params.get('session') || '';
  const $ = sel => document.querySelector(sel);

  const statusEl = $('#face-status');
  const barEl = $('#face-progress-bar');
  const retryBtn = $('#face-retry');
  const loadingEl = $('#face-loading');
  const actionEl = $('#scan-action');
  const metaEl = $('#scan-meta');
  const netSummary = $('#net-summary');
  const netStorage = $('#net-storage');
  const netSteps = $('#net-steps');
  const netTrace = $('#net-trace');

  let scanner = null;
  let action = 'CHECKIN';
  let starting = false;
  let finished = false;
  const httpLog = [];

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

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

  function recordExchange(method, path, res, responseText, started, requestText, error) {
    const headers = {};
    try { res?.headers?.forEach((v, k) => { headers[k] = v; }); } catch (e) {}
    httpLog.push({
      method,
      path,
      status: res?.status || 0,
      statusText: res?.statusText || (error ? 'TCP connection failed' : ''),
      duration: Math.round(nowMs() - started),
      requestBytes: textBytes(requestText),
      responseBytes: textBytes(responseText),
      headers,
      trace: decodeBase64Utf8(res?.headers?.get('x-request-trace') || ''),
      error: error || '',
    });
    if (httpLog.length > 40) httpLog.splice(0, httpLog.length - 40);
    renderNetEvidence();
  }

  function renderNetEvidence() {
    const last = httpLog[httpLog.length - 1];
    if (netSummary) {
      netSummary.textContent = last
        ? `HTTP/1.1 · ${last.headers.connection || 'keep-alive'} · ${last.duration} ms`
        : 'HTTP/1.1 over TCP · chưa có request';
    }
    if (netSteps) {
      netSteps.innerHTML = httpLog.length ? httpLog.map(e => {
        const code = e.status ? `${e.status} ${e.statusText || ''}`.trim() : 'TCP lỗi';
        const cls = e.status >= 200 && e.status < 400 ? 'ok' : 'err';
        return `<div class="net-step ${cls}">
          <span class="net-method">${esc(e.method)}</span>
          <span class="net-path">${esc(e.path)}</span>
          <span class="net-code">${esc(code)}</span>
          <span class="net-timing">${e.duration} ms · ${e.responseBytes} B</span>
        </div>`;
      }).join('') : '<div class="net-empty">Chưa có request FaceID.</div>';
    }
    if (netTrace) {
      const traced = [...httpLog].reverse().find(e => e.trace);
      netTrace.textContent = traced ? traced.trace : 'Chưa có X-Request-Trace.';
    }
  }

  function setStorage(text) {
    if (netStorage && text) netStorage.textContent = text;
  }

  const setStatus = (text, tone = '') => {
    statusEl.textContent = text;
    statusEl.dataset.tone = tone;
  };
  const setProgress = p => {
    barEl.style.width = Math.max(0, Math.min(100, p)) + '%';
    const detect = $('[data-step="detect"]');
    const blink = $('[data-step="blink"]');
    const match = $('[data-step="match"]');
    if (!detect || !blink || !match) return;
    detect.classList.toggle('active', p >= 18 && p < 62);
    detect.classList.toggle('done', p >= 62);
    blink.classList.toggle('active', p >= 38 && p < 82);
    blink.classList.toggle('done', p >= 82);
    match.classList.toggle('active', p >= 82 && p < 100);
    match.classList.toggle('done', p >= 100);
  };
  const showError = message => {
    setStatus(message || 'FaceID thất bại', 'error');
    setProgress(0);
    if (loadingEl) loadingEl.hidden = true;
    if (retryBtn) retryBtn.hidden = false;
    try { scanner?.stop(); } catch (e) {}
    scanner = null;
    starting = false;
  };

  async function loadContext() {
    if (!sessionId) {
      showError('Thiếu session FaceID. Hãy mở lại từ Desktop Client.');
      return false;
    }
    metaEl.textContent = 'Session: ' + sessionId.slice(0, 8) + '…';
    const started = nowMs();
    try {
      let res, text;
      try {
        res = await fetch('/api/face/desktop/context?session=' + encodeURIComponent(sessionId), {
          cache: 'no-store'
        });
        text = await res.text();
      } catch (err) {
        recordExchange('GET', '/api/face/desktop/context', null, '', started, '', err.message || String(err));
        throw err;
      }
      recordExchange('GET', '/api/face/desktop/context', res, text, started, '');
      let data = {};
      try { data = text ? JSON.parse(text) : {}; } catch (e) { data = {}; }
      if (!res.ok) throw new Error(data.error || 'Phiên FaceID không hợp lệ');
      action = data.action || 'CHECKIN';
      actionEl.textContent = action === 'CHECKOUT' ? 'CHECK-OUT' : 'CHECK-IN';
      if (data.storage) {
        setStorage(`Lưu trữ: ${data.storage} · ${data.persistence || 'face_sessions, face_challenges, face_tokens, face_verification_logs'}`);
      }
      return true;
    } catch (err) {
      showError(err.message || 'Không đọc được phiên FaceID');
      return false;
    }
  }

  async function verify(payload) {
    setProgress(91);
    setStatus('Đang gửi descriptor lên server để so khớp…');
    const requestText = JSON.stringify({
      session: sessionId,
      descriptor: payload.descriptor,
      livenessScore: payload.livenessScore,
      detectionScore: payload.detectionScore,
      image: payload.image
    });
    const started = nowMs();
    let res, text;
    try {
      res = await fetch('/api/face/desktop/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: requestText
      });
      text = await res.text();
    } catch (err) {
      recordExchange('POST', '/api/face/desktop/verify', null, '', started, requestText, err.message || String(err));
      throw err;
    }
    recordExchange('POST', '/api/face/desktop/verify', res, text, started, requestText);

    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch (e) { data = {}; }
    if (!res.ok) throw new Error(data.error || data.message || 'Xác thực khuôn mặt thất bại');

    finished = true;
    try { scanner?.stop(); } catch (e) {}
    setProgress(100);
    setStatus(
      data.enrolled
        ? 'Đã đăng ký khuôn mặt lần đầu. Desktop Client sẽ tự chấm công.'
        : `FaceID hợp lệ · độ khớp ${Math.round((data.score || 0) * 100)}% · đang gửi về Desktop.`,
      'success'
    );
    if (data.storage) {
      setStorage(`Lưu trữ: ${data.storage} · ${data.persistence || 'face_challenges, face_tokens, face_sessions, face_verification_logs'}`);
    }
    if (retryBtn) retryBtn.hidden = true;
    try { scanner?.stop(); } catch (e) {}
    setTimeout(() => {
      try { window.close(); } catch (e) {}
    }, 3200);
  }

  async function startScan() {
    if (starting || finished) return;
    starting = true;
    if (retryBtn) retryBtn.hidden = true;
    setProgress(6);
    setStatus('Đang mở camera và tải model FaceID…');

    try {
      if (!window.FaceEngine) throw new Error('Không tải được face-engine.js');
      scanner = new FaceEngine.FaceScanner({
        video: $('#face-video'),
        overlay: $('#face-overlay'),
        onStatus: text => setStatus(text),
        onProgress: p => setProgress(p),
        onError: err => showError(err.message || String(err)),
        onReady: payload => verify(payload).catch(err => showError(err.message || String(err)))
      });
      await scanner.start();
      if (loadingEl) loadingEl.hidden = true;
      setStatus('Camera sẵn sàng — nhìn thẳng và chớp mắt một lần.');
    } catch (err) {
      showError(err.message || 'Không mở được camera');
    } finally {
      starting = false;
    }
  }

  retryBtn?.addEventListener('click', () => {
    finished = false;
    startScan();
  });
  $('#close-page')?.addEventListener('click', () => {
    try { scanner?.stop(); } catch (e) {}
    window.close();
    setTimeout(() => {
      setStatus('Bạn có thể đóng tab này và quay lại Desktop Client.', '');
    }, 300);
  });

  (async () => {
    const ok = await loadContext();
    if (ok) {
      // getUserMedia cần user gesture ở một số cấu hình; nút Quét lại cũng là fallback.
      setTimeout(startScan, 120);
    }
  })();
})();
