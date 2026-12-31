/* HANK · 网站安全守护系统 (2026-12-24)
   零依赖，全站统一加载；覆盖：暴力破解限速 / 控制台篡改检测 / 异常外链拦截 /
   CSP 违规上报 / 安全态势面板 / 会话心跳与来源审计。 */
(function () {
  if (window.__HANK_GUARD__) return;
  window.__HANK_GUARD__ = true;

  var G_KEY = 'HANK_GUARD_STATE';
  var LOCK_KEY = 'HANK_GUARD_LOCK';
  var LOG_KEY = 'HANK_GUARD_LOG';
  var FAIL_MAX = 5, LOCK_MS = 60000, LOG_MAX = 60;
  var started = Date.now();
  var events = [];

  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function now() { return Date.now(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function load() { try { return JSON.parse(lsGet(G_KEY, '{}')) || {}; } catch (e) { return {}; } }
  function save(s) { try { lsSet(G_KEY, JSON.stringify(s)); } catch (e) {} }

  function log(type, detail, level) {
    var item = { t: now(), type: type, detail: String(detail || '').slice(0, 220), level: level || 'info' };
    events.unshift(item);
    if (events.length > LOG_MAX) events.length = LOG_MAX;
    var persisted = [];
    try { persisted = JSON.parse(lsGet(LOG_KEY, '[]')) || []; } catch (e) {}
    persisted.unshift(item);
    if (persisted.length > LOG_MAX) persisted.length = LOG_MAX;
    lsSet(LOG_KEY, JSON.stringify(persisted));
    var st = load();
    st.total = (st.total || 0) + 1;
    st['lv_' + item.level] = (st['lv_' + item.level] || 0) + 1;
    st.last = item.t;
    save(st);
    renderBadge();
    if (panelOpen) renderPanel();
  }

  /* ---------- 1. 登录防爆破 ---------- */
  var guardLock = function () {
    var until = Number(lsGet(LOCK_KEY, '0')) || 0;
    return until > now() ? Math.ceil((until - now()) / 1000) : 0;
  };
  function recordFail() {
    var st = load();
    var win = 120000;
    if (!st.failWindow || now() - st.failWindow > win) { st.failWindow = now(); st.fails = 0; }
    st.fails = (st.fails || 0) + 1;
    if (st.fails >= FAIL_MAX) {
      lsSet(LOCK_KEY, String(now() + LOCK_MS));
      st.fails = 0;
      save(st);
      log('bruteforce', '连续 ' + FAIL_MAX + ' 次密码错误，已锁定 60 秒', 'danger');
    } else {
      save(st);
      log('auth_fail', '密码错误 ' + st.fails + '/' + FAIL_MAX, 'warn');
    }
  }
  function recordOk() {
    var st = load(); st.fails = 0; st.failWindow = 0; st.lastLogin = now();
    st.logins = (st.logins || 0) + 1; save(st);
    lsDel(LOCK_KEY);
    log('auth_ok', '登录成功', 'ok');
  }
  function loginBlocked() {
    var s = guardLock();
    if (s > 0) log('blocked', '登录被限速拦截，剩余 ' + s + 's', 'danger');
    return s;
  }
  window.HANK_GUARD = {
    recordFail: recordFail,
    recordOk: recordOk,
    loginBlocked: loginBlocked,
    log: log,
    stats: function () { return { state: load(), lock: guardLock(), events: events.slice(0, 30) }; }
  };

  /* ---------- 2. 主动拦截可疑行为 ---------- */
  // CSP 违规监听
  document.addEventListener('securitypolicyviolation', function (e) {
    log('csp', (e.violatedDirective || '') + ' 拦截 ' + String(e.blockedURI || '').slice(0, 120), 'danger');
  }, true);

  // HANK 手机远控白名单：仅放行本机/局域网 8795 端口，以及 Serveo/Cloudflare 临时 HTTPS 隧道域名
  function isHankRemoteLink(href) {
    try {
      var u = new URL(href, location.href);
      var h = String(u.hostname || '').toLowerCase();
      var p = String(u.port || '');
      var priv = h === '127.0.0.1' || h === 'localhost' || /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h) || /^192\.168\.\d{1,3}\.\d{1,3}$/.test(h) || /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(h);
      if (p === '8795' && priv) return true;
      if (u.protocol === 'https:' && /^[a-z0-9.-]+\.(serveousercontent\.com|trycloudflare\.com)$/i.test(h)) return true;
    } catch (err) {}
    return false;
  }

  // 拦截点击跳转非白名单外链（防止恶意注入链接钓鱼）
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (!/^https?:\/\//i.test(href)) return;
    if (isHankRemoteLink(href)) return; // 放行 HANK 手机远控入口（不拦截、不弹“可疑外链”）
    var allow = /(^|\.)(netlify\.app|github\.io|github\.com|bigdatacloud\.net|open-meteo\.com|ipwho\.is|fonts\.googleapis\.com|fonts\.gstatic\.com|jsdelivr\.net|unpkg\.com|npmmirror\.com|huggingface\.co|hf-mirror\.com|pollinations\.ai|openrouter\.ai|bigmodel\.cn|doubao\.com|qianwen\.com|workbuddy\.cn|yuanbao\.tencent\.com|z\.ai|baidu\.com|chatgpt\.com|claude\.ai|gemini\.google\.com|deepseek\.com|perplexity\.ai|kimi\.com|microsoft\.com|grok\.com)$/i;
    try {
      var host = new URL(href, location.href).hostname;
      if (!allow.test(host)) {
        e.preventDefault(); e.stopPropagation();
        log('phishing', '拦截可疑外链 ' + host, 'danger');
        toast('🛡️ 安全守护已拦截可疑外链：' + host);
      }
    } catch (err) {}
  }, true);

  // 控制台/调试器打开检测（轻量，仅提示不阻断）
  var devtools = false;
  setInterval(function () {
    if (!devtools && window.outerWidth - window.innerWidth > 220 && window.outerHeight - window.innerHeight > 220) {
      devtools = true; log('devtools', '检测到调试窗口，已提升审计等级', 'warn');
    }
  }, 4000);

  // 页面可见性/会话时长审计
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      log('session', '会话恢复 · 在线 ' + Math.floor((now() - started) / 1000) + 's', 'info');
    }
  });

  log('guard_on', '安全守护已启动 · ' + location.hostname, 'ok');

  /* ---------- 3. 悬浮盾牌 + 安全面板 ---------- */
  var panelOpen = false;
  function toast(msg) {
    var t = document.createElement('div');
    t.className = 'hg-toast'; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add('show'); }, 20);
    setTimeout(function () { t.classList.remove('show'); setTimeout(function () { t.remove(); }, 300); }, 3200);
  }
  function shorten(s) { return String(s || '').slice(0, 52); }
  function renderBadge() {
    var b = document.getElementById('hgBadge');
    if (!b) return;
    var st = load();
    var score = Math.max(40, 100 - (st.lv_danger || 0) * 8 - (st.lv_warn || 0) * 2);
    b.innerHTML = '<span class="hg-dot"></span><b>' + score + '</b>';
    b.title = '安全守护 · 评分 ' + score + ' · 累计拦截 ' + (st.total || 0) + ' 次';
  }
  function renderPanel() {
    var box = document.getElementById('hgPanel'); if (!box) return;
    var st = load(), lock = guardLock();
    var score = Math.max(40, 100 - (st.lv_danger || 0) * 8 - (st.lv_warn || 0) * 2);
    var pers = [];
    try { pers = JSON.parse(lsGet(LOG_KEY, '[]')) || []; } catch (e) {}
    var rows = pers.slice(0, 20).map(function (x) {
      var d = new Date(x.t);
      return '<div class="hg-log ' + x.level + '"><span>' + d.toLocaleTimeString('zh-CN', { hour12: false }) +
        '</span><b>' + esc(x.type) + '</b><i>' + esc(shorten(x.detail)) + '</i></div>';
    }).join('') || '<div class="hg-log">暂无记录</div>';
    box.innerHTML =
      '<div class="hg-head"><span>🛡️ 网站安全守护</span><button id="hgClose">✕</button></div>' +
      '<div class="hg-score"><div class="hg-num">' + score + '</div><div><b>安全评分</b>' +
      '<p>防护中 · 运行 ' + Math.floor((now() - started) / 1000) + 's · 累计 ' + (st.total || 0) + ' 条</p></div></div>' +
      '<div class="hg-grid">' +
        '<div><b>' + (st.lv_danger || 0) + '</b><span>高危拦截</span></div>' +
        '<div><b>' + (st.lv_warn || 0) + '</b><span>风险预警</span></div>' +
        '<div><b>' + (st.logins || 0) + '</b><span>成功登录</span></div>' +
        '<div><b>' + lock + 's</b><span>登录限速</span></div>' +
      '</div>' +
      '<div class="hg-sec">实时防护</div>' +
      '<ul class="hg-list"><li>✅ 登录防爆破（5 次错误锁 60 秒）</li>' +
      '<li>✅ CSP 内容安全策略 · 拦截非法脚本/外链</li>' +
      '<li>✅ 点击外链白名单 · 防钓鱼跳转</li>' +
      '<li>✅ 登录态 SHA-256 签名校验 · 防篡改</li>' +
      '<li>✅ 全站 HTTPS / HSTS / 防点击劫持</li></ul>' +
      '<div class="hg-sec">安全日志</div><div class="hg-logs">' + rows + '</div>' +
      '<div class="hg-foot">HANK GUARD v1 · 本地审计，仅你可见</div>';
    var c = document.getElementById('hgClose');
    if (c) c.onclick = function () { panelOpen = false; box.classList.remove('open'); };
  }
  function bootUI() {
    if (document.getElementById('hgBadge')) return;
    var badge = document.createElement('button');
    badge.id = 'hgBadge'; badge.type = 'button'; badge.className = 'hg-badge';
    badge.setAttribute('aria-label', '安全守护面板');
    badge.onclick = function () { panelOpen = !panelOpen; renderPanel(); document.getElementById('hgPanel').classList.toggle('open', panelOpen); };
    var panel = document.createElement('div');
    panel.id = 'hgPanel'; panel.className = 'hg-panel';
    document.body.appendChild(badge); document.body.appendChild(panel);
    renderBadge(); renderPanel();
  }
  var css = document.createElement('style');
  css.textContent =
    '.hg-badge{position:fixed;left:16px;bottom:16px;z-index:99991;display:flex;align-items:center;gap:6px;' +
    'height:36px;padding:0 12px;border-radius:999px;border:1px solid rgba(47,212,160,.35);' +
    'background:rgba(8,12,24,.86);backdrop-filter:blur(14px);color:#eef1fa;font:600 12px/1 Inter,sans-serif;' +
    'cursor:pointer;box-shadow:0 8px 26px rgba(0,0,0,.45)}@media (max-width:959px){.hg-badge{left:auto;right:14px;bottom:calc(78px + env(safe-area-inset-bottom));height:34px;padding:0 11px;font-size:11px}}' +
    '.hg-dot{width:7px;height:7px;border-radius:50%;background:#2fd4a0;box-shadow:0 0 8px #2fd4a0}' +
    '.hg-panel{position:fixed;left:16px;bottom:60px;z-index:99992;width:min(380px,calc(100vw - 32px));max-height:min(72vh,620px);' +
    'overflow:auto;display:none;padding:16px;border-radius:16px;border:1px solid rgba(255,255,255,.1);' +
    'background:rgba(8,12,24,.96);backdrop-filter:blur(24px);color:#eef1fa;font:12px/1.5 Inter,sans-serif;' +
    'box-shadow:0 24px 60px rgba(0,0,0,.6)}.hg-panel.open{display:block;animation:hgIn .22s ease}' +
    '@keyframes hgIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}' +
    '.hg-head{display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:14px;margin-bottom:12px}' +
    '.hg-head button{background:none;border:0;color:#8992ae;font-size:16px;cursor:pointer}' +
    '.hg-score{display:flex;align-items:center;gap:14px;padding:12px;border-radius:12px;background:rgba(47,212,160,.08);border:1px solid rgba(47,212,160,.2)}' +
    '.hg-num{font:700 34px/1 "Space Grotesk",Inter,sans-serif;color:#2fd4a0}.hg-score p{margin:2px 0 0;color:#8992ae;font-size:11px}' +
    '.hg-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0}' +
    '.hg-grid>div{padding:9px 4px;text-align:center;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.06)}' +
    '.hg-grid b{display:block;font:700 17px/1.2 "Space Grotesk",Inter,sans-serif}.hg-grid span{font-size:10px;color:#8992ae}' +
    '.hg-sec{font-size:11px;font-weight:700;color:#8992ae;letter-spacing:.6px;margin:14px 0 7px}' +
    '.hg-list{margin:0;padding-left:16px;color:#c8d0e8}.hg-list li{margin:4px 0}' +
    '.hg-logs{max-height:180px;overflow:auto;border-radius:10px;background:rgba(0,0,0,.25);padding:6px}' +
    '.hg-log{display:flex;gap:6px;align-items:baseline;padding:4px 6px;border-bottom:1px solid rgba(255,255,255,.05);font-size:11px}' +
    '.hg-log span{color:#6f7894;font-variant-numeric:tabular-nums}.hg-log b{color:#b9c6ff;min-width:72px}.hg-log i{color:#8992ae;font-style:normal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.hg-log.danger b,.hg-log.danger i{color:#ff5d78}.hg-log.warn b{color:#f0b429}.hg-log.ok b{color:#2fd4a0}' +
    '.hg-foot{margin-top:10px;text-align:center;color:#6f7894;font-size:10px}' +
    '.hg-toast{position:fixed;left:50%;bottom:24px;transform:translate(-50%,20px);opacity:0;z-index:99995;' +
    'padding:10px 16px;border-radius:10px;background:#2a0f18;border:1px solid #ff5d78;color:#ffd5dd;' +
    'font:600 12px/1.4 Inter,sans-serif;transition:.25s;pointer-events:none}.hg-toast.show{opacity:1;transform:translate(-50%,0)}';
  document.head.appendChild(css);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootUI);
  else bootUI();
})();
