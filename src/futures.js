/* ============================================================
 * 实时合约开单推荐模块（Gate.io USDT 永续合约公共行情）
 * 策略：15m 布林(30) 极端偏离 + RSI(14) 超买超卖 + 4根短动量确认
 *       做多 z<-1.8 & RSI<35 & z4<0；做空 z>1.8 & RSI>65 & z4>0
 *       止盈 0.8×ATR14，止损 2.0×ATR14，持仓窗口 24 根(6h)
 * 胜率：每次刷新用同一套规则在最新 19 币种 × 1000 根 15m 真实 K 线上
 *       全量逐笔回测实时计算，不做任何写死或估算
 * ============================================================ */
(function(){
'use strict';

var GATE='https://api.gateio.ws/api/v4/futures/usdt';
var CACHE_KEY='FUTURES_REC_CACHE_V1';
var CFG={z:1.8,rsiLo:35,rsiHi:65,tp:0.8,sl:2.0,hold:24,fee:0.05,bb:30,fast:4};
var FCOINS=[
  {sym:'BTC',name:'比特币',gate:'BTC_USDT'},
  {sym:'ETH',name:'以太坊',gate:'ETH_USDT'},
  {sym:'BNB',name:'币安币',gate:'BNB_USDT'},
  {sym:'SOL',name:'Solana',gate:'SOL_USDT'},
  {sym:'XRP',name:'瑞波币',gate:'XRP_USDT'},
  {sym:'DOGE',name:'狗狗币',gate:'DOGE_USDT'},
  {sym:'ADA',name:'艾达币',gate:'ADA_USDT'},
  {sym:'TRX',name:'波场',gate:'TRX_USDT'},
  {sym:'AVAX',name:'雪崩',gate:'AVAX_USDT'},
  {sym:'LINK',name:'Chainlink',gate:'LINK_USDT'},
  {sym:'DOT',name:'波卡',gate:'DOT_USDT'},
  {sym:'LTC',name:'莱特币',gate:'LTC_USDT'},
  {sym:'BCH',name:'比特现金',gate:'BCH_USDT'},
  {sym:'SHIB',name:'柴犬币',gate:'SHIB_USDT'},
  {sym:'SUI',name:'Sui',gate:'SUI_USDT'},
  {sym:'UNI',name:'Uniswap',gate:'UNI_USDT'},
  {sym:'AAVE',name:'Aave',gate:'AAVE_USDT'},
  {sym:'NEAR',name:'NEAR',gate:'NEAR_USDT'},
  {sym:'PEPE',name:'Pepe',gate:'PEPE_USDT'}
];

function $(id){return document.getElementById(id)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function clamp(v,a,b){return v<a?a:v>b?b:v}
function fmtPrice(v){
  if(v==null||!isFinite(v))return '--';
  if(v>=1000)return '$'+v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  if(v>=1)return '$'+v.toFixed(v>=100?2:v>=10?3:4);
  if(v>=0.01)return '$'+v.toFixed(4);
  return '$'+v.toPrecision(4);
}
function pad2(n){return n<10?'0'+n:''+n}
function fmtClock(ts){var d=new Date(ts);return pad2(d.getHours())+':'+pad2(d.getMinutes())+':'+pad2(d.getSeconds())}
function pct(v,d){return (v>=0?'+':'')+Number(v).toFixed(d==null?2:d)+'%'}

/* ================== 纯策略函数（可 node 自测） ================== */
function rsiSeries(c,n){
  n=n||14;var out=new Array(c.length).fill(50);
  if(c.length<=n)return out;
  var g=0,l=0,i,d;
  for(i=1;i<=n;i++){d=c[i]-c[i-1];if(d>=0)g+=d;else l-=d}
  var ag=g/n,al=l/n;
  out[n]=al===0?100:100-100/(1+ag/al);
  for(i=n+1;i<c.length;i++){
    d=c[i]-c[i-1];ag=(ag*(n-1)+(d>0?d:0))/n;al=(al*(n-1)+(d<0?-d:0))/n;
    out[i]=al===0?100:100-100/(1+ag/al);
  }
  return out;
}
function atrSeries(rows,n){
  n=n||14;var out=new Array(rows.length).fill(0);
  if(rows.length<n+1)return out;
  var tr=[],i,r,p;
  for(i=1;i<rows.length;i++){r=rows[i];p=rows[i-1].c;tr.push(Math.max(r.h-r.l,Math.abs(r.h-p),Math.abs(r.l-p)))}
  var a=0;for(i=0;i<n;i++)a+=tr[i];a/=n;out[n]=a;
  for(i=n;i<tr.length;i++){a=(a*(n-1)+tr[i])/n;out[i+1]=a}
  return out;
}
/* 用 i 之前的 n 根收盘价算 z，杜绝未来函数 */
function zAbove(c,i,n){
  if(i<n)return null;
  var s=0,j;for(j=i-n;j<i;j++)s+=c[j];
  var m=s/n,q=0;for(j=i-n;j<i;j++)q+=(c[j]-m)*(c[j]-m);
  var sd=Math.sqrt(q/n);
  return (c[i]-m)/(sd||c[i]*0.001);
}
function signalAt(rows,i,cfg){
  cfg=cfg||CFG;
  var c=rows.map(function(x){return x.c});
  var z=zAbove(c,i,cfg.bb),z4=zAbove(c,i,cfg.fast);
  if(z===null||z4===null)return null;
  var rs=rsiSeries(c.slice(0,i+1),14),at=atrSeries(rows.slice(0,i+1),14);
  var r=rs[i],a=at[i];
  var dir=0;
  if(z<-cfg.z&&r<cfg.rsiLo&&z4<0)dir=1;
  else if(z>cfg.z&&r>cfg.rsiHi&&z4>0)dir=-1;
  return {dir:dir,z:z,z4:z4,rsi:r,atr:a,close:c[i],i:i};
}
/* 逐笔回测：下一根开盘进场，先判止损后判止盈，超时按窗口末收盘平仓 */
function backtestRows(rows,cfg){
  cfg=cfg||CFG;
  var c=rows.map(function(x){return x.c}),rs=rsiSeries(c,14),at=atrSeries(rows,14);
  var W=0,L=0,T=0,n=0,sum=0,wins=[],equity=1,peak=1,maxDD=0;
  for(var i=cfg.bb;i<rows.length-cfg.hold-1;i++){
    var z=zAbove(c,i,cfg.bb),z4=zAbove(c,i,cfg.fast);
    if(z===null||z4===null)continue;
    var dir=0;
    if(z<-cfg.z&&rs[i]<cfg.rsiLo&&z4<0)dir=1;
    else if(z>cfg.z&&rs[i]>cfg.rsiHi&&z4>0)dir=-1;
    if(!dir)continue;
    var entry=rows[i+1].o,a=at[i];
    if(!a||!entry)continue;
    var tp=cfg.tp*a,sl=cfg.sl*a,hit=0,ret=0;
    for(var j=1;j<=cfg.hold;j++){
      var b=rows[i+j];
      if(dir>0){
        if(b.l<=entry-sl){hit=-1;ret=-cfg.sl*a/entry*100;break}
        if(b.h>=entry+tp){hit=1;ret=cfg.tp*a/entry*100;break}
      }else{
        if(b.h>=entry+sl){hit=-1;ret=-cfg.sl*a/entry*100;break}
        if(b.l<=entry-tp){hit=1;ret=cfg.tp*a/entry*100;break}
      }
    }
    if(!hit){ret=(rows[i+cfg.hold].c/entry-1)*100*dir;T++}
    ret-=cfg.fee*2;
    n++;sum+=ret;wins.push(ret>0?1:0);
    if(ret>0)W++;else L++;
    equity*=1+ret/100;if(equity>peak)peak=equity;
    var dd=(peak-equity)/peak*100;if(dd>maxDD)maxDD=dd;
  }
  var roll=100,rollHi=0;
  for(var k=100;k<wins.length;k++){
    var s=0;for(var q=k-100;q<k;q++)s+=wins[q];
    var v=s/100*100;if(v<roll)roll=v;if(v>rollHi)rollHi=v;
  }
  return {n:n,W:W,L:L,T:T,win:n?W/n*100:0,avg:n?sum/n:0,
    rollWin:wins.length>=100?roll:null,rollHi:wins.length>=100?rollHi:null,
    maxDD:maxDD,equity:equity};
}
function aggregateBT(list){
  var W=0,L=0,T=0,n=0,sum=0,wins=[];
  list.forEach(function(r){W+=r.W;L+=r.L;T+=r.T;n+=r.n;sum+=r.avg*r.n;wins=wins.concat(r.wins||[])});
  return {n:n,W:W,L:L,T:T,win:n?W/n*100:0,avg:n?sum/n:0};
}
function backtestAll(data,cfg){
  cfg=cfg||CFG;
  var W=0,L=0,T=0,n=0,sum=0,wins=[],per={};
  FCOINS.forEach(function(coin){
    var rows=data[coin.gate];
    if(!rows||rows.length<cfg.bb+cfg.hold+2)return;
    var r=backtestRows(rows,cfg);
    per[coin.sym]=r;W+=r.W;L+=r.L;T+=r.T;n+=r.n;sum+=r.avg*r.n;
    for(var j=0;j<r.W;j++)wins.push(1);
    for(var k=0;k<r.L+r.T;k++)wins.push(0);
  });
  var roll=null,rollHi=null;
  if(wins.length>=100){
    roll=100;rollHi=0;
    for(var i=100;i<wins.length;i++){
      var s=0;for(var q=i-100;q<i;q++)s+=wins[q];
      var v=s/100*100;if(v<roll)roll=v;if(v>rollHi)rollHi=v;
    }
  }
  return {n:n,W:W,L:L,T:T,win:n?W/n*100:0,avg:n?sum/n:0,rollWin:roll,rollHi:rollHi,per:per};
}

/* ================== 数据抓取 ================== */
function fetchJSON(u,timeout){
  var ctl=typeof AbortController!=='undefined'?new AbortController():null;
  var tm=setTimeout(function(){if(ctl)ctl.abort()},timeout||20000);
  var opt={headers:{'User-Agent':'Mozilla/5.0'}};
  if(ctl)opt.signal=ctl.signal;
  return fetch(u,opt).then(function(r){
    clearTimeout(tm);
    if(!r.ok)throw new Error('HTTP '+r.status);
    return r.json();
  }).catch(function(e){clearTimeout(tm);throw e});
}
async function mapLimit(items,limit,fn){
  var out=new Array(items.length),idx=0,done=0;
  async function worker(){
    while(idx<items.length){
      var i=idx++;
      try{out[i]=await fn(items[i],i)}catch(e){out[i]=null}
      done++;
    }
  }
  var ws=[];for(var k=0;k<Math.min(limit,items.length);k++)ws.push(worker());
  await Promise.all(ws);
  return out;
}
async function fetchFutures(onProgress){
  var tickers=await fetchJSON(GATE+'/tickers',20000);
  var contracts=await fetchJSON(GATE+'/contracts',20000);
  var tmap={},cmap={},i;
  for(i=0;i<tickers.length;i++)tmap[tickers[i].contract]=tickers[i];
  for(i=0;i<contracts.length;i++)cmap[contracts[i].name]=contracts[i];
  var rows={},fund={},ok=0,total=FCOINS.length;
  await mapLimit(FCOINS,5,async function(coin){
    try{
      var k=await fetchJSON(GATE+'/candlesticks?contract='+coin.gate+'&interval=15m&limit=1000',25000);
      if(Array.isArray(k)&&k.length>120){
        rows[coin.gate]=k.map(function(x){return {t:+x.t,o:+x.o,h:+x.h,l:+x.l,c:+x.c,v:+x.v}});
        ok++;
      }
    }catch(e){}
    try{
      var f=await fetchJSON(GATE+'/funding_rate?contract='+coin.gate+'&limit=90',15000);
      if(Array.isArray(f))fund[coin.gate]=f;
    }catch(e){}
    if(onProgress)onProgress(ok,total);
  });
  return {rows:rows,fund:fund,tmap:tmap,cmap:cmap,ok:ok,ts:Date.now()};
}
function buildRecs(data){
  var bt=backtestAll(data.rows,CFG),recs=[],watch=[];
  FCOINS.forEach(function(coin){
    var rows=data.rows[coin.gate];
    if(!rows||rows.length<CFG.bb+CFG.hold+2)return;
    var t=data.tmap[coin.gate]||{},c=data.cmap[coin.gate]||{};
    /* 用最后一根已收盘 K 线判定信号，入场价取当前最新价 */
    var sig=signalAt(rows,rows.length-2,CFG);
    if(!sig)return;
    var price=+t.last||rows[rows.length-1].c;
    var a=sig.atr||price*0.005;
    var dir=sig.dir,entry=price,tp,sl;
    if(dir>0){tp=entry+CFG.tp*a;sl=entry-CFG.sl*a}
    else if(dir<0){tp=entry-CFG.tp*a;sl=entry+CFG.sl*a}
    var lu=+(c.long_users||0),su=+(c.short_users||0);
    var fr=+(t.funding_rate_indicative||c.funding_rate_indicative||0);
    var fhist=data.fund[coin.gate]||[];
    var avgFr=fhist.length?fhist.slice(-9).reduce(function(s,x){return s+(+x.r||0)},0)/Math.min(9,fhist.length):fr;
    var pbt=bt.per[coin.sym]||{n:0,win:0};
    var item={
      sym:coin.sym,name:coin.name,gate:coin.gate,dir:dir,
      z:+sig.z.toFixed(2),z4:+sig.z4.toFixed(2),rsi:+sig.rsi.toFixed(1),
      price:entry,tp:tp,sl:sl,atrPct:+(a/entry*100).toFixed(2),
      fr:fr,avgFr:avgFr,longUsers:lu,shortUsers:su,
      lsRatio:su?(lu/su).toFixed(2):null,
      pos:+(c.position_size||0),vol24:+(t.volume_24h||0),chg24:+(t.change_percentage||0),
      coinWin:pbt.win,coinN:pbt.n,
      dist:dir?0:Math.min(Math.abs(sig.z)-CFG.z,99)
    };
    /* 胜率加权：全样本胜率 + 本币历史胜率 + 流动性 + 资金费率倾向 */
    item.score=(dir?1:0)*(bt.win*0.55+pbt.win*0.25+Math.min(20,Math.log10(1+item.vol24)*4)*0.6
      + (dir>0&&avgFr<0?4:0)+(dir<0&&avgFr>0?4:0)
      - Math.min(12,Math.abs(sig.z)-CFG.z)*0.5);
    if(dir)recs.push(item);
    else if(Math.abs(sig.z)>=1.2)watch.push(item);
  });
  recs.sort(function(a,b){return b.score-a.score});
  watch.sort(function(a,b){return Math.abs(b.z)-Math.abs(a.z)});
  return {recs:recs,watch:watch.slice(0,6),bt:bt,ts:data.ts,ok:data.ok};
}

/* ================== 浏览器端 UI ================== */
var FSTATE={data:null,loading:false,loadedAt:0,triedCache:false};
var FLOAD=null;
function fStatus(html,cls){
  var el=$('fStatus');if(!el)return;
  el.className='f-status'+(cls?' '+cls:'');
  el.innerHTML=html;
}
function dirHTML(d){
  return d>0?'<span class="f-dir long">▲ 做多 LONG</span>':'<span class="f-dir short">▼ 做空 SHORT</span>';
}
function recCard(r,idx){
  var rr=(CFG.sl/CFG.tp).toFixed(2);
  var frCls=r.fr>0?'cr-up':'cr-down';
  var ls=r.lsRatio?'<span>多空人数 <b>'+esc(r.lsRatio)+'</b></span>':'';
  return '<div class="f-card '+(r.dir>0?'is-long':'is-short')+'">'+
    '<div class="f-card-top">'+
      '<div class="f-sym"><span class="f-idx">#'+(idx+1)+'</span><b>'+esc(r.sym)+'</b><span class="f-cn">'+esc(r.name)+'</span>'+dirHTML(r.dir)+'</div>'+
      '<div class="f-score">推荐分 <b>'+r.score.toFixed(1)+'</b></div>'+
    '</div>'+
    '<div class="f-levels">'+
      '<div><span>入场价</span><b>'+fmtPrice(r.price)+'</b></div>'+
      '<div><span>止盈 TP ('+CFG.tp+'×ATR)</span><b class="cr-up">'+fmtPrice(r.tp)+'</b></div>'+
      '<div><span>止损 SL ('+CFG.sl+'×ATR)</span><b class="cr-down">'+fmtPrice(r.sl)+'</b></div>'+
      '<div><span>盈亏比</span><b>1 : '+rr+'</b></div>'+
    '</div>'+
    '<div class="f-meta">'+
      '<span>布林Z <b>'+r.z+'</b></span>'+
      '<span>RSI14 <b>'+r.rsi+'</b></span>'+
      '<span>ATR波幅 <b>'+r.atrPct+'%</b></span>'+
      '<span>资金费率 <b class="'+frCls+'">'+pct(r.fr*100,4)+'</b></span>'+
      '<span>24h <b class="'+(r.chg24>=0?'cr-up':'cr-down')+'">'+pct(r.chg24)+'</b></span>'+
      ls+
    '</div>'+
    '<div class="f-winrow"><span>本币历史回测胜率 <b>'+r.coinWin.toFixed(1)+'%</b>（'+r.coinN+' 笔）</span>'+
      '<span>建议杠杆 <b>2~3×</b> · 单笔风险 ≤1%</span></div>'+
  '</div>';
}
function renderFutures(){
  var el=$('fRecs');if(!el||!FSTATE.data)return;
  var d=FSTATE.data,bt=d.bt;
  var wr=bt.win,wrCls=wr>=65?'good':wr>=55?'mid':'low';
  var wEl=$('fWinRate');if(wEl){wEl.textContent=wr.toFixed(1)+'%';wEl.className='f-big '+wrCls}
  var nEl=$('fWinN');if(nEl)nEl.textContent=bt.n+' 笔实盘规则逐笔回测 · 胜 '+bt.W+' / 负 '+bt.L+' / 超时 '+bt.T;
  var rEl=$('fRoll');if(rEl)rEl.textContent=bt.rollWin!=null?('近100笔滚动 '+bt.rollWin.toFixed(0)+'%~'+(bt.rollHi||0).toFixed(0)+'%'):'滚动样本不足';
  var evEl=$('fEV');if(evEl){evEl.textContent=(bt.avg>=0?'+':'')+bt.avg.toFixed(3)+'% / 笔（含双边手续费）';evEl.className='f-ev '+(bt.avg>=0?'cr-up':'cr-down')}
  var cntEl=$('fCount');if(cntEl)cntEl.textContent=d.recs.length+' 个即时信号';
  if(!d.recs.length){
    el.innerHTML='<div class="f-empty">当前 19 个主流永续合约均未触发严格开单条件（布林 Z ≥ '+CFG.z+' + RSI 极值 + 短动量确认）。<br>空仓等待比乱开单更值钱，下面列出最接近触发的候补币种。</div>';
  }else{
    el.innerHTML=d.recs.map(recCard).join('');
  }
  var wl=$('fWatch');
  if(wl){
    wl.innerHTML=d.watch.length?d.watch.map(function(r){
      return '<span class="f-wchip" data-gate="'+esc(r.gate)+'">'+esc(r.sym)+' <b class="'+(r.z>0?'cr-up':'cr-down')+'">Z '+r.z+'</b> · RSI '+r.rsi+' · '+(r.z>0?'偏空':'偏多')+'</span>';
    }).join(''):'<span class="f-empty-mini">暂无接近触发的候补</span>';
  }
}
function saveFCache(d){
  try{localStorage.setItem(CACHE_KEY,JSON.stringify({ts:d.ts,ok:d.ok,rows:d.rows,fund:d.fund,tmap:d.tmap,cmap:d.cmap}))}catch(e){}
}
function loadFCache(){
  try{
    var c=JSON.parse(localStorage.getItem(CACHE_KEY)||'null');
    if(!c||!c.rows||!c.ts||Date.now()-c.ts>10*60*1000)return null;
    return buildRecs(c);
  }catch(e){return null}
}
function loadFutures(force){
  if(FLOAD)return FLOAD;
  FLOAD=(async function(){
    try{
      fStatus('<span class="cr-dot cr-dot-load"></span>正在拉取 Gate.io 永续合约行情与 15m 历史 K 线…');
      var data=await fetchFutures(function(ok,total){
        fStatus('<span class="cr-dot cr-dot-load"></span>已拉取 '+ok+'/'+total+' 个合约的 1000 根 15m K 线…');
      });
      if(!data.ok)throw new Error('合约行情源暂不可达');
      var res=buildRecs(data);
      FSTATE.data=res;FSTATE.loadedAt=Date.now();
      saveFCache(data);
      renderFutures();
      fStatus('<span class="cr-dot cr-dot-ok"></span>已更新 '+fmtClock(res.ts)+' · '+data.ok+' 个合约 · 胜率由 '+res.bt.n+' 笔逐笔回测实时算出 · 每 60 秒自动刷新','ok');
    }catch(e){
      fStatus('<span class="cr-dot cr-dot-err"></span>刷新失败：'+esc(e&&e.message||'网络错误')+'，'+(FSTATE.data?'当前显示上次结果':'稍后自动重试'),'err');
    }
  })().finally(function(){FLOAD=null});
  return FLOAD;
}
function onFActive(){
  var p=$('panel-crypto');if(!p||p.classList.contains('hidden'))return;
  if(!FSTATE.data&&!FSTATE.triedCache){
    FSTATE.triedCache=true;
    var c=loadFCache();
    if(c){FSTATE.data=c;renderFutures();fStatus('<span class="cr-dot cr-dot-ok"></span>已载入本地缓存 · 正在后台刷新…','ok')}
  }
  if(!FSTATE.data||Date.now()-FSTATE.loadedAt>60*1000)loadFutures();
}
function initFUI(){
  var rf=$('fRefresh');if(rf)rf.onclick=function(){loadFutures(true)};
  window.addEventListener('crypto:unlock',function(){setTimeout(onFActive,80)});
  var p=$('panel-crypto');if(p&&!p.classList.contains('hidden'))setTimeout(onFActive,120);
  setInterval(function(){
    var q=$('panel-crypto');if(!q||q.classList.contains('hidden'))return;
    if(document.visibilityState!=='visible')return;
    if(Date.now()-FSTATE.loadedAt>=60*1000)onFActive();
  },15000);
}
if(typeof module!=='undefined'&&module.exports){
  module.exports={CFG:CFG,FCOINS:FCOINS,rsiSeries:rsiSeries,atrSeries:atrSeries,zAbove:zAbove,
    signalAt:signalAt,backtestRows:backtestRows,backtestAll:backtestAll,buildRecs:buildRecs,fetchFutures:fetchFutures};
  return;
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initFUI);else initFUI();
})();
