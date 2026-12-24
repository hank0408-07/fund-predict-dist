/* ============================================================
 * 虚拟货币预测分析板块（纯前端模块，无后端依赖）
 * 数据源：Binance 公共行情 data-api.binance.vision（主）
 *         Gate.io 公共行情 api.gateio.ws（备用）
 * 模型：趋势 × 动量 × MACD / RSI / KDJ / BOLL × 量能 规则打分
 * 仅供研究参考，不构成投资建议
 * ============================================================ */
(function(){
'use strict';

var BINANCE='https://data-api.binance.vision/api/v3';
var GATE='https://api.gateio.ws/api/v4';
var CACHE_KEY='CRYPTO_PRED_CACHE_V1';
var TIMEOUT=30000;
var COINS=[
  {sym:'BTC',name:'比特币',pair:'BTCUSDT',gate:'BTC_USDT'},
  {sym:'ETH',name:'以太坊',pair:'ETHUSDT',gate:'ETH_USDT'},
  {sym:'BNB',name:'币安币',pair:'BNBUSDT',gate:'BNB_USDT'},
  {sym:'SOL',name:'Solana',pair:'SOLUSDT',gate:'SOL_USDT'},
  {sym:'XRP',name:'瑞波币',pair:'XRPUSDT',gate:'XRP_USDT'},
  {sym:'DOGE',name:'狗狗币',pair:'DOGEUSDT',gate:'DOGE_USDT'},
  {sym:'ADA',name:'艾达币',pair:'ADAUSDT',gate:'ADA_USDT'},
  {sym:'TRX',name:'波场',pair:'TRXUSDT',gate:'TRX_USDT'},
  {sym:'AVAX',name:'雪崩',pair:'AVAXUSDT',gate:'AVAX_USDT'},
  {sym:'LINK',name:'Chainlink',pair:'LINKUSDT',gate:'LINK_USDT'},
  {sym:'DOT',name:'波卡',pair:'DOTUSDT',gate:'DOT_USDT'},
  {sym:'LTC',name:'莱特币',pair:'LTCUSDT',gate:'LTC_USDT'},
  {sym:'BCH',name:'比特现金',pair:'BCHUSDT',gate:'BCH_USDT'},
  {sym:'SHIB',name:'柴犬币',pair:'SHIBUSDT',gate:'SHIB_USDT'},
  {sym:'SUI',name:'Sui',pair:'SUIUSDT',gate:'SUI_USDT'},
  {sym:'TON',name:'Toncoin',pair:'TONUSDT',gate:'TON_USDT'},
  {sym:'UNI',name:'Uniswap',pair:'UNIUSDT',gate:'UNI_USDT'},
  {sym:'AAVE',name:'Aave',pair:'AAVEUSDT',gate:'AAVE_USDT'},
  {sym:'NEAR',name:'NEAR',pair:'NEARUSDT',gate:'NEAR_USDT'},
  {sym:'PEPE',name:'Pepe',pair:'PEPEUSDT',gate:'PEPE_USDT'}
];

/* ================== 基础工具 ================== */
function $(id){return document.getElementById(id)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function clamp(v,a,b){return v<a?a:v>b?b:v}
function avg(a){if(!a.length)return 0;var s=0;for(var i=0;i<a.length;i++)s+=a[i];return s/a.length}
function sma(arr,n){if(!arr||arr.length<n)return null;var s=0;for(var i=arr.length-n;i<arr.length;i++)s+=arr[i];return s/n}
function emaSeries(arr,n){var k=2/(n+1),out=[],e=arr[0];out[0]=e;for(var i=1;i<arr.length;i++){e=arr[i]*k+e*(1-k);out[i]=e}return out}
function maSeries(arr,n){var out=new Array(arr.length).fill(null),sum=0;for(var i=0;i<arr.length;i++){sum+=arr[i];if(i>=n)sum-=arr[i-n];if(i>=n-1)out[i]=sum/n}return out}

/* ================== 技术指标 ================== */
function rsi(closes,n){
  if(closes.length<=n)return 50;
  var g=0,l=0,i,d;
  for(i=1;i<=n;i++){d=closes[i]-closes[i-1];if(d>=0)g+=d;else l-=d}
  var ag=g/n,al=l/n;
  for(i=n+1;i<closes.length;i++){d=closes[i]-closes[i-1];ag=(ag*(n-1)+(d>0?d:0))/n;al=(al*(n-1)+(d<0?-d:0))/n}
  if(al===0)return 100;
  return 100-100/(1+ag/al);
}
function macdCalc(closes){
  var e12=emaSeries(closes,12),e26=emaSeries(closes,26);
  var dif=closes.map(function(_,i){return e12[i]-e26[i]});
  var dea=emaSeries(dif,9);
  var last=closes.length-1;
  return {dif:dif[last],dea:dea[last],hist:(dif[last]-dea[last])*2,prevHist:(dif[last-1]-dea[last-1])*2};
}
function kdjCalc(rows){
  var K=50,D=50,J=50,pK=50,pD=50;
  for(var i=8;i<rows.length;i++){
    var hh=-Infinity,ll=Infinity;
    for(var j=i-8;j<=i;j++){if(rows[j].h>hh)hh=rows[j].h;if(rows[j].l<ll)ll=rows[j].l}
    var rsv=hh>ll?(rows[i].c-ll)/(hh-ll)*100:50;
    pK=K;K=2/3*K+rsv/3;D=2/3*D+K/3;J=3*K-2*D;
  }
  return {k:K,d:D,j:J,prevK:pK,prevD:pD};
}
function bollCalc(closes,n,k){
  if(closes.length<n)return {mid:null,upper:null,lower:null,pctB:0.5};
  var arr=closes.slice(-n),mid=avg(arr);
  var vr=avg(arr.map(function(x){return (x-mid)*(x-mid)}));
  var sd=Math.sqrt(vr),upper=mid+k*sd,lower=mid-k*sd,last=closes[closes.length-1];
  var pctB=upper>lower?(last-lower)/(upper-lower):0.5;
  return {mid:mid,upper:upper,lower:lower,pctB:pctB};
}
function atrPctCalc(rows,n){
  if(rows.length<n+1)return 0;
  var trs=[];
  for(var i=1;i<rows.length;i++){
    var r=rows[i],p=rows[i-1].c;
    trs.push(Math.max(r.h-r.l,Math.abs(r.h-p),Math.abs(r.l-p)));
  }
  var a=avg(trs.slice(0,n));
  for(i=n;i<trs.length;i++)a=(a*(n-1)+trs[i])/n;
  return a/rows[rows.length-1].c*100;
}

/* ================== 预测模型（纯规则打分） ================== */
function analyzeCoin(c,rows){
  var n=rows.length;
  var closes=rows.map(function(r){return r.c});
  var highs=rows.map(function(r){return r.h});
  var lows=rows.map(function(r){return r.l});
  var vols=rows.map(function(r){return r.v});
  var price=closes[n-1];
  var chg24=(price/closes[n-2]-1)*100;
  var chg7=n>7?(price/closes[n-8]-1)*100:0;
  var chg30=n>30?(price/closes[n-31]-1)*100:chg7;
  var ma5=sma(closes,5),ma10=sma(closes,10),ma20=sma(closes,20),ma30=sma(closes,30),ma60=sma(closes,60);
  var rsi14=rsi(closes,14);
  var macd=macdCalc(closes),kd=kdjCalc(rows),bb=bollCalc(closes,20,2),atr=atrPctCalc(rows,14);
  var v5=avg(vols.slice(-5)),v20=avg(vols.slice(-25,-5));
  var volRatio=v20>0?v5/v20:1;
  var streak=0;for(var i=n-1;i>0;i--){if(closes[i]>closes[i-1])streak++;else break}
  var dev20=ma20?(price/ma20-1)*100:0;
  var high90=Math.max.apply(null,highs.slice(-90));
  var low20=Math.min.apply(null,lows.slice(-20));
  var high20=Math.max.apply(null,highs.slice(-20));
  var dd=high90>0?(price/high90-1)*100:0;

  /* ---- 8 个因子，各映射到 -1 ~ 1 ---- */
  var f1=clamp(dev20/8,-1,1);
  var f2=(ma20&&ma60)?clamp((ma20/ma60-1)/0.12,-1,1):f1;
  var hp=macd.hist/price*100,php=macd.prevHist/price*100;
  var f3=clamp(hp/1.2,-1,1)*0.7+clamp((hp-php)/0.35,-1,1)*0.3;
  var f4=clamp((rsi14-50)/22,-1,1);
  if(rsi14>70){var pen=clamp((rsi14-70)/15,0,1);f4=f4*(1-pen*0.75)-pen*0.5}
  else if(rsi14<30){var rec=clamp((30-rsi14)/15,0,1);f4=f4*(1-rec*0.5)+rec*0.4}
  var f5;
  if(kd.j>100)f5=-clamp((kd.j-100)/30,0,1);
  else if(kd.j<0)f5=clamp(-kd.j/25,0,1);
  else f5=clamp((kd.j-50)/40,-1,1);
  var pb=bb.pctB,f6;
  if(pb>1)f6=-clamp((pb-1)*2.5,0,1);
  else if(pb<0)f6=clamp(-pb*2.5,0,1);
  else f6=clamp((pb-0.5)*1.4,-1,1);
  var f7=clamp(chg7/12,-1,1)-clamp((chg7-25)/25,0,0.6);f7=clamp(f7,-1,1);
  var f8=clamp((volRatio-1)*0.9,-1,1)*(chg7>=0?1:-1);
  var score=f1*0.20+f2*0.18+f3*0.16+f4*0.12+f5*0.08+f6*0.08+f7*0.10+f8*0.08;
  var prob=Math.round(clamp(100/(1+Math.exp(-score*3.0)),8,92));

  /* ---- 回调风险 0 ~ 100 ---- */
  var risk=Math.max(0,chg7)*1.1+streak*2.2+Math.max(0,dev20)*1.6+Math.max(0,rsi14-65)*1.2+Math.max(0,bb.pctB-0.9)*30;
  risk=Math.round(clamp(risk,0,100));
  var riskLevel=risk>=45?'high':risk>=25?'mid':'low';

  /* ---- 结论标签 ---- */
  var advice,aCls;
  if(prob>=62&&riskLevel!=='high'){advice='看涨';aCls='up'}
  else if(prob>=55){advice=riskLevel==='high'?'看涨·防回调':'偏多';aCls='up'}
  else if(prob>=45){advice='震荡观望';aCls='flat'}
  else if(prob>=38){advice='偏空';aCls='down'}
  else{advice='看跌';aCls='down'}

  /* ---- 生成依据文本 ---- */
  var rs=[];
  if(ma20){
    if(price>=ma20)rs.push('价格站上 MA20（+'+dev20.toFixed(1)+'%），'+(ma60&&ma20>ma60?'短期偏多且 MA20 在 MA60 上方，中期趋势向上':'短期转强，但 MA20 仍在 MA60 下方，中期仍受压'));
    else rs.push('价格位于 MA20 下方（'+dev20.toFixed(1)+'%），短期趋势偏弱');
  }
  rs.push('MACD：DIF '+(macd.dif>=macd.dea?'在 DEA 上方（金叉状态）':'在 DEA 下方（死叉状态）')+'，柱体'+(hp>php?'放大':'收窄'));
  rs.push('RSI(14) = '+rsi14.toFixed(1)+'，'+(rsi14>=70?'进入超买区，追高风险大':rsi14<=30?'进入超卖区，存在反弹修复需求':rsi14>=55?'中性偏强':rsi14<=45?'中性偏弱':'中性'));
  rs.push('量能：近5日均量 / 前20日均量 = '+volRatio.toFixed(2)+'（'+(volRatio>1.2?'明显放量':volRatio<0.8?'缩量':'量能平稳')+'），ATR 日波幅 '+atr.toFixed(2)+'%');
  rs.push('近7日 '+(chg7>=0?'+':'')+chg7.toFixed(1)+'%，连涨 '+streak+' 天，距90日高点 '+dd.toFixed(1)+'% → 回调风险'+({high:'高',mid:'中',low:'低'})[riskLevel]);

  return {sym:c.sym,name:c.name,price:price,chg24:chg24,chg7:chg7,chg30:chg30,
    ma5:ma5,ma10:ma10,ma20:ma20,ma30:ma30,ma60:ma60,rsi14:rsi14,macd:macd,kdj:kd,bb:bb,atrPct:atr,volRatio:volRatio,
    streak:streak,dev20:dev20,dd:dd,high90:high90,low20:low20,high20:high20,
    risk:risk,riskLevel:riskLevel,prob:prob,advice:advice,aCls:aCls,
    spark:closes.slice(-30),rows:rows,reasons:rs};
}

function marketSentiment(ms){
  var up=0,above=0,sr=0,sp=0;
  ms.forEach(function(m){if(m.chg24>0)up++;if(m.ma20&&m.price>m.ma20)above++;sr+=m.rsi14;sp+=m.prob});
  var n=ms.length||1;
  var breadth=up/n*100,abovePct=above/n*100,avgRsi=sr/n,avgProb=sp/n;
  var val=Math.round(clamp(breadth*0.30+abovePct*0.25+avgRsi*0.20+avgProb*0.25,0,100));
  var label=val<20?'极度恐慌':val<40?'恐慌':val<60?'中性':val<80?'贪婪':'极度贪婪';
  return {val:val,label:label,up:up,total:ms.length,avgProb:Math.round(avgProb),avgRsi:avgRsi};
}

/* ================== 行情拉取 ================== */
function fetchJSON(url,timeout){
  var ctl=new AbortController();
  var tm=setTimeout(function(){ctl.abort()},timeout||TIMEOUT);
  return fetch(url,{signal:ctl.signal,cache:'no-store'}).then(function(r){
    if(!r.ok)throw new Error('HTTP '+r.status);
    return r.json();
  }).finally(function(){clearTimeout(tm)});
}
function fetchBinance(c){
  return fetchJSON(BINANCE+'/klines?symbol='+c.pair+'&interval=1d&limit=120').then(function(j){
    if(!Array.isArray(j)||j.length<60)throw new Error('bad klines');
    return j.map(function(k){return {t:k[0],o:+k[1],h:+k[2],l:+k[3],c:+k[4],v:+k[5]}});
  });
}
function fetchGate(c){
  return fetchJSON(GATE+'/spot/candlesticks?currency_pair='+c.gate+'&interval=1d&limit=120').then(function(j){
    if(!Array.isArray(j)||j.length<60)throw new Error('bad candles');
    return j.map(function(k){return {t:+k[0]*1000,o:+k[5],h:+k[3],l:+k[4],c:+k[2],v:+k[6]}}).sort(function(a,b){return a.t-b.t});
  });
}
async function fetchAll(onProgress){
  var out=new Array(COINS.length).fill(null),done=0,binanceOk=0,gateOk=0,cursor=0,bFail=0,bOk=0,skipBinance=false;
  async function worker(){
    while(cursor<COINS.length){
      var i=cursor++,c=COINS[i],rows=null,src='';
      if(!skipBinance){
        try{rows=await fetchBinance(c);src='binance';binanceOk++;bOk++}
        catch(e){bFail++;if(bFail>=3&&bOk===0)skipBinance=true}
      }
      if(!rows){
        try{rows=await fetchGate(c);src='gate';gateOk++}catch(e2){}
      }
      if(rows&&rows.length>=60)out[i]={coin:c,rows:rows,src:src};
      done++;if(onProgress)onProgress(done,COINS.length);
    }
  }
  var ws=[];for(var w=0;w<8;w++)ws.push(worker());
  await Promise.all(ws);
  return {list:out.filter(Boolean),binanceOk:binanceOk,gateOk:gateOk};
}

/* node 环境导出纯函数用于自测 */
if(typeof module!=='undefined'&&module.exports){
  module.exports={analyzeCoin:analyzeCoin,marketSentiment:marketSentiment,COINS:COINS,fetchAll:fetchAll,fetchBinance:fetchBinance,fetchGate:fetchGate};
  return;
}

/* ================== 浏览器端 UI ================== */
var state={models:[],sort:'prob',loadedAt:0,source:'',cacheTried:false};
var loadingPromise=null;

function fmtPrice(v){
  if(v==null||!isFinite(v))return '--';
  if(v>=1000)return '$'+v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  if(v>=1)return '$'+v.toFixed(v>=100?2:v>=10?3:4);
  if(v>=0.01)return '$'+v.toFixed(4);
  return '$'+v.toPrecision(4);
}
function fmtAxis(v){
  if(v>=1000)return v.toLocaleString('en-US',{maximumFractionDigits:0});
  if(v>=10)return v.toFixed(2);
  if(v>=1)return v.toFixed(3);
  return v.toPrecision(2);
}
function pctStr(v){return (v>=0?'+':'')+Number(v).toFixed(2)+'%'}
function pad2(n){return n<10?'0'+n:''+n}
function fmtClock(ts){var d=new Date(ts);return pad2(d.getHours())+':'+pad2(d.getMinutes())+':'+pad2(d.getSeconds())}
function probColor(p){return p>=70?'#ff5e7e':p>=60?'#ffa45c':p>=50?'#f0d264':p>=40?'#9bb0d8':'#4dd4ac'}

/* ---- 本地缓存（先显后刷） ---- */
function saveCache(models){
  try{
    var coins=models.map(function(m){return {s:m.sym,r:m.rows.map(function(r){return [r.t,r.o,r.h,r.l,r.c,r.v]})}});
    localStorage.setItem(CACHE_KEY,JSON.stringify({ts:Date.now(),coins:coins}));
  }catch(e){}
}
function loadCache(){
  try{
    var c=JSON.parse(localStorage.getItem(CACHE_KEY)||'null');
    if(!c||!c.coins||!c.coins.length)return null;
    var defs={};COINS.forEach(function(x){defs[x.sym]=x});
    var models=[];
    c.coins.forEach(function(x){
      var d=defs[x.s];if(!d||!x.r||x.r.length<60)return;
      var rows=x.r.map(function(a){return {t:a[0],o:a[1],h:a[2],l:a[3],c:a[4],v:a[5]}});
      models.push(analyzeCoin(d,rows));
    });
    if(!models.length)return null;
    return {ts:c.ts,models:models};
  }catch(e){return null}
}

/* ---- 小走势图 ---- */
function drawSpark(cv,arr){
  if(!cv||!arr||arr.length<2)return;
  var w=cv.width,h=cv.height,ctx=cv.getContext('2d');
  ctx.clearRect(0,0,w,h);
  var min=Math.min.apply(null,arr),max=Math.max.apply(null,arr),rg=(max-min)||max*0.01||1;
  var X=function(i){return 2+i*(w-4)/(arr.length-1)};
  var Y=function(v){return h-3-(v-min)/rg*(h-6)};
  var up=arr[arr.length-1]>=arr[0];
  var col=up?'#ff5e7e':'#4dd4ac';
  ctx.beginPath();
  arr.forEach(function(v,i){i?ctx.lineTo(X(i),Y(v)):ctx.moveTo(X(i),Y(v))});
  ctx.lineTo(X(arr.length-1),h);ctx.lineTo(X(0),h);ctx.closePath();
  var g=ctx.createLinearGradient(0,0,0,h);
  g.addColorStop(0,up?'rgba(255,94,126,.30)':'rgba(77,212,172,.30)');
  g.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=g;ctx.fill();
  ctx.beginPath();
  arr.forEach(function(v,i){i?ctx.lineTo(X(i),Y(v)):ctx.moveTo(X(i),Y(v))});
  ctx.strokeStyle=col;ctx.lineWidth=1.5;ctx.stroke();
}

/* ---- 大 K 线图 ---- */
function drawKline(cv,m){
  if(!cv||!m)return;
  var ctx=cv.getContext('2d'),W=cv.width,H=cv.height;
  ctx.clearRect(0,0,W,H);
  var all=m.rows,N=Math.min(70,all.length),start=all.length-N,rows=all.slice(start);
  var closesAll=all.map(function(r){return r.c});
  var ma20All=maSeries(closesAll,20),ma60All=maSeries(closesAll,60);
  var padL=8,padR=58,padT=12,padB=20,volH=42;
  var plotW=W-padL-padR,priceTop=padT,priceBot=H-padB-volH-8,volTop=priceBot+8,volBot=H-padB;
  var hi=-Infinity,lo=Infinity,i;
  for(i=0;i<N;i++){
    if(rows[i].h>hi)hi=rows[i].h;
    if(rows[i].l<lo)lo=rows[i].l;
    var a=ma20All[start+i],b=ma60All[start+i];
    if(a){if(a>hi)hi=a;if(a<lo)lo=a}
    if(b){if(b>hi)hi=b;if(b<lo)lo=b}
  }
  var rg=(hi-lo)||hi*0.05||1;hi+=rg*0.04;lo-=rg*0.04;
  var X=function(i){return padL+(i+0.5)*plotW/N};
  var Y=function(p){return priceBot-(p-lo)/(hi-lo)*(priceBot-priceTop)};
  var bw=Math.max(2,plotW/N*0.62);
  ctx.font='10px Inter, sans-serif';ctx.textBaseline='middle';
  for(i=0;i<=4;i++){
    var y=priceTop+(priceBot-priceTop)*i/4,p=hi-(hi-lo)*i/4;
    ctx.strokeStyle='rgba(255,255,255,.06)';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(padL,y);ctx.lineTo(W-padR,y);ctx.stroke();
    ctx.fillStyle='#8992ae';ctx.textAlign='left';ctx.fillText(fmtAxis(p),W-padR+4,y);
  }
  var vmax=0;rows.forEach(function(r){if(r.v>vmax)vmax=r.v});
  rows.forEach(function(r,i){
    var up=r.c>=r.o,col=up?'#ff5e7e':'#4dd4ac',x=X(i);
    ctx.fillStyle=up?'rgba(255,94,126,.38)':'rgba(77,212,172,.38)';
    var vh=(r.v/(vmax||1))*(volBot-volTop);
    ctx.fillRect(x-bw/2,volBot-vh,bw,vh);
    ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(x,Y(r.h));ctx.lineTo(x,Y(r.l));ctx.stroke();
    var yo=Y(r.o),yc=Y(r.c),top=Math.min(yo,yc),bh=Math.max(1,Math.abs(yc-yo));
    ctx.fillRect(x-bw/2,top,bw,bh);
  });
  function line(series,color){
    ctx.beginPath();var started=false;
    for(var k=0;k<N;k++){
      var v=series[start+k];if(!v){started=false;continue}
      var x=X(k),y=Y(v);if(!started){ctx.moveTo(x,y);started=true}else ctx.lineTo(x,y);
    }
    ctx.strokeStyle=color;ctx.lineWidth=1.2;ctx.stroke();
  }
  line(ma20All,'#f0b429');line(ma60All,'#7c93ff');
  ctx.fillStyle='#6f7896';ctx.textAlign='center';ctx.textBaseline='alphabetic';
  for(i=0;i<N;i+=12){var d=new Date(rows[i].t);ctx.fillText((d.getMonth()+1)+'/'+d.getDate(),X(i),H-6)}
  ctx.textAlign='left';ctx.textBaseline='middle';
  ctx.fillStyle='#f0b429';ctx.fillText('MA20',padL+2,priceTop+6);
  ctx.fillStyle='#7c93ff';ctx.fillText('MA60',padL+42,priceTop+6);
}

/* ---- 顶部统计 + 情绪 ---- */
function renderSummary(){
  var ms=state.models;if(!ms.length)return;
  var up=0,down=0,warn=0,sp=0;
  ms.forEach(function(m){if(m.prob>=60)up++;if(m.prob<=40)down++;if(m.riskLevel==='high')warn++;sp+=m.prob});
  $('crUp').textContent=up;$('crDown').textContent=down;$('crWarn').textContent=warn;$('crAvg').textContent=Math.round(sp/ms.length)+'%';
  var st=marketSentiment(ms);
  $('crEmoVal').textContent=st.label+' · '+st.val;
  $('crEmoFill').style.width=Math.max(4,st.val)+'%';
}

/* ---- 列表 ---- */
function sortedModels(){
  var a=state.models.slice();
  if(state.sort==='prob')a.sort(function(x,y){return y.prob-x.prob});
  else if(state.sort==='chg24')a.sort(function(x,y){return y.chg24-x.chg24});
  else if(state.sort==='chg7')a.sort(function(x,y){return y.chg7-x.chg7});
  else if(state.sort==='risk')a.sort(function(x,y){return y.risk-x.risk});
  return a;
}
function renderList(){
  var el=$('crList');if(!el)return;
  var arr=sortedModels();
  if(!arr.length){el.innerHTML='<div class="cr-empty">暂无行情数据</div>';return}
  var h='';
  arr.forEach(function(m,i){
    var riskTxt=m.riskLevel==='high'?'<span class="cr-risk-hi">大回调预警</span>':m.riskLevel==='mid'?'<span class="cr-risk-mid">回调风险中等</span>':'';
    h+='<div class="cr-item" data-sym="'+esc(m.sym)+'">'+
      '<div class="cr-rank">'+(i+1)+'</div>'+
      '<div class="cr-main">'+
        '<div class="cr-name">'+esc(m.sym)+'<span class="cr-cn">'+esc(m.name)+'</span><span class="cr-tag cr-tag-'+m.aCls+'">'+esc(m.advice)+'</span></div>'+
        '<div class="cr-sub">'+fmtPrice(m.price)+' · 24h <b class="'+(m.chg24>=0?'cr-up':'cr-down')+'">'+pctStr(m.chg24)+'</b> · 7d <b class="'+(m.chg7>=0?'cr-up':'cr-down')+'">'+pctStr(m.chg7)+'</b> '+riskTxt+'</div>'+
      '</div>'+
      '<canvas class="cr-spark" width="110" height="34" data-spark="'+esc(m.sym)+'"></canvas>'+
      '<div class="cr-right"><div class="cr-prob" style="color:'+probColor(m.prob)+'">'+m.prob+'%</div><div class="cr-plab">7日看涨</div></div>'+
    '</div>';
  });
  el.innerHTML=h;
  el.querySelectorAll('canvas[data-spark]').forEach(function(cv){
    var sym=cv.getAttribute('data-spark');
    var m=state.models.filter(function(x){return x.sym===sym})[0];
    if(m)drawSpark(cv,m.spark);
  });
}

/* ---- 今日结论 ---- */
function renderAdvice(){
  var el=$('crAdvice');if(!el)return;
  var ms=state.models;if(!ms.length){el.innerHTML='<div class="cr-empty">加载行情后自动生成…</div>';return}
  var sorted=ms.slice().sort(function(a,b){return b.prob-a.prob});
  var top=sorted.slice(0,3),bottom=sorted.slice(-3).reverse();
  var risky=ms.filter(function(m){return m.riskLevel==='high'}).sort(function(a,b){return b.risk-a.risk}).slice(0,3);
  var st=marketSentiment(ms);
  var btc=ms.filter(function(m){return m.sym==='BTC'})[0];
  var eth=ms.filter(function(m){return m.sym==='ETH'})[0];
  var h='<div class="cr-adv-p">市场情绪：<b>'+st.label+'</b>（'+st.val+'/100）· '+st.total+' 个主流币中 <b>'+st.up+'</b> 个 24h 上涨，平均 7 日看涨概率 <b>'+st.avgProb+'%</b>。';
  if(btc)h+=' BTC '+fmtPrice(btc.price)+'（24h '+pctStr(btc.chg24)+'，7日看涨概率 '+btc.prob+'%，'+esc(btc.advice)+'）。';
  if(eth)h+=' ETH '+fmtPrice(eth.price)+'（24h '+pctStr(eth.chg24)+'，7日看涨概率 '+eth.prob+'%）。';
  h+='</div>';
  function chips(arr,tpl){return arr.map(function(m){return tpl(m)}).join('')}
  h+='<div class="cr-adv-sub">📈 模型最看好的 3 个</div><div class="cr-adv-chips">'+chips(top,function(m){return '<span class="cr-adv-chip" data-sym="'+esc(m.sym)+'">'+esc(m.sym)+' <b style="color:'+probColor(m.prob)+'">'+m.prob+'%</b></span>'})+'</div>';
  h+='<div class="cr-adv-sub">📉 模型最不看好的 3 个</div><div class="cr-adv-chips">'+chips(bottom,function(m){return '<span class="cr-adv-chip" data-sym="'+esc(m.sym)+'">'+esc(m.sym)+' <b style="color:'+probColor(m.prob)+'">'+m.prob+'%</b></span>'})+'</div>';
  if(risky.length)h+='<div class="cr-adv-sub">⚠️ 回调风险最高</div><div class="cr-adv-chips">'+chips(risky,function(m){return '<span class="cr-adv-chip cr-chip-risk" data-sym="'+esc(m.sym)+'">'+esc(m.sym)+' <b>风险 '+m.risk+'</b></span>'})+'</div>';
  h+='<div class="cr-adv-note">以上结论由模型根据最新日线实时计算，仅用于研究参考，不构成投资建议。加密货币波动极大，请注意控制风险。</div>';
  el.innerHTML=h;
  el.querySelectorAll('[data-sym]').forEach(function(n){n.addEventListener('click',function(){openModal(n.getAttribute('data-sym'))})});
}

function renderAll(){renderSummary();renderList();renderAdvice()}

/* ---- 状态条 ---- */
function setStatus(html,cls){
  var el=$('crStatus');if(!el)return;
  el.className='cr-status'+(cls?' '+cls:'');
  el.innerHTML=html;
}

/* ---- 拉取并渲染 ---- */
function load(force){
  if(loadingPromise)return loadingPromise;
  if(!state.models.length)$('crList').innerHTML='<div class="load"><div class="spin"></div>正在拉取币种行情…</div>';
  loadingPromise=(async function(){
    try{
      setStatus('<span class="cr-dot cr-dot-load"></span>正在拉取 '+COINS.length+' 个币种的日线行情…');
      var res=await fetchAll(function(done,total){setStatus('<span class="cr-dot cr-dot-load"></span>正在拉取行情 '+done+'/'+total+'…')});
      if(!res.list.length)throw new Error('所有行情源均无法访问');
      var models=res.list.map(function(it){return analyzeCoin(it.coin,it.rows)});
      state.models=models;state.loadedAt=Date.now();
      state.source=res.binanceOk>0?(res.gateOk>0?'Binance + Gate.io':'Binance 公共行情'):'Gate.io 备用行情';
      saveCache(models);
      renderAll();
      setStatus('<span class="cr-dot cr-dot-ok"></span>已更新 '+fmtClock(state.loadedAt)+' · 来源 '+state.source+' · 日线 '+res.list[0].rows.length+' 根 · 每 90 秒自动刷新','ok');
    }catch(e){
      if(!state.models.length){
        var isoHint=(window.crossOriginIsolated===true)?'<br><span style="color:#ffb457">检测到页面仍被旧版离线缓存做了跨域隔离，行情请求被浏览器拦截了。点下面按钮清理并重载即可恢复。</span><br><button class="ghost-btn" id="crFixSw" style="margin:12px auto 0;display:inline-block;padding:8px 18px">清理旧缓存并重载</button>':'';
        $('crList').innerHTML='<div class="cr-empty">行情接口暂时不可用：'+esc(e&&e.message||'网络错误')+isoHint+'<br><button class="ghost-btn" id="crRetry" style="margin:12px auto 0;display:inline-block;padding:8px 18px">重试</button></div>';
        var rb=$('crRetry');if(rb)rb.onclick=function(){load(true)};
        var fb=$('crFixSw');if(fb)fb.onclick=function(){try{navigator.serviceWorker.getRegistrations().then(function(rs){return Promise.all(rs.map(function(r){return r.unregister()}))}).then(function(){location.reload()})}catch(x){location.reload()}};
      }
      setStatus('<span class="cr-dot cr-dot-err"></span>刷新失败：'+esc(e&&e.message||'网络错误')+'，'+(state.models.length?'当前显示上次数据':'请稍后重试'),'err');
    }
  })().finally(function(){loadingPromise=null});
  return loadingPromise;
}

/* ---- 切到本板块时懒加载 ---- */
function onCryptoTabActive(){
  var p=$('panel-crypto');if(!p||p.classList.contains('hidden'))return;
  if(!state.models.length&&!state.cacheTried){
    state.cacheTried=true;
    var cached=loadCache();
    if(cached){
      state.models=cached.models;state.loadedAt=cached.ts;state.source='本地缓存';
      renderAll();
      setStatus('<span class="cr-dot cr-dot-ok"></span>已载入本地缓存（'+fmtClock(cached.ts)+'）· 正在后台刷新…');
    }
  }
  if(!state.models.length||Date.now()-state.loadedAt>5*60*1000)load();
}

/* ---- 详情弹层 ---- */
function openModal(sym){
  var m=state.models.filter(function(x){return x.sym===sym})[0];if(!m)return;
  $('crModalTitle').innerHTML=esc(m.sym)+' <span class="cr-cn">'+esc(m.name)+'</span> <span class="cr-tag cr-tag-'+m.aCls+'">'+esc(m.advice)+'</span>';
  $('crMPrice').textContent=fmtPrice(m.price);
  $('crMChg').innerHTML='24h <b class="'+(m.chg24>=0?'cr-up':'cr-down')+'">'+pctStr(m.chg24)+'</b> · 7日 <b class="'+(m.chg7>=0?'cr-up':'cr-down')+'">'+pctStr(m.chg7)+'</b> · 30日 <b class="'+(m.chg30>=0?'cr-up':'cr-down')+'">'+pctStr(m.chg30)+'</b>';
  var pe=$('crMProb');pe.textContent=m.prob+'%';pe.style.color=probColor(m.prob);
  var macdTxt=m.macd.dif>=m.macd.dea?'金叉':'死叉';
  var riskTxt={high:'高',mid:'中',low:'低'}[m.riskLevel];
  var cells=[
    ['RSI(14)',m.rsi14.toFixed(1),m.rsi14>=70?'cr-up':m.rsi14<=30?'cr-down':''],
    ['MACD',macdTxt,macdTxt==='金叉'?'cr-up':'cr-down'],
    ['KDJ · J',m.kdj.j.toFixed(1),m.kdj.j>100?'cr-up':m.kdj.j<0?'cr-down':''],
    ['布林 %B',m.bb.pctB.toFixed(2),m.bb.pctB>1?'cr-up':m.bb.pctB<0?'cr-down':''],
    ['ATR 日波幅',m.atrPct.toFixed(2)+'%',''],
    ['量比 5/20',m.volRatio.toFixed(2),m.volRatio>1.2?'cr-up':m.volRatio<0.8?'cr-down':''],
    ['连涨天数',m.streak+' 天',m.streak>=4?'cr-up':''],
    ['距90日高点',m.dd.toFixed(1)+'%','cr-down'],
    ['20日支撑',fmtPrice(m.low20),''],
    ['20日阻力',fmtPrice(m.high20),''],
    ['MA20',m.ma20?fmtPrice(m.ma20):'--',''],
    ['回调风险',m.risk+' · '+riskTxt,m.riskLevel==='high'?'cr-up':m.riskLevel==='mid'?'':'cr-down']
  ];
  $('crMGrid').innerHTML=cells.map(function(c){return '<div class="cr-mcell"><div class="cr-mlab">'+c[0]+'</div><div class="cr-mval '+c[2]+'">'+c[1]+'</div></div>'}).join('');
  var adv='<div class="cr-madv-line">模型结论：<b style="color:'+probColor(m.prob)+'">'+esc(m.advice)+'</b> · 未来7日看涨概率 '+m.prob+'% · 回调风险 '+m.risk+'/100（'+riskTxt+'）</div><ul class="cr-mwhy">'+m.reasons.map(function(r){return '<li>'+esc(r)+'</li>'}).join('')+'</ul>';
  $('crMAdvice').innerHTML=adv;
  $('crModal').classList.remove('hidden');
  drawKline($('crChart'),m);
}

/* ---- 事件绑定 ---- */
function initUI(){
  var tab=document.querySelector('#tabbar .tab[data-tab="crypto"]');
  if(tab){
    tab.addEventListener('click',function(){setTimeout(onCryptoTabActive,0)});
  }else if($('crGate')){
    /* 独立密码页：通过密码门后才开始拉取行情 */
    window.addEventListener('crypto:unlock',function(){setTimeout(onCryptoTabActive,0)});
    /* 已记住密码时内联脚本会在本脚本注册监听前就派发 unlock，这里补一次可见即拉取 */
    var p0=$('panel-crypto');
    if(p0&&!p0.classList.contains('hidden'))setTimeout(onCryptoTabActive,0);
  }else{
    setTimeout(onCryptoTabActive,0);
  }
  var rf=$('crRefresh');if(rf)rf.onclick=function(){if(!loadingPromise)load(true)};
  var sortBox=$('crSort');
  if(sortBox)sortBox.addEventListener('click',function(e){
    var ch=e.target.closest?e.target.closest('.cr-chip'):null;if(!ch)return;
    sortBox.querySelectorAll('.cr-chip').forEach(function(x){x.classList.remove('active')});
    ch.classList.add('active');state.sort=ch.dataset.sort;renderList();
  });
  var list=$('crList');
  if(list)list.addEventListener('click',function(e){
    var it=e.target.closest?e.target.closest('.cr-item'):null;if(it)openModal(it.dataset.sym);
  });
  var mc=$('crModalClose');if(mc)mc.onclick=function(){$('crModal').classList.add('hidden')};
  var mm=$('crModal');if(mm)mm.addEventListener('click',function(e){if(e.target===mm)mm.classList.add('hidden')});
  setInterval(function(){
    var p=$('panel-crypto');if(!p||p.classList.contains('hidden'))return;
    if(document.visibilityState!=='visible')return;
    if(!state.models.length||loadingPromise)return;
    if(Date.now()-state.loadedAt>=90000)load();
  },15000);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initUI);else initUI();

})();
