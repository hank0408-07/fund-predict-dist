/* ===== 养基宝式全屏基金搜索（全站共用，new search entry） ===== */
/* 依赖：app.js 的 ALL_DATA/esc/pct/openDetail/S；realtime.js 的 HANK_REALTIME（可选，拿实时涨幅） */
(function(){
'use strict';
var HOT=['161725','001313','110022','000082','519674','005827','320007','161726'];
var HOT_NAME={};
function S(id){return document.getElementById(id)}
function fundList(){
  try{ if(typeof ALL_DATA!=='undefined'&&ALL_DATA&&ALL_DATA.length)return ALL_DATA; }catch(e){}
  try{ if(typeof SNAPSHOT!=='undefined'&&SNAPSHOT&&SNAPSHOT.data&&SNAPSHOT.data.length)return SNAPSHOT.data; }catch(e){}
  return [];
}
function estOf(code){
  try{ var m=typeof HANK_REALTIME!=='undefined'&&window.HANK_REALTIME&&window.HANK_REALTIME.est?window.HANK_REALTIME.est:null; if(m&&m[code])return m[code]; }catch(e){}
  return null;
}
function chgOf(f){
  var e=estOf(f.code);
  if(e&&typeof e.GSZZL==='number')return e.GSZZL;
  return f.chg||0;
}
function isLive(e){
  return e&&e.GSZZL!==null&&typeof e.GSZZL==='number'&&e.GSZTIME&&/^\d{4}-/.test(e.GSZTIME)&&e.GSZTIME.slice(0,10)===todayStr();
}
function todayStr(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function rowHTML(f){
  var chg=chgOf(f),live=isLive(estOf(f.code));
  var c=chg>0?'#ff5e7e':chg<0?'#4dd4ac':'#8892b8';
  var sig=f.prob>=60?'🔥 看涨':f.prob>=45?'· 中性':'⚠️ 回调';
  return '<div class="sm-row" data-code="'+esc(f.code)+'">'+
    '<div class="sm-l"><div class="sm-name">'+esc(f.nick||f.full||f.code)+'</div>'+
    '<div class="sm-sub">'+esc(f.code)+' · '+esc(f.sec||'综合')+' · '+sig+'</div></div>'+
    '<div class="sm-r"><div class="sm-chg" style="color:'+c+'">'+(live?'':'净值 ')+(chg>=0?'+':'')+chg.toFixed(2)+'%'+(live?' <i class="sm-live">实时</i>':'')+'</div>'+
    '<div class="sm-px">'+(f.price||'--')+'</div></div></div>';
}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function renderHits(list,empty){
  var box=S('smResults');
  if(!list.length){box.innerHTML='<div class="sm-empty">'+(empty||'没有找到匹配的基金')+'</div>';return}
  box.innerHTML=list.map(rowHTML).join('');
  box.querySelectorAll('.sm-row').forEach(function(r){r.onclick=function(){close();setTimeout(function(){openDetail(r.dataset.code)},60)}});
}
/* 数据未就绪时轮询等待（快照过期时 go() 要先拉最新净值） */
function waitData(cb,tries){
  if(fundList().length)return cb(true);
  if((tries||0)>=8)return cb(false);
  setTimeout(function(){waitData(cb,(tries||0)+1)},700);
}
function doSearch(q){
  q=q.trim().toLowerCase();
  if(!q){S('smResults').style.display='none';renderHot();return}
  showResults();
  if(!fundList().length){
    S('smResults').innerHTML='<div class="sm-empty">⏳ 基金数据加载中，马上就好…</div>';
    waitData(function(ok){ if(S('searchModal')&&!S('searchModal').classList.contains('hidden')&&S('smInput').value.trim())doSearch(S('smInput').value); },1);
    return;
  }
  var hits=fundList().filter(function(f){
    return (f.code||'').indexOf(q)>=0||((f.nick||'')+'').toLowerCase().indexOf(q)>=0||((f.full||'')+'').toLowerCase().indexOf(q)>=0;
  }).slice(0,30);
  renderHits(hits);
}
function renderHot(){
  var L=fundList();
  if(!L.length){
    S('smChips').innerHTML='';
    S('smResults').innerHTML='<div class="sm-empty">⏳ 正在加载基金数据，几秒后自动就绪…</div>';
    waitData(function(ok){ if(S('searchModal')&&!S('searchModal').classList.contains('hidden')){ if(ok){renderHot();doSearch(S('smInput').value)} else renderHot(); } },1);
    return;
  }
  var chips=HOT.map(function(c){var f=L.find(function(x){return x.code===c});
    var nm=f?(f.nick||c):c;
    var e=estOf(c),live=isLive(e),chg=f?chgOf(f):null;
    var cc=chg==null?'':(chg>0?'sm-up':chg<0?'sm-dn':'');
    return '<span class="sm-chip '+cc+'" data-code="'+c+'">'+esc(nm)+(chg==null?'':' <b>'+(chg>=0?'+':'')+chg.toFixed(2)+'%</b>')+'</span>';
  }).join('');
  S('smChips').innerHTML=chips;
  S('smChips').querySelectorAll('.sm-chip').forEach(function(ch){ch.onclick=function(){
    S('smInput').value=ch.dataset.code;doSearch(ch.dataset.code);S('smInput').focus()}});
  S('smHot').style.display='';
  S('smResults').innerHTML='';
  S('smResults').style.display='none';
}
function showResults(){
  S('smHot').style.display='none';
  S('smResults').style.display='';
}
function open(){
  var m=S('searchModal');if(!m)return;
  m.classList.remove('hidden');document.body.style.overflow='hidden';
  renderHot();S('smInput').value='';setTimeout(function(){S('smInput').focus()},80);
}
function close(){
  var m=S('searchModal');if(!m)return;
  m.classList.add('hidden');document.body.style.overflow='';
}
function init(){
  var b=S('searchBanner');if(b)b.onclick=open;
  var c=S('smCancel');if(c)c.onclick=close;
  var m=S('searchModal');
  if(m)m.addEventListener('click',function(e){if(e.target===m)close()});
  var inp=S('smInput'),clr=S('smClear'),tm=null;
  if(inp){
    inp.addEventListener('input',function(){
      clearTimeout(tm);var q=inp.value.trim();
      clr.classList.toggle('show',q.length>0);
      if(!q){renderHot();return}
      tm=setTimeout(function(){doSearch(q)},140);
    });
    inp.addEventListener('keydown',function(e){if(e.key==='Enter'&&inp.value.trim()){clearTimeout(tm);doSearch(inp.value)}});
  }
  if(clr)clr.onclick=function(){inp.value='';clr.classList.remove('show');renderHot();inp.focus()};
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!S('searchModal').classList.contains('hidden'))close()});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
