/* HANK Clean Intro v7 — 极简流光入场，约 2.8 秒，仅首次进入播放 */
(function(){
  var root=document.getElementById('bootIntro');
  if(!root)return;
  try{
    if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches){root.remove();return;}
  }catch(e){}
  try{
    var seen=sessionStorage.getItem('hank_intro_seen_v7');
    var ref=document.referrer||'', internal=false;
    try{internal=!!ref&&new URL(ref).origin===location.origin;}catch(e){}
    if(seen||internal){root.remove();return;}
    sessionStorage.setItem('hank_intro_seen_v7','1');
  }catch(e){}
  document.documentElement.classList.add('has-intro');
  root.innerHTML=
    '<div class="in-noise"></div>'+
    '<div class="in-panel">'+
      '<div class="in-pill"><i></i>HANK · QUANT WORKSPACE</div>'+
      '<div class="in-title" aria-label="HANK"><span>H</span><span>A</span><span>N</span><span>K</span></div>'+
      '<div class="in-line"></div>'+
      '<div class="in-sub">个人量化 · 实盘托管</div>'+
      '<div class="in-meta"><span>策略研究</span><span>风险守护</span><span>自动执行</span></div>'+
    '</div>';
  var done=false, waitIv=0, startAt=Date.now();
  function ready(){
    var p=location.pathname.split('/').pop()||'index.html';
    return p==='app.html'||window.__HANK_READY__===true;
  }
  function cleanup(){
    if(done)return; done=true;
    clearInterval(waitIv); root.remove();
    document.documentElement.classList.remove('has-intro');
  }
  function playOut(){
    if(done||root.classList.contains('out'))return;
    root.classList.add('out');
    setTimeout(cleanup,620);
  }
  function finish(){
    if(done||root.classList.contains('out'))return;
    if(ready()){playOut();return;}
    var waited=0;
    waitIv=setInterval(function(){
      waited+=100;
      if(ready()||waited>=900){clearInterval(waitIv);playOut();}
    },100);
  }
  root.addEventListener('pointerdown',finish,{once:true,passive:true});
  setTimeout(function(){ if(Date.now()-startAt<1900) setTimeout(finish,1900-(Date.now()-startAt)); else finish(); },2200);
  setTimeout(function(){ if(!done)playOut(); },7000);
})();