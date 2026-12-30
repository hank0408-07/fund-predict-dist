/* HANK 页面保护脚本：仅做前端防误用与基础防逆向，无法替代服务端权限与加密 */
(function(){
  'use strict';
  try{
    // 防止被第三方站点嵌入钓鱼
    if (window.top !== window.self) { try { window.top.location = window.self.location.href; } catch(e) { document.documentElement.innerHTML = ''; } }
    // 屏蔽右键菜单（输入框、文本域保留）
    document.addEventListener('contextmenu', function(e){
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      e.preventDefault();
    }, { passive: false });
    // 屏蔽常用查看源码 / 开发者工具快捷键
    document.addEventListener('keydown', function(e){
      var k = (e.key || '').toLowerCase();
      var block = k === 'f12' ||
        (e.ctrlKey && e.shiftKey && (k === 'i' || k === 'j' || k === 'c' || k === 'k')) ||
        (e.ctrlKey && (k === 'u' || k === 's')) ||
        (e.metaKey && e.altKey && (k === 'i' || k === 'j' || k === 'c' || k === 'u'));
      if (block) { e.preventDefault(); e.stopPropagation(); }
    }, true);
    // 禁止拖拽图片/链接另存
    document.addEventListener('dragstart', function(e){
      var t = e.target;
      if (t && (t.tagName === 'IMG' || t.tagName === 'A')) e.preventDefault();
    }, true);
    // 控制台版权警示
    try {
      var css = 'color:#34d399;font-size:16px;font-weight:700;';
      console.log('%cHANK QUANT SYSTEM', css);
      console.log('%c本页面源码受版权保护。禁止复制、逆向、二次分发或用于未授权部署。', 'color:#f87171;font-size:13px;');
    } catch(e) {}
    // 桌面端检测开发者工具停靠（移动端不启用，避免误判）
    var overlay = null;
    function showOverlay(){
      if (overlay) return;
      overlay = document.createElement('div');
      overlay.id = 'hankProtectOverlay';
      overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#060a12;color:#e5e7eb;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;font-family:system-ui,-apple-system,sans-serif;';
      overlay.innerHTML = '<div><div style="font-size:42px;margin-bottom:12px">🔒</div><div style="font-size:20px;font-weight:800;margin-bottom:8px">检测到调试工具</div><div style="font-size:13px;color:#94a3b8;line-height:1.7;max-width:280px">请关闭开发者工具后继续访问。<br>本系统源码受保护，禁止逆向与未授权复制。</div><button id="hankProtectBtn" style="margin-top:18px;padding:10px 22px;border:0;border-radius:999px;background:#10b981;color:#052e16;font-weight:800;font-size:14px">我已关闭，继续访问</button></div>';
      document.body.appendChild(overlay);
      var b = document.getElementById('hankProtectBtn');
      if (b) b.onclick = function(){ hideOverlay(); };
    }
    function hideOverlay(){
      if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
      overlay = null;
    }
    function checkDevtools(){
      if (window.innerWidth <= 900 || ('ontouchstart' in window)) { hideOverlay(); return; }
      var wDiff = window.outerWidth - window.innerWidth;
      var hDiff = window.outerHeight - window.innerHeight;
      if (wDiff > 260 || hDiff > 300) showOverlay(); else hideOverlay();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){ setInterval(checkDevtools, 1500); });
    else setInterval(checkDevtools, 1500);
  }catch(e){}
})();