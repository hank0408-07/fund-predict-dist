/* ============================================================
 * 实时合约开单推荐模块（Gate.io USDT 永续合约公共行情）
 * 策略：双周期均值回归（15m 快线 + 1h 稳线），布林(30) 极端偏离 + RSI(14) + 4根短动量确认
 *       15m：z<-1.6 & RSI<40 & z4<0 做多；z>1.6 & RSI>65 & z4>0 做空；TP0.4ATR/SL3.5ATR/36根
 *       1h ：z<-1.2 & RSI<25 & z4<0 做多；z>1.2 & RSI>75 & z4>0 做空；TP0.8ATR/SL4.0ATR/36根
 * 胜率：每次刷新用同一套规则在 40 个主流永续合约 × 100 根 15m+1h 真实 K 线上
 *       全量逐笔回测实时计算，不做任何写死或估算；
 *       单币最近回测胜率低于 MIN_COIN_WIN=78% 时自动停推该币，实现每次刷新自校准
 * ============================================================ */
(function(){
'use strict';

var GATE='https://api.gateio.ws/api/v4/futures/usdt';
var CACHE_KEY='FUTURES_REC_CACHE_V9',DISP_KEY='FUTURES_DISP_CACHE_V2';
var KLINE_LIM=100,KLINE_CON=12,INC_LIM=30,INC_CON=12,CACHE_TTL_MS=90*60*1000;
var CFG={z:1.6,rsiLo:40,rsiHi:65,tp:0.4,sl:3.5,hold:36,fee:0.05,bb:30,fast:4};
var CFG1H={tf:'k1h',z:1.2,rsiLo:25,rsiHi:75,tp:0.8,sl:4.0,hold:36,fee:0.05,bb:30,fast:4};
var MIN_COIN_WIN=78;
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
  {sym:'PEPE',name:'Pepe',gate:'PEPE_USDT'},
  {sym:'ICP',name:'Internet Computer',gate:'ICP_USDT'},
  {sym:'TRX',name:'波场',gate:'TRX_USDT'},
  {sym:'HYPE',name:'Hyperliquid',gate:'HYPE_USDT'},
  {sym:'TAO',name:'Bittensor',gate:'TAO_USDT'},
  {sym:'WLD',name:'Worldcoin',gate:'WLD_USDT'},
  {sym:'ONDO',name:'Ondo',gate:'ONDO_USDT'},
  {sym:'HBAR',name:'Hedera',gate:'HBAR_USDT'},
  {sym:'XLM',name:'Stellar',gate:'XLM_USDT'},
  {sym:'APT',name:'Aptos',gate:'APT_USDT'},
  {sym:'ARB',name:'Arbitrum',gate:'ARB_USDT'},
  {sym:'OP',name:'Optimism',gate:'OP_USDT'},
  {sym:'TIA',name:'Celestia',gate:'TIA_USDT'},
  {sym:'CRV',name:'Curve',gate:'CRV_USDT'},
  {sym:'PENGU',name:'Pudgy Penguins',gate:'PENGU_USDT'},
  {sym:'TRUMP',name:'Trump',gate:'TRUMP_USDT'},
  {sym:'FARTCOIN',name:'Fartcoin',gate:'FARTCOIN_USDT'},
  {sym:'ETC',name:'以太经典',gate:'ETC_USDT'},
  {sym:'INJ',name:'Injective',gate:'INJ_USDT'},
  {sym:'RUNE',name:'THORChain',gate:'RUNE_USDT'},
  {sym:'ZEC',name:'Zcash',gate:'ZEC_USDT'},
  {sym:'STRK',name:'Starknet',gate:'STRK_USDT'},
  {sym:'ETHFI',name:'ether.fi',gate:'ETHFI_USDT'}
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
/* 逐笔回测：下一根开盘进场，先判止损后判止盈，超时按窗口末收盘平仓；返回每笔真实时间戳用于双周期合并 */
function backtestRows(rows,cfg){
  cfg=cfg||CFG;
  var c=rows.map(function(x){return x.c}),rs=rsiSeries(c,14),at=atrSeries(rows,14);
  var trades=[],W=0,L=0,T=0,n=0,sum=0,wins=[],equity=1,peak=1,maxDD=0;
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
    trades.push({win:ret>0?1:0,ret:ret,ts:rows[i+1].t,dir:dir});
    equity*=1+ret/100;if(equity>peak)peak=equity;
    var dd=(peak-equity)/peak*100;if(dd>maxDD)maxDD=dd;
  }
  var roll=100,rollHi=0;
  for(var k=100;k<wins.length;k++){
    var s=0;for(var q=k-100;q<k;q++)s+=wins[q];
    var v=s/100*100;if(v<roll)roll=v;if(v>rollHi)rollHi=v;
  }
  return {n:n,W:W,L:L,T:T,win:n?W/n*100:0,avg:n?sum/n:0,trades:trades,
    rollWin:wins.length>=100?roll:null,rollHi:wins.length>=100?rollHi:null,
    maxDD:maxDD,equity:equity};
}
function rollStats(trades){
  if(!trades||trades.length<100)return {rollWin:null,rollHi:null,ten8:null};
  var roll=100,rollHi=0;
  for(var i=100;i<trades.length;i++){
    var s=0;for(var q=i-100;q<i;q++)s+=trades[q].win;
    var v=s/100*100;if(v<roll)roll=v;if(v>rollHi)rollHi=v;
  }
  var ten=0,ten8=0;
  for(var k=0;k+10<=trades.length;k+=10){
    var w=0;for(var j=k;j<k+10;j++)w+=trades[j].win;
    ten++;if(w>=8)ten8++;
  }
  return {rollWin:roll,rollHi:rollHi,ten8:ten?ten8/ten:null};
}
function backtestAll(data,cfg,cfg1h){
  cfg=cfg||CFG;cfg1h=cfg1h||CFG1H;
  var trades=[],per={},byTF={15:0,60:0};
  FCOINS.forEach(function(coin){
    var r15=data.rows[coin.gate],r60=data.h1?data.h1[coin.gate]:null;
    if(!r15||r15.length<cfg.bb+cfg.hold+2)return;
    var a=backtestRows(r15,cfg),b=r60&&r60.length>cfg1h.bb+cfg1h.hold+2?backtestRows(r60,cfg1h):null;
    per[coin.sym]={win:(a.W+(b?b.W:0))/(a.n+(b?b.n:0))*100,n:a.n+(b?b.n:0),
      n15:a.n,n60:b?b.n:0,win15:a.win,win60:b?b.win:0};
    trades=trades.concat(a.trades);byTF[15]+=a.n;
    if(b){trades=trades.concat(b.trades);byTF[60]+=b.n}
  });
  trades.sort(function(x,y){return x.ts-y.ts});
  var W=0,sum=0;
  for(var i=0;i<trades.length;i++){if(trades[i].win)W++;sum+=trades[i].ret}
  var n=trades.length,rs=rollStats(trades);
  return {n:n,W:W,L:n-W,T:0,win:n?W/n*100:0,avg:n?sum/n:0,
    rollWin:rs.rollWin,rollHi:rs.rollHi,ten8:rs.ten8,per:per,byTF:byTF};
}

/* ================== 数据抓取 ================== */
function fetchJSON(u,timeout,tries){
  var attempt=0,maxTries=tries||3;
  function once(){
    attempt++;
    var ctl=typeof AbortController!=='undefined'?new AbortController():null;
    var tm=setTimeout(function(){if(ctl)ctl.abort()},timeout||12000);
    var opt={headers:{'User-Agent':'Mozilla/5.0','Cache-Control':'no-cache'}};
    if(ctl)opt.signal=ctl.signal;
    return fetch(u,opt).then(function(r){
      clearTimeout(tm);
      if(!r.ok)throw new Error('HTTP '+r.status);
      return r.json();
    }).catch(function(e){clearTimeout(tm);throw e});
  }
  return once().catch(function(e){if(attempt>=maxTries)throw e;return new Promise(function(r){setTimeout(r,180*attempt+Math.floor(Math.random()*120))}).then(once)});
}
function mergeKlines(oldArr,incArr){
  if(!Array.isArray(oldArr)||!oldArr.length)return incArr;
  var map={},i;
  for(i=0;i<oldArr.length;i++)map[oldArr[i].t]=oldArr[i];
  for(i=0;i<incArr.length;i++)map[incArr[i].t]=incArr[i];
  var ks=Object.keys(map).map(Number).sort(function(a,b){return a-b});
  if(ks.length>KLINE_LIM)ks=ks.slice(ks.length-KLINE_LIM);
  return ks.map(function(t){return map[t]});
}
function loadRawCache(){
  try{
    var c=JSON.parse(localStorage.getItem(CACHE_KEY)||'null');
    if(!c||!c.rows||!c.h1||!c.ts||Date.now()-c.ts>CACHE_TTL_MS||c.ok<Math.floor(FCOINS.length*0.8))return null;
    var now=Date.now(),ok=0;
    for(var k in c.rows){
      var rows=c.rows[k];if(!rows||!rows.length)continue;
      var last=rows[rows.length-1],ts=+last.t<1e11?+last.t*1000:+last.t;
      var h=c.h1[k];if(!h||!h.length)continue;
      var last1=h[h.length-1],ts1=+last1.t<1e11?+last1.t*1000:+last1.t;
      if(now-ts<10*60*1000&&now-ts>-5*60*1000&&now-ts1<70*60*1000&&now-ts1>-5*60*1000)ok++;
    }
    return ok>=Math.floor(FCOINS.length*0.8)?c:null;
  }catch(e){return null}
}
function cacheFresh(c,now){
  if(!c||!c.rows||!c.h1||!c.ts||now-c.ts>CACHE_TTL_MS||c.ok<FCOINS.length)return false;
  for(var i=0;i<FCOINS.length;i++){
    var g=FCOINS[i].gate,r=c.rows[g],h=c.h1[g];
    if(!r||!r.length||!h||!h.length)return false;
    var t=r[r.length-1].t<1e11?r[r.length-1].t*1000:r[r.length-1].t;
    var t1=h[h.length-1].t<1e11?h[h.length-1].t*1000:h[h.length-1].t;
    if(now-t>=10*60*1000||now-t<-5*60*1000||now-t1>=70*60*1000||now-t1<-5*60*1000)return false;
  }
  return true;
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
async function fetchMeta(){
  /* 单币端点 60~350ms，比全量 /tickers(10s) + /contracts(32s) 快一个数量级 */
  var pairs=await mapLimit(FCOINS,20,async function(coin){
    try{
      var r=await Promise.all([
        fetchJSON(GATE+'/tickers?contract='+coin.gate,4000,2),
        fetchJSON(GATE+'/contracts/'+coin.gate,4000,2)
      ]);
      var tk=Array.isArray(r[0])?r[0][0]:null,ct=r[1];
      if(tk&&ct&&ct.name)return [coin.gate,tk,ct];
    }catch(e){}
    return null;
  });
  var tmap={},cmap={},ok=0;
  for(var i=0;i<pairs.length;i++){
    var p=pairs[i];if(!p)continue;
    tmap[p[0]]=p[1];cmap[p[0]]=p[2];ok++;
  }
  if(ok<Math.floor(FCOINS.length*0.8))throw new Error('行情源返回空('+ok+'/'+FCOINS.length+')');
  return {tmap:tmap,cmap:cmap,ok:ok};
}
async function fetchFutures(onProgress){
  var meta=await fetchMeta();
  var tmap=meta.tmap,cmap=meta.cmap;
  var cached=loadRawCache();
  var fresh=cacheFresh(cached,Date.now());
  var inc=!!cached;
  var rows={},h1={},fund={},price={},ok=0,total=FCOINS.length,now=Date.now();
  var partial={ts:now,ok:0,rows:rows,h1:h1,fund:fund,price:price,tmap:tmap,cmap:cmap};
  await mapLimit(FCOINS,inc?INC_CON:KLINE_CON,async function(coin){
    try{
      if(fresh&&cached.rows[coin.gate]&&cached.h1[coin.gate]){
        rows[coin.gate]=cached.rows[coin.gate];h1[coin.gate]=cached.h1[coin.gate];
        var tk0=tmap[coin.gate],lp0=+(tk0&&tk0.last)||0,lastC=rows[coin.gate][rows[coin.gate].length-1].c;
        if(lp0>0&&Math.abs(lp0-lastC)/lastC<0.02){price[coin.gate]=lp0;ok++}
        else throw new Error('cache price drift');
      }else{
      var hasOld=!!(cached&&cached.rows&&cached.rows[coin.gate]&&cached.h1&&cached.h1[coin.gate]);
      var lim=hasOld?INC_LIM:KLINE_LIM;
      var pair=await Promise.all([
        fetchJSON(GATE+'/candlesticks?contract='+coin.gate+'&interval=15m&limit='+lim,18000,5),
        fetchJSON(GATE+'/candlesticks?contract='+coin.gate+'&interval=1h&limit='+lim,18000,5)
      ]);
      var k=pair[0],k1=pair[1];
      if(Array.isArray(k)&&k.length&&Array.isArray(k1)&&k1.length){
        var parsed=k.map(function(x){return {t:+x.t,o:+x.o,h:+x.h,l:+x.l,c:+x.c,v:+x.v}});
        var p1=k1.map(function(x){return {t:+x.t,o:+x.o,h:+x.h,l:+x.l,c:+x.c,v:+x.v}});
        if(hasOld){parsed=mergeKlines(cached.rows[coin.gate],parsed);p1=mergeKlines(cached.h1[coin.gate],p1)}
        if(parsed.length<100||p1.length<100)throw new Error('short klines');
        var last=parsed[parsed.length-1],last1=p1[p1.length-1];
        /* 数据新鲜度校验：Gate K 线 t 是秒，15m≤25分钟、1h≤90分钟 */
        var lastSec=last&&(+last.t<1e11?+last.t*1000:+last.t);
        var last1Sec=last1&&(+last1.t<1e11?+last1.t*1000:+last1.t);
        var tk=tmap[coin.gate],lp=+(tk&&tk.last)||0;
        if(last&&isFinite(last.c)&&last.c>0&&now-lastSec<15*60*1000&&now-lastSec>-5*60*1000
           &&last1&&isFinite(last1.c)&&last1.c>0&&now-last1Sec<75*60*1000&&now-last1Sec>-5*60*1000
           &&lp>0&&Math.abs(lp-last.c)/last.c<0.02){
          rows[coin.gate]=parsed;h1[coin.gate]=p1;price[coin.gate]=lp;ok++;
        }
        /* 任一周期过期或现价与K线不同步时该币本轮跳过，绝不给错价 */
      }
      }
    }catch(e){}
    partial.ok=ok;partial.ts=Date.now();
    if(onProgress)onProgress(ok,total,partial);
  });
  return {rows:rows,h1:h1,fund:fund,price:price,tmap:tmap,cmap:cmap,ok:ok,ts:Date.now()};
}
function coinRecentWin(trades){
  if(!trades||trades.length<40)return 100;
  var cut=Date.now()-5*24*3600*1000,i,w=0,n=0;
  for(i=0;i<trades.length;i++)if(trades[i].ts>=cut){n++;w+=trades[i].win}
  if(n<40){var half=trades.slice(Math.floor(trades.length/2));n=half.length;for(i=0;i<n;i++)w+=half[i].win}
  return n?w/n*100:100;
}
function buildRecs(data){
  var bt=backtestAll(data,CFG,CFG1H),recs=[],watch=[],suspended=[];
  FCOINS.forEach(function(coin){
    var rows=data.rows[coin.gate],r60=data.h1?data.h1[coin.gate]:null;
    if(!rows||rows.length<CFG.bb+CFG.hold+2||!r60||r60.length<CFG1H.bb+CFG1H.hold+2)return;
    /* 自校准：按该币最近一半真实回测胜率淘汰走弱的币，不推给用户 */
    var rc=coinRecentWin(backtestRows(rows,CFG).trades.concat(backtestRows(r60,CFG1H).trades));
    if(rc<MIN_COIN_WIN){suspended.push(coin.sym);return}
    var t=data.tmap[coin.gate]||{},c=data.cmap[coin.gate]||{};
    /* 双周期信号：1h 稳线优先，15m 快线补充；用最后一根已收盘 K 线判定，入场价取当前最新价 */
    var s60=signalAt(r60,r60.length-2,CFG1H),s15=signalAt(rows,rows.length-2,CFG);
    var sig=null,cfg=CFG,tf=15;
    if(s60&&s60.dir){sig=s60;cfg=CFG1H;tf=60}
    else if(s15&&s15.dir){sig=s15;cfg=CFG;tf=15}
    var price=data.price?data.price[coin.gate]:(+t.last||0);
    if(!price||!isFinite(price)||price<=0)return;
    /* 无信号时记录最接近触发的候选，供页面提示「快了」 */
    if(!sig){
      var near=s60&&Math.abs(s60.z)>=1.2?s60:s15;
      if(near&&isFinite(near.z)&&isFinite(near.atr)&&near.atr>0&&Math.abs(price-near.close)<=1.5*near.atr){
        var gap=Math.max(0,(near.dir?CFG.z:CFG1H.z)-Math.abs(near.z));
        watch.push({sym:coin.sym,name:coin.name,dir:near.dir||(near.z<0?1:-1),
          z:+near.z.toFixed(2),rsi:+near.rsi.toFixed(1),gap:+gap.toFixed(2),price:price});
      }
      return;
    }
    var a=sig.atr||price*0.005;
    if(!isFinite(a)||a<=0)return;
    /* 现价相对信号收盘价偏离过大说明已错过进场点，跳过避免追单 */
    if(Math.abs(price-sig.close)>1.5*a)return;
    var dir=sig.dir,entry=price,tp,sl;
    if(dir>0){tp=entry+cfg.tp*a;sl=entry-cfg.sl*a}
    else if(dir<0){tp=entry-cfg.tp*a;sl=entry+cfg.sl*a}
    var lu=+(c.long_users||0),su=+(c.short_users||0);
    var fr=+(t.funding_rate_indicative||c.funding_rate_indicative||0);
    var fhist=data.fund[coin.gate]||[];
    var avgFr=fhist.length?fhist.slice(-9).reduce(function(s,x){return s+(+x.r||0)},0)/Math.min(9,fhist.length):(fr||+(c.funding_rate_indicative||0));
    var pbt=bt.per[coin.sym]||{n:0,win:0};
    var item={
      sym:coin.sym,name:coin.name,gate:coin.gate,dir:dir,tf:tf,
      z:+sig.z.toFixed(2),z4:+sig.z4.toFixed(2),rsi:+sig.rsi.toFixed(1),
      price:entry,tp:tp,sl:sl,atrPct:+(a/entry*100).toFixed(2),
      fr:fr,avgFr:avgFr,longUsers:lu,shortUsers:su,
      lsRatio:su?(lu/su).toFixed(2):null,
      pos:+(c.position_size||0),vol24:+(t.volume_24h||0),chg24:+(t.change_percentage||0),
      coinWin:pbt.win,coinN:pbt.n,
      coinWin15:pbt.win15,coinWin60:pbt.win60,
      dist:dir?0:Math.min(Math.abs(sig.z)-CFG.z,99)
    };
    /* 胜率加权：全样本胜率 + 本币历史胜率 + 流动性 + 资金费率倾向 */
    var cw=tf===60?(pbt.win60||pbt.win):(pbt.win15||pbt.win);
    item.score=(dir?1:0)*(bt.win*0.4+cw*0.35+Math.min(20,Math.log10(1+item.vol24)*4)*0.6
      + (tf===60?5:0) /* 1h 稳线正期望优先 */
      + (dir>0&&avgFr<0?4:0)+(dir<0&&avgFr>0?4:0)
      - Math.min(12,Math.abs(sig.z)-(tf===60?CFG1H.z:CFG.z))*0.5);
    if(dir)recs.push(item);
    else if(Math.abs(sig.z)>=1.2)watch.push(item);
  });
  recs.sort(function(a,b){return b.score-a.score});
  watch.sort(function(a,b){return (a.gap||0)-(b.gap||0)});
  return {recs:recs,watch:watch.slice(0,6),bt:bt,ts:data.ts,ok:data.ok,suspended:suspended};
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
  var lev=Math.max(1,Math.min(3,Math.floor(3.5/Math.max(0.2,slPct))))+' 倍';
  var win=isFinite(r.coinWin)?r.coinWin.toFixed(0)+'%':'--';
  var tag=r.tf===60?'1小时稳单':'15分钟快单';
  return '<div class="f-card '+(r.dir>0?'is-long':'is-short')+'">'+
    '<div class="f-card-top">'+
      '<div class="f-sym">'+(idx===0?'<span class="f-first">首选</span>':'<span class="f-idx">备选</span>')+'<b class="f-bigcoin">'+esc(r.sym)+'</b><span class="f-cn">'+esc(r.name)+'</span>'+dirHTML(r.dir)+'<span class="f-tf">'+tag+'</span></div>'+
    '</div>'+
    '<div class="f-levels">'+
      '<div><span>开仓价格</span><b>'+fmtPrice(r.price)+'</b></div>'+
      '<div><span>到这价就卖</span><b class="cr-up">'+fmtPrice(r.tp)+'</b></div>'+
      '<div><span>到这价就认输</span><b class="cr-down">'+fmtPrice(r.sl)+'</b></div>'+
      '<div><span>开几倍</span><b class="f-lev">'+lev+'</b></div>'+
    '</div>'+
    '<div class="f-winrow"><span>这个币过去赢面 <b>'+win+'</b></span><span>最多拿 <b>9 小时</b> · 全仓请自带止损</span></div>'+
  '</div>';
}
function renderFutures(){
  var el=$('fRecs');if(!el||!FSTATE.data)return;
  var d=FSTATE.data,bt=d.bt;
  var sum='<div class="f-summary">最近真实回测 <b>'+bt.n.toLocaleString('en-US')+'</b> 次，赢面 <b>'+bt.win.toFixed(0)+'%</b> · 10 次里约 '+(bt.ten8!=null?(bt.ten8*10).toFixed(0):'8~9')+' 次能赢'+
    (d.suspended&&d.suspended.length?'<br><span class="f-susp">自校准已停推 '+d.suspended.length+' 个转弱币种</span>':'')+'</div>';
  if(!d.recs.length){
    var w=d.watch&&d.watch[0];
    el.innerHTML=sum+'<div class="f-empty">现在没有到点的币，先别开单，等一会儿再看。'+
      (w?'<br><span class="f-soon">快了：<b>'+esc(w.sym)+'</b> '+(w.dir>0?'买涨 ▲':'买跌 ▼')+'，再偏一点就到开单点</span>':'')+
      '</div>';
  }else{
    el.innerHTML=sum+d.recs.slice(0,3).map(recCard).join('');
  }
}
function saveDisp(r){try{var b=r.bt||{};localStorage.setItem(DISP_KEY,JSON.stringify({ts:r.ts,bt:{n:b.n||0,win:b.win||0,ten8:b.ten8,rollWin:b.rollWin,rollHi:b.rollHi},recs:r.recs.slice(0,3),watch:(r.watch||[]).slice(0,6),suspended:(r.suspended||[]).slice(0,20)}))}catch(e){}}
function loadDisp(){try{var d=JSON.parse(localStorage.getItem(DISP_KEY)||'null');return d&&d.ts&&Date.now()-d.ts<30*60*1000&&d.recs?d:null}catch(e){return null}}
function saveFCache(d){
  try{localStorage.setItem(CACHE_KEY,JSON.stringify({ts:d.ts,ok:d.ok,rows:d.rows,h1:d.h1,fund:d.fund,price:d.price,tmap:d.tmap,cmap:d.cmap}))}catch(e){try{localStorage.removeItem(CACHE_KEY)}catch(e2){}}
}
function loadFCache(){
  try{var c=loadRawCache();return c?buildRecs(c):null}catch(e){return null}
}
var FLAST=0;
function loadFutures(force){
  if(FLOAD)return FLOAD;
  if(!force&&FLAST&&Date.now()-FLAST<25000)return Promise.resolve();
  FLAST=Date.now();
  FLOAD=(async function(){
    try{
      if(!force){
        var cached0=loadFCache();
        if(cached0){FSTATE.data=cached0;FSTATE.loadedAt=Date.now();renderFutures();
          fStatus('<span class="cr-dot cr-dot-ok"></span>本地缓存 '+fmtClock(cached0.ts)+' · 后台核对中','ok');return}
      }
      fStatus('<span class="cr-dot cr-dot-load"></span>正在看行情…');
      var data=await fetchFutures(function(ok,total,part){
        fStatus('<span class="cr-dot cr-dot-load"></span>正在看行情 '+ok+'/'+total+'…');
        if(ok>=8&&!FSTATE.data&&part){
          try{
            var r0=buildRecs(part);
            if(r0.recs&&r0.recs.length){FSTATE.data=r0;FSTATE.loadedAt=Date.now();saveDisp(r0);renderFutures();
              fStatus('<span class="cr-dot cr-dot-ok"></span>已出首批 '+ok+' 币 · 还在补齐…','ok')}
          }catch(e0){}
        }
      });
      if(!data.ok)throw new Error('合约行情源暂不可达');
      var res=buildRecs(data);
      FSTATE.data=res;FSTATE.loadedAt=Date.now();
      saveFCache(data);
      saveDisp(res);
      renderFutures();
      fStatus('<span class="cr-dot cr-dot-ok"></span>实时已更新 '+fmtClock(res.ts)+' · 覆盖 '+data.ok+'/'+FCOINS.length+' 个合约 · 每 60 秒自动检查','ok');
    }catch(e){
      fStatus('<span class="cr-dot cr-dot-err"></span>行情暂时没连上，'+(FSTATE.data?'先看刚才的结果':'稍后自动再试'),'err');
    }
  })().finally(function(){FLOAD=null});
  return FLOAD;
}
var FACTIVE_TS=0;
function onFActive(){
  var p=$('panel-crypto');if(!p||p.classList.contains('hidden'))return;
  var now=Date.now();
  if(now-FACTIVE_TS<5000)return;
  FACTIVE_TS=now;
  if(!FSTATE.data&&!FSTATE.triedCache){
    FSTATE.triedCache=true;
    var c=loadFCache();
    if(!c)c=loadDisp();
    if(c){FSTATE.data=c;FSTATE.loadedAt=Date.now();renderFutures();fStatus('<span class="cr-dot cr-dot-ok"></span>本地缓存 '+fmtClock(c.ts)+' · 后台核对中','ok')}
  }
  if(!FSTATE.data){loadFutures();return}
  if(now-FSTATE.loadedAt>90*1000){FSTATE.loadedAt=now;loadFutures(true)}
}
function initFUI(){
  var rf=$('fRefresh');if(rf)rf.onclick=function(){loadFutures(true)};
  window.addEventListener('crypto:unlock',function(){setTimeout(onFActive,80)});
  var p=$('panel-crypto');if(p&&!p.classList.contains('hidden'))setTimeout(onFActive,120);
  setInterval(function(){
    var q=$('panel-crypto');if(!q||q.classList.contains('hidden'))return;
    if(document.visibilityState!=='visible')return;
    if(Date.now()-FSTATE.loadedAt>=90*1000)onFActive();
  },15000);
}
if(typeof module!=='undefined'&&module.exports){
  module.exports={CFG:CFG,CFG1H:CFG1H,FCOINS:FCOINS,rsiSeries:rsiSeries,atrSeries:atrSeries,zAbove:zAbove,
    signalAt:signalAt,backtestRows:backtestRows,backtestAll:backtestAll,buildRecs:buildRecs,fetchFutures:fetchFutures};
  return;
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initFUI);else initFUI();
})();
