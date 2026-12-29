/* HANK · PRO LAYER (2026-12-24): 全站统一顶部导航 + 页脚 + 桌面端增强 */
(function () {
  if (window.__HANK_PRO__) return;
  window.__HANK_PRO__ = true;
  function boot() {
    try {
      var body = document.body;
      if (!body || body.getAttribute('data-pro') === 'off') return;
      var file = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
      if (file === '' || file === 'fund-predict') file = 'index.html';
      var nav = [
        ['index.html', '🧭', '基金估值'],
        ['outlook.html', '🔮', '展望推荐'],
        ['rank.html', '📈', '行情榜单'],
        ['my.html', '⭐', '自选持仓'],
        ['crypto.html', '🪙', '虚拟货币'],
        ['xhq.html', '🧠', 'XHQ AI'],
        ['ai.html', '🤖', 'AI额度'],
        ['weather.html', '🌦️', '天气'],
        ['transcribe.html', '🎙️', '转文字'],
        ['zhuanshengben.html', '📚', '一键专升本'],
        ['study.html', '📖', '刷题宝'],
        ['dsh-lab.html', '⚡', 'DSH能力']
      ];
      function isOn(href) { return href.toLowerCase() === file; }
      var navHtml = nav.map(function (n) {
        return '<a href="' + n[0] + '"' + (isOn(n[0]) ? ' class="on"' : '') + '>' + n[1] + ' ' + n[2] + '</a>';
      }).join('');
      var mnavHtml = nav.map(function (n) {
        return '<a href="' + n[0] + '"' + (isOn(n[0]) ? ' class="on"' : '') + '>' + n[1] + ' ' + n[2] + '</a>';
      }).join('') + '<a href="account.html" id="proMAccBtn">👤 账号同步</a><a href="desktop.html">💻 电脑版</a><a href="app.html">📲 手机版 App</a>';

      var head = document.createElement('header');
      head.className = 'pro-top';
      head.innerHTML =
        '<div class="pro-top-in">' +
          '<a class="pro-brand" href="index.html" aria-label="HANK 首页"><img src="icon-192.png" alt="HANK"><span><b>HANK</b><i>PRO WORKSPACE</i></span></a>' +
          '<nav class="pro-nav" aria-label="主导航">' + navHtml + '</nav>' +
          '<div class="pro-cta">' +
            '<a class="pro-btn" id="proAccBtn" href="account.html">👤 账号</a>' +
            '<a class="pro-btn pc" href="desktop.html">💻 电脑版</a>' +
            '<a class="pro-btn main" href="app.html">📲 <span>手机版</span><span class="long">&nbsp;App</span></a>' +
          '</div>' +
          '<button class="pro-menu" type="button" aria-label="展开导航" id="proMenuBtn">☰</button>' +
        '</div>' +
        '<div class="pro-mnav" id="proMnav">' + mnavHtml + '</div>';
      body.insertBefore(head, body.firstChild);

      var foot = document.createElement('footer');
      foot.className = 'pro-foot';
      foot.innerHTML =
        '<div class="pro-foot-in">' +
          '<div class="pro-fcol pro-fbrand"><img src="icon-192.png" alt="HANK"><span class="fb-name">HANK</span>' +
            '<p>基金实时估值、行情榜单、虚拟货币智能分析、天气与音视频转文字的一站式个人投研工作台。手机 App 与电脑版内容实时同步。</p></div>' +
          '<div class="pro-fcol"><b>核心功能</b>' +
            '<a href="index.html">基金实时估值</a><a href="outlook.html">展望推荐</a><a href="rank.html">行情榜单</a><a href="my.html">自选持仓</a></div>' +
          '<div class="pro-fcol"><b>工具与扩展</b>' +
            '<a href="crypto.html">虚拟货币</a><a href="xhq.html">XHQ 自研 AI</a><a href="ai.html">AI 额度</a><a href="weather.html">今日天气</a><a href="transcribe.html">音视频转文字</a><a href="zhuanshengben.html">一键浙江专升本</a><a href="study.html">新思想刷题宝</a><a href="dsh-lab.html">DSH 能力</a></div>' +
          '<div class="pro-fcol"><b>下载客户端</b>' +
            '<a href="HANK.apk" download="HANK.apk">📲 安卓手机版（APK）</a><a href="app.html">手机版安装说明</a><a href="desktop.html">💻 电脑版 / 桌面应用</a></div>' +
        '</div>' +
        '<div class="pro-fbot"><span>© 2026 HANK · PRO WORKSPACE</span><span>基金 / 虚拟货币等行情与预测内容仅供研究参考，不构成投资建议 · 加密货币波动极大，投资需谨慎</span></div>';
      body.appendChild(foot);

      body.classList.add('pro');

      /* 养基宝式固定底部 Tab 栏（手机端）：点击切页，active 高亮当前页 */
      try {
        var isCur = function (h) {
          var f = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
          if (f === '' || f === 'fund-predict') f = 'index.html';
          return h.toLowerCase().split('?')[0] === f;
        };
        var tabs = [
          ['index.html', '🧭', '首页'],
          ['rank.html', '📈', '榜单'],
          ['outlook.html', '🔮', '展望'],
          ['my.html', '⭐', '自选'],
          ['crypto.html', '🪙', '币圈']
        ];
        var bar = document.createElement('nav');
        bar.className = 'bottom-tab';
        bar.innerHTML = tabs.map(function (t) {
          return '<a href="' + t[0] + '"' + (isCur(t[0]) ? ' class="on"' : '') + '><span class="bt-ico">' + t[1] + '</span><span class="bt-txt">' + t[2] + '</span></a>';
        }).join('');
        document.body.appendChild(bar);
      } catch (e) {}
      var mb = document.getElementById('proMenuBtn'), mn = document.getElementById('proMnav');
      if (mb && mn) {
        mb.addEventListener('click', function () { mn.classList.toggle('open'); });
        mn.addEventListener('click', function (e) { if (e.target && e.target.tagName === 'A') mn.classList.remove('open'); });
      }
    } catch (e) { /* 增强层失败不影响原功能 */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
