/* HANK 账号与云同步 v3 (2026-12-30): 恢复云账号登录门禁 + 偏好数据云同步，兼容新版基金/虚拟币本地授权签名 */
(function () {
  if (window.__HANK_ACCOUNT__) return;
  window.__HANK_ACCOUNT__ = true;
  var AUTH = 'https://cozy-eclair-9f21df.netlify.app/.netlify/functions/auth';
  var API = 'https://cozy-eclair-9f21df.netlify.app/.netlify/functions/sync';
  var TKEY = 'HANK_ACC_TOKEN', AKEY = 'HANK_ACC_NAME', LKEY = 'HANK_ACC_LAST';
  var SYNC_KEYS = ['FUND_FAV', 'FUND_HOLD', 'FUND_THEME', 'FUND_TRACK', 'FUND_FLOW_W', 'FUND_FLOW_ACT', 'FUND_FLOW_FC', 'FUND_BACKTEST_V2'];
  var IS_ACCOUNT_PAGE = /account\.html$/i.test(location.pathname) || /account\.html$/i.test(location.href.split('?')[0]);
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
    emit(); updateBadge();
  }
  function req(url, opt) {
    return fetch(url, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, data: j || {} }; });
    });
  }
  function fetchStats() {
    return req(AUTH + '?action=stats', { method: 'GET' }).then(function (r) {
      if (!r.ok || !r.data || typeof r.data.users !== 'number') throw new Error('统计暂不可用');
      return r.data.users;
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
    try { localStorage.removeItem('zjzsb_token'); localStorage.removeItem('zjzsb_account'); localStorage.removeItem('FUND_PRO_AUTH'); localStorage.removeItem('FUND_PRO_AUTH_SIG'); localStorage.removeItem('CRYPTO_UNLOCK_V1'); localStorage.removeItem('CRYPTO_UNLOCK_V2'); } catch (e) {}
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

  /* ===== 全站强制登录门禁 ===== */
  function injectGateStyle() {
    if (document.getElementById('hankGateStyle')) return;
    var st = document.createElement('style');
    st.id = 'hankGateStyle';
    st.textContent = [
      'html.hank-locked body{display:none!important}',
      '#hankGate{position:fixed;inset:0;z-index:2147483600;background:radial-gradient(900px 520px at 15% 0%,rgba(76,125,255,.22),transparent 60%),radial-gradient(800px 520px at 90% 100%,rgba(255,94,126,.14),transparent 60%),#05070f;color:#eef5ff;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;overflow:auto;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}',
      '#hankGate .hg-card{width:100%;max-width:420px;background:rgba(16,24,44,.92);border:1px solid rgba(255,255,255,.12);border-radius:20px;padding:26px 22px;box-shadow:0 24px 80px rgba(0,0,0,.55);box-sizing:border-box}',
      '#hankGate .hg-brand{display:flex;align-items:center;gap:10px;margin-bottom:14px}',
      '#hankGate .hg-logo{width:38px;height:38px;border-radius:10px;background:linear-gradient(135deg,#4c7dff,#7a5cff);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:17px;color:#fff}',
      '#hankGate .hg-brand b{font-size:16px;letter-spacing:.5px;display:block}',
      '#hankGate .hg-brand span{font-size:11px;color:#8fa3c4;letter-spacing:2px}',
      '#hankGate h2{margin:0 0 6px;font-size:20px;color:#f3f8ff}',
      '#hankGate .hg-sub{margin:0 0 16px;color:#9fb2d2;font-size:12.5px;line-height:1.7}',
      '#hankGate .hg-stat{margin:0 0 14px;padding:9px 12px;border-radius:11px;border:1px solid rgba(94,224,184,.22);background:rgba(94,224,184,.07);color:#bfe9da;font-size:12.5px;text-align:center}',
      '#hankGate .hg-stat b{color:#5ee0b8;font-size:15px;margin:0 3px}',
      '#hankGate .hg-tabs{display:flex;gap:8px;margin-bottom:14px}',
      '#hankGate .hg-tab{flex:1;padding:9px 8px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#bfd0ea;cursor:pointer;font-size:13px}',
      '#hankGate .hg-tab.on{background:linear-gradient(135deg,#4c7dff,#7a5cff);color:#fff;border-color:transparent;font-weight:700}',
      '#hankGate label{display:block;color:#9fb2d2;font-size:12px;margin:0 0 6px}',
      '#hankGate input{width:100%;box-sizing:border-box;background:rgba(5,10,22,.75);border:1px solid rgba(255,255,255,.16);color:#eef5ff;border-radius:11px;padding:12px;font-size:15px;outline:none;margin-bottom:12px}',
      '#hankGate input:focus{border-color:#6a91ff;box-shadow:0 0 0 3px rgba(76,125,255,.18)}',
      '#hankGate .hg-btn{width:100%;padding:12px;border-radius:11px;border:none;background:linear-gradient(135deg,#4c7dff,#7a5cff);color:#fff;font-size:15px;font-weight:800;cursor:pointer;margin-top:2px}',
      '#hankGate .hg-btn:disabled{opacity:.55;cursor:default}',
      '#hankGate .hg-msg{min-height:20px;font-size:12.5px;margin-top:10px;color:#9fb2d2}',
      '#hankGate .hg-msg.ok{color:#5ee0b8}#hankGate .hg-msg.err{color:#ff8299}#hankGate .hg-msg.warn{color:#ffcc73}',
      '#hankGate .hg-foot{margin-top:12px;color:#7f93b3;font-size:11.5px;line-height:1.7;text-align:center}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);
  }
  function showGate() {
    if (logged() || IS_ACCOUNT_PAGE || document.getElementById('hankGate')) return;
    injectGateStyle();
    document.documentElement.classList.add('hank-locked');
    var g = document.createElement('div');
    g.id = 'hankGate';
    g.innerHTML =
      '<div class="hg-card">' +
        '<div class="hg-brand"><div class="hg-logo">H</div><div><b>HANK</b><span>PRO WORKSPACE</span></div></div>' +
        '<h2>登录后访问</h2>' +
        '<p class="hg-sub">HANK 已开启强制登录：请先登录账号；没有账号请先注册。登录后自选、持仓等数据会自动云同步，换设备登录同一账号即可恢复。</p>' +
        '<div class="hg-stat">👥 网站已注册账号：<b id="hgStatNum">--</b> 人</div>' +
        '<div class="hg-tabs"><button type="button" class="hg-tab on" data-m="login">登录</button><button type="button" class="hg-tab" data-m="register">注册新账号</button></div>' +
        '<label>账号（字母 / 数字 / 邮箱均可）</label><input id="hgName" type="text" autocomplete="username" placeholder="输入账号">' +
        '<label>密码（至少 6 位）</label><input id="hgPass" type="password" autocomplete="current-password" placeholder="输入密码">' +
        '<button type="button" class="hg-btn" id="hgSubmit">登录并进入</button>' +
        '<div class="hg-msg" id="hgMsg"></div>' +
        '<div class="hg-foot">账号服务与「一键专升本」共用；主站数据单独存放，不会覆盖学习进度。</div>' +
      '</div>';
    document.documentElement.appendChild(g);
    fetchStats().then(function (n) { var el = g.querySelector('#hgStatNum'); if (el) el.textContent = n; }).catch(function () { var el = g.querySelector('#hgStatNum'); if (el) el.textContent = '--'; });
    var mode = 'login';
    var nEl = g.querySelector('#hgName'), pEl = g.querySelector('#hgPass'), bEl = g.querySelector('#hgSubmit'), mEl = g.querySelector('#hgMsg');
    function setMsg(t, c) { mEl.className = 'hg-msg' + (c ? ' ' + c : ''); mEl.textContent = t || ''; }
    g.querySelectorAll('.hg-tab').forEach(function (b) {
      b.addEventListener('click', function () {
        mode = b.getAttribute('data-m');
        g.querySelectorAll('.hg-tab').forEach(function (x) { x.classList.toggle('on', x === b); });
        bEl.textContent = mode === 'login' ? '登录并进入' : '注册并进入';
        setMsg('');
      });
    });
    function unlock() {
      var el = document.getElementById('hankGate'); if (el) el.remove();
      document.documentElement.classList.remove('hank-locked');
    }
    function submit() {
      var n = (nEl.value || '').trim().toLowerCase(), p = pEl.value || '';
      if (!n) { setMsg('请先填写账号', 'warn'); nEl.focus(); return; }
      if (!p) { setMsg('请先填写密码', 'warn'); pEl.focus(); return; }
      if (mode === 'register' && p.length < 6) { setMsg('密码至少 6 位', 'warn'); pEl.focus(); return; }
      bEl.disabled = true; setMsg(mode === 'login' ? '正在登录…' : '正在注册…');
      var call = mode === 'login' ? window.HANK_ACCOUNT.login(n, p) : window.HANK_ACCOUNT.register(n, p);
      call.then(function () {
        setMsg(mode === 'login' ? '登录成功，正在同步…' : '注册成功，正在同步…', 'ok');
        return download(false).then(function (r) {
          if (r && r.empty) return upload(true);
        }).catch(function () {}).then(function () {
          setMsg('同步完成，正在进入…', 'ok');
          setTimeout(function () { unlock(); location.reload(); }, 250);
        });
      }).catch(function (e) {
        bEl.disabled = false;
        setMsg((mode === 'login' ? '登录失败：' : '注册失败：') + (e && e.message ? e.message : e), 'err');
      });
    }
    bEl.addEventListener('click', submit);
    pEl.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    nEl.addEventListener('keydown', function (e) { if (e.key === 'Enter') pEl.focus(); });
    setTimeout(function () { try { nEl.focus(); } catch (e) {} }, 60);
  }
  /* 头部同步执行：未登录立刻隐藏页面并直接弹出门禁，不等 DOMContentLoaded，避免白屏/内容闪现 */
  if (!IS_ACCOUNT_PAGE && !logged()) {
    injectGateStyle();
    document.documentElement.classList.add('hank-locked');
    showGate();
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
  function doHankLogout() {
    if (!window.confirm('确定退出登录？')) return;
    logout();
    try { location.href = 'account.html'; } catch (e) { location.reload(); }
  }
  function injectLogoutBtn() {
    if (IS_ACCOUNT_PAGE || !logged()) return;
    var cta = document.querySelector('.pro-cta');
    if (cta && !document.getElementById('proLogoutBtn')) {
      var b = document.createElement('button');
      b.type = 'button'; b.id = 'proLogoutBtn'; b.className = 'pro-btn'; b.textContent = '🚪 退出'; b.title = '退出登录';
      b.style.cssText = 'cursor:pointer;font-family:inherit;border:1px solid rgba(255,94,126,.4);background:rgba(255,94,126,.12);color:#ff9aad';
      b.addEventListener('click', doHankLogout);
      var accBtn = document.getElementById('proAccBtn');
      if (accBtn && accBtn.parentNode === cta) cta.insertBefore(b, accBtn.nextSibling); else cta.insertBefore(b, cta.firstChild);
    }
    var mn = document.getElementById('proMnav');
    if (mn && !document.getElementById('proMLogoutBtn')) {
      var a = document.createElement('a');
      a.id = 'proMLogoutBtn'; a.href = 'javascript:void(0)'; a.textContent = '🚪 退出登录';
      a.style.color = '#ff9aad';
      a.addEventListener('click', function (ev) { ev.preventDefault(); doHankLogout(); });
      mn.appendChild(a);
    }
  }
  function updateBadge() {
    var el = document.getElementById('proAccBtn'), m = document.getElementById('proMAccBtn');
    var txt = logged() ? ('👤 ' + acc.name) : '👤 账号';
    if (el && el.textContent !== txt) el.textContent = txt;
    if (m) { var mt = logged() ? ('👤 ' + acc.name + '（已登录）') : '👤 账号同步'; if (m.textContent !== mt) m.textContent = mt; }
    injectLogoutBtn();
  }
  /* ===== 取消旧的本机密码门（hank0408 / 070408）：登录 HANK 账号后直接放行基金/虚拟币页面 ===== */
  /* 手机端顶栏防溢出：窄屏隐藏顶栏账号/退出按钮，统一收进右上角菜单，保证菜单按钮始终可点 */
  (function () {
    if (document.getElementById('hankHeaderCss')) return;
    var st = document.createElement('style');
    st.id = 'hankHeaderCss';
    st.textContent = '@media (max-width:760px){.pro-cta{display:none!important}.pro-menu{margin-left:auto!important;flex-shrink:0!important}}@media (max-width:1180px){#proAccBtn{max-width:118px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:inline-block;line-height:1.35}#proLogoutBtn{padding:8px 9px}}';
    (document.head || document.documentElement).appendChild(st);
  })();
  function injectLegacyCss() {
    if (IS_ACCOUNT_PAGE || document.getElementById('hankLegacyCss')) return;
    var st = document.createElement('style');
    st.id = 'hankLegacyCss';
    st.textContent = '#loginView{display:none!important}#crGate{display:none!important}#logoutBtn{display:none!important}';
    (document.head || document.documentElement).appendChild(st);
  }
  function legacyBypass() {
    if (!logged() || IS_ACCOUNT_PAGE) return;
    injectLegacyCss();
    // 1) 基金页旧密码门：用当前 HANK 账号写入本机授权签名并直接进入主界面
    var lv = document.getElementById('loginView'), mv = document.getElementById('mainView');
    if (lv && mv) {
      lv.classList.add('hidden'); mv.classList.remove('hidden');
      (function tryEnter() {
        if (typeof window.enterMain !== 'function') { setTimeout(tryEnter, 100); return; }
        var PWD_HASH_HEX = 'f634a45ae7c46aadc53a1f80ee96126c397174d1b08990a0a03ca7e214a36cd3';
        var a = { user: acc.name, avatar: '' };
        var raw = (a.user || '') + '|' + (a.avatar || '') + '|' + PWD_HASH_HEX + '|xhq-auth-v2';
        function goMain() {
          var done = false;
          function run() { if (done) return; done = true; try { window.enterMain(); } catch (e) {} }
          try {
            if (window.crypto && crypto.subtle && crypto.subtle.digest) {
              crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)).then(function (b) {
                var hex = [].slice.call(new Uint8Array(b)).map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
                try { localStorage.setItem('FUND_PRO_AUTH', JSON.stringify(a)); localStorage.setItem('FUND_PRO_AUTH_SIG', hex); } catch (e) {}
                run();
              }).catch(run);
            } else run();
          } catch (e) { run(); }
        }
        goMain();
      })();
    }
    // 2) 虚拟币页旧密码门：直接隐藏密码门并解锁面板
    var gate = document.getElementById('crGate'), panel = document.getElementById('panel-crypto');
    if (gate && panel) {
      gate.classList.add('hidden'); panel.classList.remove('hidden');
      try { window.dispatchEvent(new Event('crypto:unlock')); } catch (e) {}
      setTimeout(function () { try { window.dispatchEvent(new Event('crypto:unlock')); } catch (e) {} }, 300);
    }
  }
  injectLegacyCss();
  if (!IS_ACCOUNT_PAGE && logged()) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', legacyBypass);
    else legacyBypass();
  }
  /* 专升本页与主站共用同一账号后端：已通过主站门禁登录时，自动把主站 token 桥接给专升本页，避免二次登录 */
  if (/zhuanshengben\.html$/i.test(location.pathname) && logged()) {
    try { localStorage.setItem('zjzsb_token', acc.token); localStorage.setItem('zjzsb_account', acc.name); } catch (e) {}
  }
  document.addEventListener('DOMContentLoaded', updateBadge);
  setInterval(updateBadge, 2000);
  setTimeout(function () { updateBadge(); if (logged()) download(true).catch(function () {}); }, 1500);
  window.HANK_ACCOUNT = {
    logged: logged, name: function () { return acc.name; }, last: function () { return acc.last; }, busy: function () { return acc.busy; },
    login: function (n, p) { return auth('login', n, p); }, register: function (n, p) { return auth('register', n, p); },
    logout: logout, upload: upload, download: download, syncNow: syncNow, collect: collect,
    stats: fetchStats,
    onChange: function (f) { listeners.push(f); }
  };
})();