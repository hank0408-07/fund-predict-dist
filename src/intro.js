/* HANK Cinematic Boot Intro v6 — 仅首次进入软件时播放 + 约 4 秒完整动画 */
(function(){
  var root=document.getElementById('bootIntro');
  if(!root)return;
  try{
    var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(reduce){root.remove();return;}
  }catch(e){}
  // 只在首次进入软件/新会话时播放；站内点击首页或切换页面不再重复
  try{
    var seen=sessionStorage.getItem('hank_intro_seen_v6');
    var ref=document.referrer||'', internal=false;
    try{ internal=!!ref&&new URL(ref).origin===location.origin; }catch(e){}
    if(seen||internal){root.remove();return;}
    sessionStorage.setItem('hank_intro_seen_v6','1');
  }catch(e){}
  document.documentElement.classList.add('has-intro');

  // 引导脚本已前移到 data.js 之前，先显示占位；拿到真实快照后在退出前刷新数字
  var FUND_COUNT=0, FUND_TXT='全市场';
  function syncFundCount(){
    try{
      var n=(typeof SNAPSHOT!=='undefined'&&SNAPSHOT&&SNAPSHOT.data&&SNAPSHOT.data.length)||0;
      if(!n&&typeof ALL_DATA!=='undefined'&&ALL_DATA&&ALL_DATA.length)n=ALL_DATA.length;
      if(n>0){
        FUND_COUNT=n; FUND_TXT=n.toLocaleString('en-US');
        var a=document.getElementById('inAssets'), c=document.getElementById('inChipAll');
        if(a)a.textContent=FUND_TXT+' ASSETS';
        if(c)c.textContent=FUND_TXT+' 只全市场';
        return true;
      }
    }catch(e){}
    return false;
  }

  var stars='';
  for(var i=0;i<22;i++){
    var l=(4+((i*37)%92)),t=(4+((i*53)%90)),d=((i*17)%10)/10;
    stars+='<i style="left:'+l+'%;top:'+t+'%;animation-delay:'+d.toFixed(1)+'s"></i>';
  }
  root.innerHTML=
    '<canvas id="inCanvas"></canvas>'+
    '<div class="in-vignette"></div>'+
    '<div class="in-beams"><i></i><i></i></div>'+
    '<div class="in-grid"></div>'+
    '<div class="in-core">'+
      '<div class="in-pulse"></div><div class="in-shock"></div>'+
      '<div class="in-ring r1"></div><div class="in-ring r2"></div><div class="in-ring r3"></div><div class="in-ring r4"></div><div class="in-ring r5"></div>'+
      '<div class="in-hex"><svg viewBox="0 0 200 200" aria-hidden="true"><polygon points="100,6 181,53 181,147 100,194 19,147 19,53"/><polygon points="100,26 164,63 164,137 100,174 36,137 36,63"/></svg></div>'+
      '<div class="in-aim"></div>'+
    '</div>'+
    '<div class="in-hud tl"><span>SYS // QUANT ENGINE</span><b>HANK · v3.0</b><em id="inHudA">INITIALIZING CORE…</em></div>'+
    '<div class="in-hud tr"><span>MARKET FEED</span><b id="inAssets">全市场行情</b><em id="inHudB">LINK · STANDBY</em></div>'+
    '<div class="in-hud bl"><span>NEURAL SIGNAL</span><div class="in-spec" id="inSpec"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><em>AI PREDICT · ACTIVE</em></div>'+
    '<div class="in-hud br"><span>DATA INTEGRITY</span><b id="inPctBig">00%</b><em>ENCRYPTED · OK</em></div>'+
    '<div class="in-stage" id="inStage"><i></i><b>01 / CORE BOOT</b><span>正在唤醒自研量化引擎</span></div>'+
    '<div class="in-logo">'+
      '<div class="in-kicker"><i></i>HANK QUANTUM LAB · 2026<i></i></div>'+
      '<div class="in-hank" data-text="HANK"><span>H</span><span>A</span><span>N</span><span>K</span></div>'+
      '<div class="in-sub">自研量化分析系统</div>'+
      '<div class="in-divider"><i></i><b>◈</b><i></i></div>'+
      '<div class="in-chips"><span class="in-chip">AI 智能预测</span><span class="in-chip" id="inChipAll">全市场覆盖</span><span class="in-chip">实时估值</span><span class="in-chip">智能风控</span></div>'+
      '<div class="in-tag">科技改变未来 · <em>DATA DRIVES FUTURE</em></div>'+
    '</div>'+
    '<div class="in-bar"><i></i><span class="in-pct" id="inPct">00%</span></div>'+
    '<div class="in-flash"></div>'+
    '<div class="in-stars">'+stars+'</div>';

  var cv=document.getElementById('inCanvas'),ctx=cv&&cv.getContext('2d');
  var W=0,H=0,DPR=Math.min(window.devicePixelRatio||1,2),raf=0,t0=Date.now();
  var outStarted=false,outStart=0,done=false,finishing=false,tl=0,hudIv=0,waitIv=0;
  var mobile=Math.min(window.innerWidth,window.innerHeight)<760;
  var N=mobile?68:130, P=[], RAIN=[], WAVES=[];
  function resize(){
    W=window.innerWidth;H=window.innerHeight;
    cv.width=Math.floor(W*DPR);cv.height=Math.floor(H*DPR);
    cv.style.width=W+'px';cv.style.height=H+'px';
    ctx.setTransform(DPR,0,0,DPR,0,0);
  }
  function init(){
    resize();P=[];RAIN=[];
    var cx=W/2,cy=H*0.43;
    for(var i=0;i<N;i++){
      var a=Math.random()*Math.PI*2,r=40+Math.random()*Math.max(W,H)*0.62;
      P.push({a:a,r:r,sp:(0.0016+Math.random()*0.0045)*(Math.random()<.5?1:-1),
        z:0.35+Math.random()*0.85,sz:0.6+Math.random()*1.9,
        ph:Math.random()*Math.PI*2,hue:Math.random()<.72?'124,147,255':(Math.random()<.6?'47,212,160':'157,123,255')});
    }
    var rc=mobile?10:20;
    for(var j=0;j<rc;j++)RAIN.push({x:Math.random()*W,y:Math.random()*H,sp:1.2+Math.random()*3.2,len:26+Math.random()*90,a:.06+Math.random()*.14});
    WAVES.push({t:0,max:Math.max(W,H)*0.85});
  }
  init();window.addEventListener('resize',init);

  var phase=0;
  function tick(){
    var el=Date.now()-t0, cx=W/2, cy=H*0.43;
    ctx.clearRect(0,0,W,H);
    // 冲击波（开场奇点爆发 + 阶段切换）
    if(el<750&&WAVES.length<2)WAVES.push({t:el,max:Math.max(W,H)*0.9});
    if(el>1800&&el<1960&&WAVES.length<3)WAVES.push({t:el,max:Math.max(W,H)*0.7});
    for(var wi=WAVES.length-1;wi>=0;wi--){
      var w=WAVES[wi],age=(el-w.t)/900;
      if(age>=1){WAVES.splice(wi,1);continue}
      var rr=age*w.max;
      ctx.beginPath();ctx.arc(cx,cy,rr,0,Math.PI*2);
      ctx.strokeStyle='rgba(124,147,255,'+((1-age)*(1-age)*.34).toFixed(3)+')';
      ctx.lineWidth=1.6*(1-age)+.4;ctx.stroke();
    }
    // 数据雨
    if(el>300){
      RAIN.forEach(function(r){
        r.y+=r.sp;if(r.y-r.len>H){r.y=-r.len;r.x=Math.random()*W}
        var g=ctx.createLinearGradient(r.x,r.y-r.len,r.x,r.y);
        g.addColorStop(0,'rgba(47,212,160,0)');g.addColorStop(1,'rgba(47,212,160,'+r.a.toFixed(3)+')');
        ctx.fillStyle=g;ctx.fillRect(r.x,r.y-r.len,1,r.len);
      });
    }
    // 3D 轨道星尘 + 星座连线
    var pts=[];
    for(var i=0;i<P.length;i++){
      var p=P[i];
      p.a+=p.sp*(outStarted?5:1);
      var rr=p.r*(outStarted?Math.max(.05,1-(Date.now()-outStart)/950):1);
      var x=cx+Math.cos(p.a)*rr*p.z, y=cy+Math.sin(p.a)*rr*p.z*0.82;
      var tw=.55+.45*Math.sin(el*.003+p.ph);
      pts.push({x:x,y:y,c:p.hue,s:p.sz*p.z,tw:tw});
      ctx.beginPath();ctx.arc(x,y,p.sz*p.z,0,Math.PI*2);
      ctx.fillStyle='rgba('+p.hue+','+(tw*.78).toFixed(3)+')';ctx.fill();
    }
    ctx.lineWidth=.6;
    var maxD=mobile?74:108;
    for(var a=0;a<pts.length;a++){
      for(var b=a+1;b<pts.length;b++){
        var dx=pts[a].x-pts[b].x,dy=pts[a].y-pts[b].y,d2=dx*dx+dy*dy;
        if(d2<maxD*maxD){
          var al=(1-Math.sqrt(d2)/maxD)*.16*Math.min(pts[a].tw,pts[b].tw);
          ctx.strokeStyle='rgba(124,147,255,'+al.toFixed(3)+')';
          ctx.beginPath();ctx.moveTo(pts[a].x,pts[a].y);ctx.lineTo(pts[b].x,pts[b].y);ctx.stroke();
        }
      }
    }
    // 中心能量核
    if(!done){
      var pulse=.5+.5*Math.sin(el*.005);
      var gr=ctx.createRadialGradient(cx,cy,0,cx,cy,mobile?150:230);
      gr.addColorStop(0,'rgba(157,123,255,'+(.14+pulse*.08).toFixed(3)+')');
      gr.addColorStop(.45,'rgba(124,147,255,.045)');
      gr.addColorStop(1,'rgba(5,7,15,0)');
      ctx.fillStyle=gr;ctx.fillRect(cx-240,cy-240,480,480);
    }
    raf=requestAnimationFrame(tick);
  }
  raf=requestAnimationFrame(tick);

  // HUD 遥测数字 + 频谱
  var pctEl=document.getElementById('inPct'),bigEl=document.getElementById('inPctBig');
  var hudA=document.getElementById('inHudA'),hudB=document.getElementById('inHudB');
  var bars=document.querySelectorAll('#inSpec i');
  hudIv=setInterval(function(){
    var el=Date.now()-t0,p=Math.min(100,Math.round(el/31));
    if(pctEl)pctEl.textContent=(p<10?'0':'')+p+'%';
    if(bigEl)bigEl.textContent=(p<10?'0':'')+p+'%';
    if(p<25&&hudA)hudA.textContent='INITIALIZING CORE…';
    else if(p<58&&hudA)hudA.textContent='LOADING MARKET FEED';
    else if(p<82&&hudA)hudA.textContent='CALIBRATING AI MODEL';
    else if(hudA)hudA.textContent='CORE · ONLINE';
    if(p<35&&hudB)hudB.textContent='LINK · STANDBY';
    else if(p<70&&hudB)hudB.textContent='SYNC · REALTIME';
    else if(hudB)hudB.textContent='SYNC · 100%';
    for(var i=0;i<bars.length;i++)bars[i].style.height=(18+Math.random()*82).toFixed(0)+'%';
  },80);

  function ready(){
    var p=location.pathname.split('/').pop()||'index.html';
    return p==='app.html'||window.__HANK_READY__===true;
  }
  function cleanup(){
    if(done)return; done=true;
    clearInterval(hudIv);clearInterval(waitIv);clearInterval(tl);cancelAnimationFrame(raf);
    root.remove();document.documentElement.classList.remove('has-intro');
  }
  function playOut(){
    if(done||outStarted)return;
    outStarted=true;outStart=Date.now();
    syncFundCount();
    root.classList.add('out');
    setTimeout(function(){root.classList.add('gone');},280);
    setTimeout(cleanup,950);
  }
  function finish(){
    if(finishing||done)return;
    finishing=true;clearInterval(tl);
    if(ready()){playOut();return;}
    var waited=0;
    waitIv=setInterval(function(){
      waited+=100;
      if(ready()||waited>=5000){clearInterval(waitIv);playOut();}
    },100);
  }
  root.addEventListener('pointerdown',finish,{once:true,passive:true});

  // 分阶段叙事时间轴（首帧立即启动，阶段切换更紧凑）
  var stageEl=document.getElementById('inStage');
  var steps=[
    [100,function(){
      root.classList.add('p1');
      if(stageEl){stageEl.innerHTML='<i></i><b>02 / SYSTEM LOAD</b><span>接入全市场基金数据</span>';stageEl.classList.add('sw')}
    }],
    [950,function(){
      root.classList.add('p2');
      if(stageEl){stageEl.innerHTML='<i></i><b>03 / SIGNAL SYNC</b><span>AI 预测模型与实时估值校准中</span>';stageEl.classList.add('sw')}
    }],
    [1900,function(){
      root.classList.add('p3');
      if(stageEl){stageEl.innerHTML='<i></i><b>04 / READY</b><span>科技改变未来 · 系统就绪</span>';stageEl.classList.add('sw')}
    }],
    [3100,function(){finish();}]
  ];
  var si=0;
  tl=setInterval(function(){
    var el=Date.now()-t0;
    while(si<steps.length&&el>=steps[si][0])steps[si++][1]();
    if(si>=steps.length)clearInterval(tl);
  },60);
})();
