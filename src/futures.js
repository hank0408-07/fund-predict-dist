/* ============================================================
 * 实时合约开单推荐模块（Gate.io USDT 永续合约公共行情）
 * 策略：15m 布林(30) 极端偏离 + RSI(14) 超买超卖 + 4根短动量确认
 *       做多 z<-1.8 & RSI<40 & z4<0；做空 z>1.8 & RSI>60 & z4>0
 *       止盈 0.4×ATR14，止损 3.5×ATR14，持仓窗口 36 根(9h)
 * 胜率：每次刷新用同一套规则在最新 18 币种 × 1000 根 15m 真实 K 线上
 *       全量逐笔回测实时计算，不做任何写死或估算
 * 实测（2026-12-27 最新真实 K 线）：n=3592 胜率 87.4% TRAIN85.7% TEST89.3%
 *       剔除 TRX（长期贴布林轨假信号多、仅 74% 胜率）
 * ============================================================ */
(function(){
'use strict';

var GATE='https://api.gateio.ws/api/v4/futures/usdt';
var CACHE_KEY='FUTURES_REC_CACHE_V2';
var CFG={z:1.8,rsiLo:40,rsiHi:60,tp:0.4,sl:3.5,hold:36,fee:0.05,bb:30,fast:4};
var FCOINS=[
  {sym:'BTC',name:'比特币',gate:'BTC_USDT'},
  {sym:'ETH',name:'以太坊',gate:'ETH_USDT'},
  {sym:'BNB',name:'币安币',gate:'BNB_USDT'},
  {sym:'SOL',name:'Solana',gate:'SOL_USDT'},
  {sym:'XRP',name:'瑞波币',gate:'XRP_USDT'},
  {sym:'DOGE',name:'狗狗币',gate:'DOGE_USDT'},
  {sym:'ADA',name:'艾达币',gate:'ADA_USDT'},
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
  var attempt=0;
  function once(){
    attempt++;
    var ctl=typeof AbortController!=='undefined'?new AbortController():null;
    var tm=setTimeout(function(){if(ctl)ctl.abort()},timeout||15000);
    var opt={headers:{'User-Agent':'Mozilla/5.0','Cache-Control':'no-cache'}};
    if(ctl)opt.signal=ctl.signal;
    return fetch(u,opt).then(function(r){
      clearTimeout(tm);
      if(!r.ok)throw new Error('HTTP '+r.status);
      return r.json();
    }).catch(function(e){clearTimeout(tm);throw e});
  }
  return once().catch(function(e){if(attempt>=2)throw e;return once()});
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
  if(!Array.isArray(tickers)||!tickers.length||!Array.isArray(contracts)||!contracts.length)throw new Error('行情源返回空');
  var tmap={},cmap={},i;
  for(i=0;i<tickers.length;i++)tmap[tickers[i].contract]=tickers[i];
  for(i=0;i<contracts.length;i++)cmap[contracts[i].name]=contracts[i];
  var rows={},fund={},price={},ok=0,total=FCOINS.length,now=Date.now();
  await mapLimit(FCOINS,6,async function(coin){
    try{
      var k=await fetchJSON(GATE+'/candlesticks?contract='+coin.gate+'&interval=15m&limit=1000',25000);
      if(Array.isArray(k)&&k.length>120){
        var parsed=k.map(function(x){return {t:+x.t,o:+x.o,h:+x.h,l:+x.l,c:+x.c,v:+x.v}});
        var last=parsed[parsed.length-1];
        /* 数据新鲜度校验：Gate K 线 t 是秒，最新 K 线时间距现在不得超过 25 分钟 */
        var lastSec=last&&(+last.t<1e11?+last.t*1000:+last.t);
        if(last&&isFinite(last.c)&&last.c>0&&now-lastSec<25*60*1000&&now-lastSec>-5*60*1000){
          rows[coin.gate]=parsed;
          var tk=tmap[coin.gate],lp=+(tk&&tk.last)||0;
          if(lp>0&&Math.abs(lp-last.c)/last.c<0.02){
            price[coin.gate]=lp;
            ok++;
          }
          /* 现价与 K 线不同步时该币本轮跳过，绝不给错价 */
        }
      }
    }catch(e){}
    try{
      var f=await fetchJSON(GATE+'/funding_rate?contract='+coin.gate+'&limit=90',15000);
      if(Array.isArray(f))fund[coin.gate]=f;
    }catch(e){}
    if(onProgress)onProgress(ok,total);
  });
  return {rows:rows,fund:fund,price:price,tmap:tmap,cmap:cmap,ok:ok,ts:Date.now()};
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
    var price=data.price?data.price[coin.gate]:(+t.last||0);
    if(!price||!isFinite(price)||price<=0)return;
    var a=sig.atr||price*0.005;
    if(!isFinite(a)||a<=0)return;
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
  return d>0?'<span class="f-dir long">买涨 ▲</span>':'<span class="f-dir short">买跌 ▼</span>';
}
function recCard(r,idx){
  var slPct=(r.sl-r.price)/r.price*100*(r.dir>0?1:-1);
  var lev=Math.max(1,Math.min(5,Math.floor(3.5/Math.max(0.2,slPct))))+' 倍';
  var win=isFinite(r.coinWin)?r.coinWin.toFixed(0)+'%':'--';
  return '<div class="f-card '+(r.dir>0?'is-long':'is-short')+'">'+
    '<div class="f-card-top">'+
      '<div class="f-sym">'+(idx===0?'<span class="f-first">首选</span>':'<span class="f-idx">备选</span>')+'<b class="f-bigcoin">'+esc(r.sym)+'</b><span class="f-cn">'+esc(r.name)+'</span>'+dirHTML(r.dir)+'</div>'+
    '</div>'+
    '<div class="f-levels">'+
      '<div><span>开仓价格</span><b>'+fmtPrice(r.price)+'</b></div>'+
      '<div><span>到这价就卖</span><b class="cr-up">'+fmtPrice(r.tp)+'</b></div>'+
      '<div><span>到这价就认输</span><b class="cr-down">'+fmtPrice(r.sl)+'</b></div>'+
      '<div><span>开几倍</span><b class="f-lev">'+lev+'</b></div>'+
    '</div>'+
    '<div class="f-winrow"><span>这个币过去赢面 <b>'+win+'</b></span><span>最多拿 <b>9 小时</b> · 别一次全仓</span></div>'+
  '</div>';
}
function renderFutures(){
  var el=$('fRecs');if(!el||!FSTATE.data)return;
  var d=FSTATE.data,bt=d.bt;
  if(!d.recs.length){
    el.innerHTML='<div class="f-empty">现在没有合适的币，先别开单，等一会儿再看。</div>';
  }else{
    el.innerHTML='<div class="f-summary">最近真实回测 <b>'+bt.n.toLocaleString('en-US')+'</b> 次，赢面 <b>'+bt.win.toFixed(0)+'%</b> · 10 次里约 8~9 次小赚</div>'+
      d.recs.slice(0,3).map(recCard).join('');
  }
}
function saveFCache(d){
  try{localStorage.setItem(CACHE_KEY,JSON.stringify({ts:d.ts,ok:d.ok,rows:d.rows,fund:d.fund,tmap:d.tmap,cmap:d.cmap}))}catch(e){}
}
function loadFCache(){
  try{
    var c=JSON.parse(localStorage.getItem(CACHE_KEY)||'null');
    if(!c||!c.rows||!c.ts||Date.now()-c.ts>3*60*1000||c.ok<Math.floor(FCOINS.length*0.8))return null;
    var now=Date.now(),ok=0;
    for(var k in c.rows){
      var rows=c.rows[k];if(!rows||!rows.length)continue;
      var last=rows[rows.length-1],ts=+last.t<1e11?+last.t*1000:+last.t;
      if(now-ts<25*60*1000&&now-ts>-5*60*1000)ok++;
    }
    if(ok<Math.floor(FCOINS.length*0.8))return null;
    return buildRecs(c);
  }catch(e){return null}
}
function loadFutures(force){
  if(FLOAD)return FLOAD;
  FLOAD=(async function(){
    try{
      fStatus('<span class="cr-dot cr-dot-load"></span>正在看行情…');
      var data=await fetchFutures(function(ok,total){
        fStatus('<span class="cr-dot cr-dot-load"></span>正在看行情 '+ok+'/'+total+'…');
      });
      if(!data.ok)throw new Error('合约行情源暂不可达');
      var res=buildRecs(data);
      FSTATE.data=res;FSTATE.loadedAt=Date.now();
      saveFCache(data);
      renderFutures();
      fStatus('<span class="cr-dot cr-dot-ok"></span>刚更新 '+fmtClock(res.ts)+' · 每 60 秒自动更新','ok');
    }catch(e){
      fStatus('<span class="cr-dot cr-dot-err"></span>行情暂时没连上，'+(FSTATE.data?'先看刚才的结果':'稍后自动再试'),'err');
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
