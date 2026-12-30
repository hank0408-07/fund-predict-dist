/* HANK 更新公告：每次更新修改 update-notice.json 的 version，进场动画结束后弹出，可关闭 */
(function(){
  var SEEN_KEY='HANK_NOTICE_SEEN';
  var URL='https://gcore.jsdelivr.net/gh/hank0408-07/fund-predict-dist@PUSHED update-notice.json commit=45984ab4987d4dd02d7556ed82c240a116b7c0f1 45984ab4987d4dd02d7556ed82c240a116b7c0f1/update-notice.json';
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function injectCss(){
    if(document.getElementById('hankNoticeCss'))return;
    var st=document.createElement('style');st.id='hankNoticeCss';
    st.textContent=
      '#hankNoticeMask{position:fixed;inset:0;z-index:2147483700;display:flex;align-items:center;justify-content:center;padding:20px 18px;background:rgba(2,5,12,.76);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);opacity:0;transition:opacity .35s ease}'+
      '#hankNoticeMask.on{opacity:1}'+
      '.hn-box{position:relative;width:min(470px,100%);max-height:calc(100vh - 40px);overflow:auto;border-radius:20px;padding:22px 20px 18px;background:linear-gradient(155deg,rgba(14,22,40,.98),rgba(7,11,22,.98));border:1px solid rgba(143,240,208,.28);box-shadow:0 28px 90px rgba(0,0,0,.7),0 0 0 1px rgba(255,255,255,.04) inset;color:#eef3ff;font-family:Inter,system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;transform:translateY(16px) scale(.97);transition:transform .4s cubic-bezier(.2,.9,.25,1)}'+
      '#hankNoticeMask.on .hn-box{transform:none}'+
      '.hn-glow{position:absolute;right:-70px;top:-70px;width:190px;height:190px;border-radius:50%;background:radial-gradient(circle,rgba(143,240,208,.22),transparent 68%);pointer-events:none}'+
      '.hn-kicker{display:inline-flex;align-items:center;gap:7px;padding:4px 10px;border-radius:999px;border:1px solid rgba(143,240,208,.35);background:rgba(77,212,172,.1);color:#8ff0d0;font-size:11px;font-weight:800;letter-spacing:.7px}'+
      '.hn-kicker i{width:6px;height:6px;border-radius:50%;background:#4dd4ac;box-shadow:0 0 10px #4dd4ac}'+
      '.hn-x{position:absolute;right:14px;top:14px;width:34px;height:34px;border-radius:50%;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#dfe8ff;font-size:18px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center}'+
      '.hn-x:hover{background:rgba(255,255,255,.12)}'+
      '.hn-title{margin:12px 0 4px;font-size:23px;font-weight:800;letter-spacing:.5px;background:linear-gradient(90deg,#eaf3ff,#8ff0d0);-webkit-background-clip:text;background-clip:text;color:transparent}'+
      '.hn-sub{font-size:12.5px;color:#93a3c2;line-height:1.6;margin-bottom:14px}'+
      '.hn-list{display:flex;flex-direction:column;gap:9px}'+
      '.hn-item{padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07)}'+
      '.hn-item b{display:flex;align-items:center;gap:7px;font-size:13px;color:#e6efff;margin-bottom:3px}'+
      '.hn-item b::before{content:"";width:6px;height:6px;border-radius:50%;background:#4dd4ac;flex:0 0 auto}'+
      '.hn-item p{margin:0;font-size:12px;line-height:1.65;color:#aab8d2}'+
      '.hn-foot{margin-top:10px;font-size:11px;color:#6f7c98;text-align:center}'+
      '.hn-ok{width:100%;margin-top:15px;padding:11px 16px;border-radius:12px;border:0;background:linear-gradient(90deg,#4dd4ac,#8ff0d0);color:#041214;font-weight:800;font-size:14px;cursor:pointer;box-shadow:0 10px 26px rgba(77,212,172,.25)}'+
      '@media(max-width:480px){.hn-box{padding:20px 16px 16px;border-radius:18px}.hn-title{font-size:20px}.hn-item{padding:9px 10px}.hn-x{right:10px;top:10px}}';
    document.head.appendChild(st);
  }
  function render(d){
    if(!d||!d.version||document.getElementById('hankNoticeMask'))return;
    try{if(localStorage.getItem(SEEN_KEY)===d.version)return}catch(e){}
    injectCss();
    var items=(d.items||[]).map(function(x){return '<div class="hn-item"><b>'+esc(x.t)+'</b><p>'+esc(x.d)+'</p></div>'}).join('');
    var mask=document.createElement('div');mask.id='hankNoticeMask';mask.setAttribute('role','dialog');mask.setAttribute('aria-modal','true');
    mask.innerHTML='<div class="hn-box"><div class="hn-glow"></div><button class="hn-x" type="button" aria-label="关闭公告">✕</button>'+
      '<div class="hn-kicker"><i></i>HANK UPDATE · '+esc(d.version)+'</div>'+
      '<div class="hn-title">'+esc(d.title||'系统更新公告')+'</div>'+
      '<div class="hn-sub">'+esc(d.subtitle||'')+'</div>'+
      '<div class="hn-list">'+items+'</div>'+
      '<div class="hn-foot">公告日期：'+esc(d.date||'')+' · 本次仅展示一次</div>'+
      '<button class="hn-ok" type="button">我知道了，进入系统</button></div>';
    document.body.appendChild(mask);
    function close(){try{localStorage.setItem(SEEN_KEY,d.version)}catch(e){}mask.classList.remove('on');setTimeout(function(){mask.remove()},320)}
    mask.querySelector('.hn-x').onclick=close;
    mask.querySelector('.hn-ok').onclick=close;
    mask.addEventListener('click',function(e){if(e.target===mask)return;});
    document.addEventListener('keydown',function escClose(e){if(e.key==='Escape'){close();document.removeEventListener('keydown',escClose)}});
    requestAnimationFrame(function(){mask.classList.add('on')});
  }
  function waitIntroAndShow(d){
    function tick(){
      var intro=document.getElementById('bootIntro');
      if(intro&&intro.isConnected&&document.documentElement.classList.contains('has-intro')){setTimeout(tick,250);return}
      setTimeout(function(){render(d)},520);
    }
    tick();
  }
  fetch(URL+'?t='+Date.now(),{cache:'no-store'}).then(function(r){return r.ok?r.json():null}).then(function(d){if(d&&d.version)waitIntroAndShow(d)}).catch(function(){});
})();
