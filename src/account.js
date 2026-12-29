/* HANK 账号与云同步 v1 (2026-12-29): 复用专升本云函数 auth/sync，主站只同步偏好数据，保留云端其他字段 */
(function () {
  if (window.__HANK_ACCOUNT__) return;
  window.__HANK_ACCOUNT__ = true;
  var AUTH = 'https://cozy-eclair-9f21df.netlify.app/.netlify/functions/auth';
  var API = 'https://cozy-eclair-9f21df.netlify.app/.netlify/functions/sync';
  var TKEY = 'HANK_ACC_TOKEN', AKEY = 'HANK_ACC_NAME', LKEY = 'HANK_ACC_LAST';
  var SYNC_KEYS = ['FUND_FAV', 'FUND_HOLD', 'FUND_THEME', 'FUND_TRACK', 'FUND_FLOW_W', 'FUND_FLOW_ACT', 'FUND_FLOW_FC', 'FUND_BACKTEST_V2'];
  var applying = false, timer = 0, listeners = [];
  function ls(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function emit() { listeners.forEach(function (f) { try { f(); } catch (e) {} }); }
  var acc = { token: ls(TKEY, ''), name: ls(AKEY, ''), last: +(ls(LKEY, '0') || 0), busy: false };
  function logged() { return !!(acc.token && acc.name); }
  function device() { var ua = navigator.userAgent || ''; if (/iPhone|iPad|iPod/i.test(ua)) return 'iPhone'; if (/Android/i.test(ua)) return 'Android'; if (/Macintosh/i.test(ua)) return 'Mac'; if (/Windows/i.test(ua)) return 'Windows'; return '设备'; }
  function headers() { var h = { 'Content-Type': 'application/json' }; if (acc.token) h.Authorization = 'Bearer ' + acc.token; return h; }
  function collect() { var d = {}; SYNC_KEYS.forEach(function (k) { var v = ls(k, null); if (v != null) d[k] = v; }); return d; }
  function applyRemote(data) {
    applying = true;
    try {
      SYNC_KEYS.forEach(function (k) {
        try { if (data[k] != null) localStorage.setItem(k, data[k]); else localStorage.removeItem(k); } catch (e) {}
      });
    } finally { applying = false; }
  }
  function setSession(t, name) {
    acc.token = t || ''; acc.name = name || '';
    try { if (t) localStorage.setItem(TKEY, t); else localStorage.removeItem(TKEY); if (name) localStorage.setItem(AKEY, name); else localStorage.removeItem(AKEY); } catch (e) {}
    emit();
  }
  function req(url, opt) {
    return fetch(url, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, data: j || {} }; });
    });
  }
  function auth(action, name, pw) {
    if (acc.busy) return Promise.reject(new Error('正在处理，请稍候'));
    acc.busy = true; emit();
    return req(AUTH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: action, account: String(name || '').trim().toLowerCase(), password: pw || '' }) })
      .then(function (r) {
        acc.busy = false;
        if (!r.ok) throw new Error((r.data && r.data.error) || ('HTTP ' + r.status));
        setSession(r.data.token, r.data.account);
        return r.data;
      })
      .catch(function (e) { acc.busy = false; emit(); throw e; });
  }
  function logout() {
    var t = acc.token;
    setSession('', '');
    if (t) { try { fetch(AUTH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout', token: t }), keepalive: true }).catch(function () {}); } catch (e) {} }
    emit();
  }
  function remoteState() {
    if (!logged()) return Promise.reject(new Error('请先登录'));
    return req(API, { headers: headers() }).then(function (r) {
      if (r.status === 401) { setSession('', ''); throw new Error('登录已失效，请重新登录'); }
      if (r.status === 404) return { remote: {}, updatedAt: 0, device: '' };
      if (!r.ok) throw new Error((r.data && r.data.error) || ('HTTP ' + r.status));
      return { remote: (r.data && r.data.state) || {}, updatedAt: r.data.updatedAt || 0, device: r.data.device || '' };
    });
  }
  function upload(silent) {
    if (acc.busy) return Promise.resolve({ skipped: true });
    if (!logged()) return Promise.reject(new Error('请先登录'));
    acc.busy = true; emit();
    return remoteState().then(function (res) {
      var merged = Object.assign({}, res.remote || {});
      var now = Date.now();
      merged.hank = { data: collect(), updatedAt: now, device: device(), v: 1 };
      return req(API, { method: 'POST', headers: headers(), body: JSON.stringify({ state: merged, device: device() }) }).then(function (r) {
        acc.busy = false;
        if (r.status === 401) { setSession('', ''); throw new Error('登录已失效，请重新登录'); }
        if (!r.ok) throw new Error((r.data && r.data.error) || ('HTTP ' + r.status));
        acc.last = now; try { localStorage.setItem(LKEY, String(now)); } catch (e) {}
        emit();
        return { ok: true, updatedAt: now, count: Object.keys(merged.hank.data).length };
      });
    }).catch(function (e) { acc.busy = false; emit(); throw e; });
  }
  function download(silent) {
    if (acc.busy) return Promise.resolve({ skipped: true });
    if (!logged()) return Promise.reject(new Error('请先登录'));
    acc.busy = true; emit();
    return remoteState().then(function (res) {
      acc.busy = false;
      var h = res.remote && res.remote.hank;
      if (!h || !h.data) { emit(); return { empty: true }; }
      if (!silent || (h.updatedAt || 0) > acc.last) {
        applyRemote(h.data);
        acc.last = h.updatedAt || Date.now(); try { localStorage.setItem(LKEY, String(acc.last)); } catch (e) {}
      }
      emit();
      return { ok: true, updatedAt: acc.last, empty: false, count: Object.keys(h.data).length };
    }).catch(function (e) { acc.busy = false; emit(); throw e; });
  }
  function syncNow() {
    return download(true).catch(function () {}).then(function () { return upload(false); });
  }
  /* 本地数据变了自动延迟上传（自选/持仓等），下载写回时跳过 */
  var origSet = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) {
    origSet.apply(this, arguments);
    if (!applying && this === localStorage && logged() && SYNC_KEYS.indexOf(k) >= 0) {
      clearTimeout(timer);
      timer = setTimeout(function () { upload(true).catch(function () {}); }, 4000);
    }
  };
  function updateBadge() {
    var el = document.getElementById('proAccBtn'), m = document.getElementById('proMAccBtn');
    var txt = logged() ? ('👤 ' + acc.name) : '👤 账号';
    if (el && el.textContent !== txt) el.textContent = txt;
    if (m) { var mt = logged() ? ('👤 ' + acc.name + '（已登录）') : '👤 账号同步'; if (m.textContent !== mt) m.textContent = mt; }
  }
  document.addEventListener('DOMContentLoaded', updateBadge);
  setInterval(updateBadge, 2000);
  setTimeout(function () { updateBadge(); if (logged()) download(true).catch(function () {}); }, 1500);
  window.HANK_ACCOUNT = {
    logged: logged, name: function () { return acc.name; }, last: function () { return acc.last; }, busy: function () { return acc.busy; },
    login: function (n, p) { return auth('login', n, p); }, register: function (n, p) { return auth('register', n, p); },
    logout: logout, upload: upload, download: download, syncNow: syncNow, collect: collect,
    onChange: function (f) { listeners.push(f); }
  };
})();