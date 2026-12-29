/* HANK Premium Intro v8 — 约 4.8 秒，仅首次进入播放，可点击跳过 */
(function(){
  var root=document.getElementById('bootIntro');
  if(!root)return;
  try{
    if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches){root.remove();return;}
  }catch(e){}
  try{
    var seen=sessionStorage.getItem('hank_intro_seen_v8');
    var ref=document.referrer||'', internal=false;
    try{internal=!!ref&&new URL(ref).origin===location.origin;}catch(e){}
    if(seen||internal){root.remove();return;}
    sessionStorage.setItem('hank_intro_seen_v8','1');
  }catch(e){}
  document.documentElement.classList.add('has-intro');
  root.innerHTML=
    '<div class="in-aurora a1"></div><div class="in-aurora a2"></div><div class="in-aurora a3"></div>'+
    '<div class="in-grain"></div>'+
    '<div class="in-stage">'+
      '<div class="in-orbit"><i class="o1"></i><i class="o2"></i><span class="in-mark">H</span></div>'+
      '<div class="in-kicker">HANK QUANT SYSTEM</div>'+
      '<div class="in-title" aria-label="HANK"><span>H</span><span>A</span><span>N</span><span>K</span></div>'+
      '<div class="in-rule"></div>'+
      '<div class="in-sub">个人量化 · 实盘托管 · 风险守护</div>'+
      '<div class="in-progress"><div class="in-bar"><i id="inBar"></i></div><span class="in-pct" id="inPct">00%</span></div>'+
      '<div class="in-status" id="inStatus">正在唤醒量化引擎</div>'+
    '</div>';
  var done=false, waitIv=0, tickIv=0, stageIv=0, startAt=Date.now();
  var pctEl=document.getElementById('inPct'), barEl=document.getElementById('inBar'), stEl=document.getElementById('inStatus');
  function ready(){
    var p=location.pathname.split('/').pop()||'index.html';
    return p==='app.html'||window.__HANK_READY__===true;
  }
  function cleanup(){
    if(done)return; done=true;
    clearInterval(waitIv); clearInterval(tickIv); clearInterval(stageIv);
    root.remove(); document.documentElement.classList.remove('has-intro');
  }
  function playOut(){
    if(done||root.classList.contains('out'))return;
    root.classList.add('out');
    setTimeout(cleanup,720);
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
  var stages=[
    [0,'正在唤醒量化引擎'],
    [1150,'正在校验历史回放与因子'],
    [2300,'正在连接实盘风控与监控'],
    [3400,'系统就绪 · 即将进入工作台']
  ];
  var si=0;
  tickIv=setInterval(function(){
    var el=Date.now()-startAt, p=Math.min(100, Math.round(el/4200*100));
    if(pctEl)pctEl.textContent=(p<10?'0':'')+p+'%';
    if(barEl)barEl.style.width=p+'%';
  },50);
  stageIv=setInterval(function(){
    var el=Date.now()-startAt;
    while(si<stages.length && el>=stages[si][0]){
      if(stEl)stEl.textContent=stages[si][1];
      si++;
    }
    if(si>=stages.length)clearInterval(stageIv);
  },60);
  setTimeout(finish,4250);
  setTimeout(function(){ if(!done)playOut(); }, 9000);
})();