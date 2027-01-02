(function(){
  var RD=window.HANK_REPLAY_DATA;
  if(!RD || !RD.trades || !RD.trades.length) return;
  var KEY='HANK_SIM_BROKER_V2';
  var s=null, timer=null, saved=0, running=true;
  function load(){
    try { var r=localStorage.getItem(KEY); if(r){ s=JSON.parse(r); if(s && s.v===2){ if(s.idx==null) s.idx=0; return; } } } catch(e){}
    s={v:2,total:0,wins:0,losses:0,timeouts:0,sumRet:0,sumPnl:0,equity:1000,peak:1000,maxDD:0,streakLoss:0,maxStreakLoss:0,idx:0,cycles:0,trades:[],createdAt:Date.now()};
  }
  function save(){ try { localStorage.setItem(KEY,JSON.stringify(s)); } catch(e){} }
  function oneTrade(){
    var arr=RD.trades, raw=arr[s.idx % arr.length];
    s.idx=(s.idx+1)%arr.length; if(s.idx===0) s.cycles++;
    var dir=raw.d, entry=+raw.e, exit=+raw.x, tp=+raw.tp, sl=+raw.sl, res=raw.r, ret=+raw.p, used=raw.b;
    var eq=s.equity, stopPct=Math.abs(entry-sl)/entry;
    var riskAmt=eq*0.01, notional=Math.min(riskAmt/Math.max(stopPct,0.002), eq*2);
    var pnl=notional*ret/100;
    s.total++;
    if(res==='tp') s.wins++; else if(res==='sl') s.losses++; else s.timeouts++;
    s.sumRet+=ret; s.sumPnl+=pnl;
    s.equity=Math.max(0.01, s.equity+pnl);
    if(s.equity>s.peak) s.peak=s.equity;
    var dd=(s.peak-s.equity)/s.peak*100; if(dd>s.maxDD) s.maxDD=dd;
    if(pnl<0){ s.streakLoss++; if(s.streakLoss>s.maxStreakLoss) s.maxStreakLoss=s.streakLoss; } else s.streakLoss=0;
    var t={t:raw.t,sym:raw.sym,dir:dir>0?'多':'空',entry:entry,exit:exit,tp:tp,sl:sl,res:res,ret:+ret.toFixed(3),pnl:+pnl.toFixed(4),bars:used,rsi:raw.q};
    s.trades.unshift(t); if(s.trades.length>300) s.trades.length=300;
    s.last=t; s.updatedAt=Date.now();
  }
  function render(){
    var box=document.getElementById('simStats'); if(!box) return;
    var wr=s.total?(s.wins/s.total*100).toFixed(2):'--';
    var avg=s.total?(s.sumRet/s.total).toFixed(3):'--';
    box.innerHTML=''+
      '<div><span>累计回放单数</span><b>'+s.total+'</b></div>'+
      '<div><span>回放胜率</span><b>'+(wr==='--'?'--':wr+'%')+'</b></div>'+
      '<div><span>平均每单</span><b>'+(avg==='--'?'--':(avg>=0?'+':'')+avg+'%')+'</b></div>'+
      '<div><span>回放权益</span><b>'+s.equity.toFixed(2)+'</b></div>'+
      '<div><span>止盈 / 止损 / 超时</span><b>'+s.wins+' / '+s.losses+' / '+s.timeouts+'</b></div>'+
      '<div><span>最大回撤</span><b>'+s.maxDD.toFixed(2)+'%</b></div>'+
      '<div><span>最长连亏</span><b>'+s.maxStreakLoss+' 单</b></div>'+
      '<div><span>回放进度</span><b>'+(s.idx+1)+' / '+RD.trades.length+(s.cycles?' · 第'+(s.cycles+1)+'轮':'')+'</b></div>';
    var lt=document.getElementById('simLast');
    if(lt && s.last){ var t=s.last, dt=new Date(t.t).toLocaleString('zh-CN',{hour12:false,month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
      lt.textContent='最新回放：'+dt+' · '+t.sym+' '+t.dir+' '+(t.res==='tp'?'止盈':t.res==='sl'?'止损':'超时')+' '+(t.ret>=0?'+':'')+t.ret+'% · 盈亏 '+(t.pnl>=0?'+':'')+t.pnl+' USDT · RSI '+t.rsi+' · 持仓 '+t.bars+' 小时'; }
    var tm=document.getElementById('simTime');
    if(tm) tm.textContent='真实历史回放 · 66币 '+RD.count+' 笔 · 每秒 1 笔 · '+new Date().toLocaleTimeString('zh-CN',{hour12:false});
  }
  function onScreen(){
    if(document.visibilityState && document.visibilityState!=='visible') return false;
    var box=document.getElementById('simStats'); if(!box) return false;
    var r=box.getBoundingClientRect();
    return !!(r.width && r.height);
  }
  function tick(){ if(!running) return; if(!onScreen()) return; try{ oneTrade(); render(); if((++saved%10)===0) save(); }catch(e){} }
  function start(){ if(timer) return; running=true; timer=setInterval(tick,1000); var b=document.getElementById('simToggleBtn'); if(b) b.textContent='⏸ 暂停回放'; }
  function stop(){ running=false; clearInterval(timer); timer=null; var b=document.getElementById('simToggleBtn'); if(b) b.textContent='▶ 继续回放'; save(); }
  load();
  var sb=document.getElementById('simToggleBtn'); if(sb) sb.onclick=function(){ if(running) stop(); else start(); };
  var fb=document.getElementById('simFastBtn'); if(fb) fb.onclick=function(){ var n=Math.min(5000,RD.trades.length); for(var i=0;i<n;i++) oneTrade(); save(); render(); };
  var xb=document.getElementById('simExportBtn'); if(xb) xb.onclick=function(){ var out={summary:{total:s.total,wins:s.wins,losses:s.losses,timeouts:s.timeouts,winRate:s.total?+(s.wins/s.total*100).toFixed(2):null,avgRetPct:s.total?+(s.sumRet/s.total).toFixed(3):null,equity:+s.equity.toFixed(2),maxDDPercent:+s.maxDD.toFixed(2),maxStreakLoss:s.maxStreakLoss,updatedAt:s.updatedAt},source:RD.source,note:RD.note,trades:s.trades}; var blob=new Blob([JSON.stringify(out,null,2)],{type:'application/json'}); var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='hank-real-history-replay-data.json'; a.click(); setTimeout(function(){URL.revokeObjectURL(a.href);},1500); };
  var rb=document.getElementById('simResetBtn'); if(rb) rb.onclick=function(){ if(!confirm('确定重置历史回放累计数据？')) return; localStorage.removeItem(KEY); load(); render(); save(); };
  render(); start();
})();