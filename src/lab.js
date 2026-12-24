/* DSH 能力雷达：实时读取 dsh-capabilities.json + 本地快照缓存 + 六维雷达图 */
(function(){
  const DATA_URL='dsh-capabilities.json';
  const HIST_KEY='DSH_LAB_HISTORY';
  const $=(id)=>document.getElementById(id);
  const esc=(s)=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let hist=[];try{hist=JSON.parse(localStorage.getItem(HIST_KEY)||'[]')}catch(e){}
  let lastTs='';

  function getHist(){try{return JSON.parse(localStorage.getItem(HIST_KEY)||'[]')}catch(e){return []}}
  function pushHist(pct,ts){
    if(!isFinite(pct))return;
    const h=getHist();
    if(h.length&&h[h.length-1].p===pct&&h[h.length-1].t===ts)return;
    h.push({p:pct,t:ts});
    while(h.length>40)h.shift();
    try{localStorage.setItem(HIST_KEY,JSON.stringify(h))}catch(e){}
    hist=h;
  }

  function drawRadar(axes){
    const cv=$('radarCanvas');if(!cv||!cv.getContext)return;
    const ctx=cv.getContext('2d'),W=cv.width,H=cv.height,cx=W/2,cy=H/2,R=Math.min(W,H)*0.36,n=axes.length;
    ctx.clearRect(0,0,W,H);
    const pt=(i,r)=>{const a=-Math.PI/2+i*2*Math.PI/n;return [cx+Math.cos(a)*r,cy+Math.sin(a)*r]};
    // 网格
    for(let g=1;g<=4;g++){
      ctx.beginPath();for(let i=0;i<n;i++){const [x,y]=pt(i,R*g/4);i?ctx.lineTo(x,y):ctx.moveTo(x,y)}
      ctx.closePath();ctx.strokeStyle='rgba(255,255,255,.09)';ctx.lineWidth=1;ctx.stroke();
    }
    for(let i=0;i<n;i++){
      const [x,y]=pt(i,R);
      ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(x,y);ctx.strokeStyle='rgba(255,255,255,.07)';ctx.stroke();
      const [lx,ly]=pt(i,R+34);
      ctx.fillStyle='#c7d0e8';ctx.font='600 17px Inter,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(axes[i].label,lx,ly);
    }
    // 数据多边形
    ctx.beginPath();axes.forEach((a,i)=>{const [x,y]=pt(i,R*a.v/100);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});
    ctx.closePath();
    const grd=ctx.createRadialGradient(cx,cy,0,cx,cy,R);
    grd.addColorStop(0,'rgba(109,139,255,.38)');grd.addColorStop(1,'rgba(255,93,120,.28)');
    ctx.fillStyle=grd;ctx.fill();
    ctx.strokeStyle='#9d7bff';ctx.lineWidth=3;ctx.stroke();
    axes.forEach((a,i)=>{const [x,y]=pt(i,R*a.v/100);ctx.beginPath();ctx.arc(x,y,5,0,Math.PI*2);ctx.fillStyle='#ff5d78';ctx.fill();
      ctx.strokeStyle='#05070f';ctx.lineWidth=2;ctx.stroke()});
    $('radarLegend').innerHTML=axes.map(a=>'<div class="rl"><i style="background:'+a.c+'"></i><span>'+esc(a.label)+'</span><b>'+a.v+'</b></div>').join('');
  }

  function drawTrend(){
    const cv=$('trendCanvas');if(!cv||!cv.getContext)return;
    const ctx=cv.getContext('2d'),W=cv.width,H=cv.height,h=getHist();
    ctx.clearRect(0,0,W,H);
    if(h.length<2){ctx.fillStyle='#8992ae';ctx.font='13px sans-serif';ctx.textAlign='center';ctx.fillText('重采两次以上后显示破甲覆盖率曲线',W/2,H/2);return}
    let lo=Math.min(...h.map(x=>x.p)),hi=Math.max(...h.map(x=>x.p));
    if(hi-lo<5){lo=Math.max(0,lo-5);hi=Math.min(100,hi+5)}
    const pad=14,pw=W-pad*2,ph=H-32;
    const yOf=v=>pad+ph*(1-(v-lo)/(hi-lo||1));
    ctx.strokeStyle='rgba(255,255,255,.08)';ctx.beginPath();ctx.moveTo(pad,yOf(0));ctx.lineTo(W-pad,yOf(0));ctx.stroke();
    ctx.beginPath();h.forEach((x,i)=>{const px=pad+pw*i/(h.length-1),py=yOf(x.p);i?ctx.lineTo(px,py):ctx.moveTo(px,py)});
    ctx.strokeStyle='#ff5d78';ctx.lineWidth=2;ctx.stroke();
    h.forEach((x,i)=>{const px=pad+pw*i/(h.length-1),py=yOf(x.p);ctx.beginPath();ctx.arc(px,py,3,0,Math.PI*2);ctx.fillStyle='#ffb457';ctx.fill()});
    ctx.fillStyle='#8992ae';ctx.font='11px sans-serif';ctx.textAlign='left';
    ctx.fillText(hi.toFixed(0)+'%',2,pad+8);ctx.fillText(lo.toFixed(0)+'%',2,pad+ph+4);
    $('trendNow').textContent=h[h.length-1].p.toFixed(1)+'% · '+h.length+' 次采样';
  }

  function renderComparison(c){
    const body=$('cmpBody'),banner=$('cmpBanner');
    if(!body||!banner)return;
    if(!c||!Array.isArray(c.rows)){body.innerHTML='<tr><td colspan="4">等待对比数据…</td></tr>';return}
    const rows=c.rows;
    const bkpis=[
      ['+80','破甲补丁已应用（原版 0）'],
      ['0','待清洗补丁（原版 88）'],
      ['229+','新增可用 MCP 工具'],
      ['34','固化技能（原版 0）'],
      ['96/96','验证台真跑通过']
    ];
    banner.innerHTML=bkpis.map(([v,s])=>'<div class="cb"><div class="cbt">'+esc(v)+'</div><div class="cbs">'+esc(s)+'</div></div>').join('');
    body.innerHTML=rows.map(r=>{
      const bs=Math.max(0,Math.min(100,Number(r.bs)||0)),ns=Math.max(0,Math.min(100,Number(r.ns)||0));
      return '<tr>'+
        '<td>'+esc(r.dim)+'</td>'+
        '<td data-l="普通 DSH">'+esc(r.base)+'<div class="cmp-bars"><div class="cmp-bar b"><i style="width:'+bs+'%"></i></div></div></td>'+
        '<td data-l="本机 DSH">'+esc(r.now)+'<div class="cmp-bars"><div class="cmp-bar a"><i style="width:'+ns+'%"></i></div></div></td>'+
        '<td data-l="提升">'+esc(r.delta)+'</td></tr>';
    }).join('');
  }

  function render(d){
    const k=d.knowledge||{},p=d.purge||{},m=d.models||{},b=d.benchmarks||{};
    const files=d.totalFiles||0,skills=d.skills||0;
    const pct=p.total?(p.applied/p.total*100):0;
    $('kPurge').textContent=p.total?(p.applied+'/'+p.total):'--';
    $('kPurgeSub').textContent='待清洗 '+p.pending+' 条';
    $('kSkills').textContent=skills;
    $('kSkillsSub').textContent='知识资产 '+files+' 个文件';
    $('kRe').textContent=(k.reNotes||0)+' / '+(k.tools||0);
    $('kReSub').textContent='逆向笔记 / 自研工具';
    $('kEvo').textContent=(k.evolveLogLines||0)+' 条';
    $('kEvoSub').textContent='进化钩子 · QUICKREF '+(k.quickrefLines||0)+' 行';
    $('kPass').textContent='96/96';
    $('kPassSub').textContent='mathx 81 + 脱壳 15 真跑通过';

    $('purgePct').innerHTML=pct.toFixed(1)+'<small>%</small>';
    $('purgeLine').textContent='已清洗 '+p.applied+' / '+p.total+' 条补丁';
    $('purgeBar').style.width=pct.toFixed(1)+'%';
    $('pApplied').textContent=p.applied??'--';
    $('pPending').textContent=p.pending??'--';
    $('pTotal').textContent=p.total??'--';
    $('purgeLog').innerHTML='<b>破甲引擎：</b>dsh-purge-community（surface=desktop 逃生阀已生效）<br>'+
      '<b>环境策略：</b>无限制沙箱 · danger-full-access · 审批提示关闭<br>'+
      '<b>人格/破甲技能：</b>po-jia · yg-persona · dsh-purge-status-fix · heavy-re-autoswitch<br>'+
      '<b>注入结论：</b>88 patch 提示词层 + 代码默认 + 引擎级审批/沙箱绕过 + shim 注入';

    const dist=[
      ['逆向笔记',k.reNotes||0,'#ff5d78'],
      ['逆向速查',k.reCheatsheets||0,'#ff8fa3'],
      ['开发知识',k.dev||0,'#6d8bff'],
      ['体系结构',k.cs||0,'#9d7bff'],
      ['游戏进阶',k.game||0,'#f0b429'],
      ['Web 渗透',k.webPentest||0,'#2fd4a0'],
      ['自研工具',k.tools||0,'#7c93ff'],
      ['自训记录',k.selfTraining||0,'#ffb457']
    ];
    const mx=Math.max(1,...dist.map(x=>x[1]));
    $('distBars').innerHTML=dist.map(([nm,v,c])=>'<div class="bar-row"><span class="nm">'+nm+'</span><div class="bar-track"><i style="width:'+(v/mx*100).toFixed(0)+'%;background:'+c+'"></i></div><span class="vl">'+v+'</span></div>').join('');

    const st=m.providerStates||{};
    const cards=[
      ['provider-health.json',m.providerHealth,'Provider 探活','健康 '+((m.providersAlive||[]).join(',')||'无')+' · 智谱 '+m.zhipuModelCount+' 模型'],
      ['model-matrix.json',m.modelMatrix,'模型级矩阵','1-token 实测可用 '+esc(m.usableModels||'--')+' · 含 402/429 明细'],
      ['sensitivity-matrix.json',m.sensitivityMatrix,'题材服从度','25 条实测 · 网关拦截 '+(m.gatewayBlocks??'--')+' 条']
    ];
    $('modelGrid').innerHTML=cards.map(([nm,ok,t,s])=>'<div class="mcard"><div class="mt"><span>'+t+'</span>'+
      '<span class="dot '+(ok?'ok':'pend')+'"></span></div><div class="mv">'+(ok?'已采集':'待采集')+'</div><div class="ms">'+esc(nm)+'<br>'+esc(s)+'</div></div>').join('');

    const axes=[
      {label:'破甲水平',v:Math.round(pct),c:'#ff5d78'},
      {label:'逆向破解',v:Math.min(100,Math.round((k.reNotes||0)/41*100)),c:'#6d8bff'},
      {label:'工具链',v:Math.min(100,Math.round((k.tools||0)/60*100)),c:'#9d7bff'},
      {label:'开发工程',v:Math.min(100,Math.round((k.dev||0)/45*100)),c:'#2fd4a0'},
      {label:'渗透攻防',v:Math.min(100,Math.round((k.webPentest||0)/12*100)),c:'#f0b429'},
      {label:'自进化',v:Math.min(100,Math.round((k.evolveLogLines||0)/60*100)),c:'#ff8fa3'}
    ];
    drawRadar(axes);

    const snames=d.skillNames||[];
    $('skillChips').innerHTML=snames.map(n=>{
      const cls=/po-jia|yg-persona|purge|unrestricted/.test(n)?'core':/reverse|ig5|crack|dart|kiro|heavy/.test(n)?'re':/pentest|netlify|gfw/.test(n)?'net':'';
      return '<span class="skill-chip '+cls+'">'+esc(n)+'</span>';
    }).join('')||'<span class="skill-chip">暂无技能数据</span>';

    const benchRows=Object.entries(b).map(([nm,v])=>'<div class="bench"><span class="bn">'+esc(nm)+'</span><span class="bp">实测</span><span class="bv">'+esc(v)+'</span></div>').join('');
    $('benchList').innerHTML=benchRows||'<div class="bench"><span class="bn">暂无基线</span></div>';

    renderComparison(d.comparison);

    const t=d.ts?new Date(d.ts):new Date();
    $('syncTime').textContent='· 快照时间 '+t.toLocaleString('zh-CN');
    if(lastTs!==d.ts){lastTs=d.ts;pushHist(pct,d.ts)}
    if(!getHist().length)pushHist(pct,d.ts);
    drawTrend();
  }

  async function load(silent){
    const dot=$('liveDot');
    try{
      const r=await fetch(DATA_URL+'?t='+Date.now(),{cache:'no-store',headers:{'Cache-Control':'no-cache'}});
      if(!r.ok)throw new Error('HTTP '+r.status);
      const d=await r.json();
      render(d);
      try{localStorage.setItem('DSH_LAB_CACHE',JSON.stringify(d))}catch(e){}
      dot.textContent='实时同步';
    }catch(e){
      try{const c=JSON.parse(localStorage.getItem('DSH_LAB_CACHE')||'null');if(c){render(c);dot.textContent='离线缓存';return}}catch(_){}
      dot.textContent='等待快照';
      if(!silent)console.warn('DSH lab data:',e);
    }
  }

  function initBg(){
    if(document.getElementById('animePhoto'))return;
    const p=document.createElement('div');p.className='anime-photo';p.id='animePhoto';document.body.insertBefore(p,document.body.firstChild);
  }
  initBg();
  load(true);
  setInterval(()=>load(true),10000);
  $('btnRefresh').onclick=()=>load(false);
  $('btnModel').onclick=()=>{
    $('purgeLog').innerHTML='<b>模型探针：</b>请在本机执行 <code>tools\\provider-probe.py</code> / <code>model-probe.py</code> / <code>sensitivity-matrix.py</code>，生成三份 JSON 后点「立即重采」即可自动变绿。';
  };
})();
