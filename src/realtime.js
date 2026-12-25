/* ===== 养基宝同款·当天实时涨幅看板（独立模块，全天可用） =====
   主源：天天基金批量估值接口 fundcomapi.tiantianfunds.com（CORS *，50只/批）
   盘中：GSZZL / GSZ / GZTIME 实时估算，15秒自动刷新
   收盘：自动回落到当日/最近净值涨幅（ALL_DATA/SNAPSHOT 的 chg 与接口 NAV）
   不依赖登录态、不依赖全量净值拉取完成，打开即有数据
*/
(function(){
  const EST_API='https://fundcomapi.tiantianfunds.com/mm/newCore/FundValuationLast?FIELDS=FCODE,GSZZL,GZTIME,GSZ,NAV,PDATE,NAVCHGRT&FCODES=';
  const RANK_API='https://fundmobapi.eastmoney.com/FundMNewApi/FundMNValuationList?plat=Android&product=EFund&Version=1&deviceid=1&pageIndex=1&pageSize=30';
  const state={map:{},rank:[],ts:0,timer:null,loading:false,focus:'all',expanded:false};
  const $=id=>document.getElementById(id);
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pct=v=>{const n=Number(v);return isFinite(n)?((n>0?'+':'')+n.toFixed(2)+'%'):'--'};
  const cls=v=>Number(v)>0?'up':Number(v)<0?'down':'flat';
  const today=()=>{const d=new Date(),p=x=>(x<10?'0':'')+x;return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())};
  function isTrading(){const w=new Date().getDay(),m=new Date().getHours()*60+new Date().getMinutes();return w>=1&&w<=5&&m>=9*60+25&&m<=15*60+5}
  function navDate(v){
    const s=String(v||'');
    if(/^\d{4}-\d{2}-\d{2}/.test(s))return s.slice(0,10);
    if(/^\d{2}-\d{2}$/.test(s)){
      const d=new Date(),mm=Number(s.slice(0,2)),y=d.getFullYear()-(mm>d.getMonth()+1?1:0);
      return y+'-'+s;
    }
    return '';
  }
  function localFund(code){
    const all=(typeof ALL_DATA!=='undefined'&&ALL_DATA)||[];
    let f=all.find(x=>x.code===code);
    if(!f){try{const s=(typeof SNAPSHOT!=='undefined'?SNAPSHOT:window.SNAPSHOT)||{};f=(s.data||[]).find(x=>x.code===code)}catch(e){}}
    return f||null;
  }
  function fetchCodes(codes){
    const B=50,out={};
    const batches=[];for(let i=0;i<codes.length;i+=B)batches.push(codes.slice(i,i+B));
    return Promise.all(batches.map(async b=>{
      try{const r=await fetch(EST_API+b.join(','));if(!r.ok)return;const j=await r.json();
        (j&&j.data||[]).forEach(x=>{if(x&&x.FCODE)out[x.FCODE]=x})}catch(e){}
    })).then(()=>out);
  }
  function collectCodes(){
    const set=new Set();
    const add=a=>{try{(a||[]).forEach(x=>set.add(typeof x==='string'?x:x.code))}catch(e){}};
    try{add(JSON.parse(localStorage.getItem('FUND_FAV')||'[]'))}catch(e){}
    try{add(JSON.parse(localStorage.getItem('FUND_HOLD')||'[]'))}catch(e){}
    try{const s=(typeof SNAPSHOT!=='undefined'?SNAPSHOT:window.SNAPSHOT)||{};add((s.data||[]).slice(0,120))}catch(e){}
    try{add((typeof ALL_DATA!=='undefined'&&ALL_DATA||[]).slice(0,120))}catch(e){}
    return [...set].filter(Boolean).slice(0,250);
  }
  function normalize(raw,code,prev){
    const f=localFund(code);
    const name=(f&&(f.nick||f.full))||(state.rank.find(v=>v.FCODE===code)||{}).SHORTNAME||code;
    const td=today();
    const rawD=(raw.NAV!=null&&isFinite(Number(raw.NAV)))?navDate(raw.PDATE):'',fD=navDate(f&&f.navDate);
    // 1) 当日真实净值已公布：无条件优先，绝不叠加估值
    if(rawD===td&&raw.NAV!=null&&isFinite(Number(raw.NAV))){
      const nav=Math.round(Number(raw.NAV)*10000)/10000;
      let chg=null;
      if(raw.NAVCHGRT!=null&&isFinite(Number(raw.NAVCHGRT)))chg=Math.round(Number(raw.NAVCHGRT)*100)/100;
      else if(f&&fD===td&&f.chgNav!=null&&isFinite(Number(f.chgNav)))chg=Number(f.chgNav);
      else if(f&&fD===td&&f.chg!=null&&isFinite(Number(f.chg)))chg=Number(f.chg);
      else if(prev&&prev.nav!=null&&Number(prev.nav)>0)chg=Math.round((nav/Number(prev.nav)-1)*10000)/100;
      return {code,gzt:'',gsz:nav,chg:chg==null?0:chg,live:false,est:false,pdate:rawD,nav,actual:true,name};
    }
    // 2) app.js 已把今日真实净值算进 ALL_DATA
    if(f&&fD===td){
      const nav=(f.price!=null&&isFinite(Number(f.price)))?Number(f.price):(Number(raw.NAV)||0);
      const cv=(f.chgNav!=null&&isFinite(Number(f.chgNav)))?Number(f.chgNav):Number(f.chg);
      return {code,gzt:'',gsz:nav,chg:isFinite(cv)?cv:0,live:false,est:false,pdate:fD,nav,actual:true,name};
    }
    // 3) 仅交易时段允许盘中估值 / 代理估算
    const gzt=raw.GZTIME||'';
    const rawLive=gzt.slice(0,10)===td&&raw.GSZ!=null&&raw.GSZZL!=null;
    // 本基金没有官方实时估值（如黄金 QDII 净值还停在 12-23）时，复用 app.js 算好的今日盘中估值（官方或同板块代理估算）
    const fLive=!!(f&&f.gz!=null&&f.gzt&&String(f.gzt).slice(0,10)===td);
    if(isTrading()&&(rawLive||fLive)){
      let chg,gsz,at,est;
      if(rawLive){chg=Number(raw.GSZZL);gsz=Number(raw.GSZ);at=gzt;est=false;}
      else{chg=Number(f.gz);gsz=(f.gsz!=null&&f.gsz>0)?Number(f.gsz):(Number(f.price)||0);at=String(f.gzt);est=!!f.gzp;}
      if(!isFinite(gsz)||!gsz)gsz=Number(raw.NAV)||(f&&Number(f.price))||0;
      return {code,gzt:at,gsz,chg,live:true,est,gzp:est,pdate:fD||rawD||td,nav:raw.NAV,name};
    }
    // 4) 收盘后 / 非交易时段：只用最新已确认净值
    let useLocal=!!(f&&fD&&(!rawD||fD>=rawD));
    let chg=null,gsz=0,pdate='';
    if(useLocal){
      pdate=fD;
      gsz=(f.price!=null&&isFinite(Number(f.price)))?Number(f.price):(Number(raw.NAV)||0);
      chg=(f.chgNav!=null&&isFinite(Number(f.chgNav)))?Number(f.chgNav):(f.chg!=null&&isFinite(Number(f.chg))?Number(f.chg):null);
    }else if(rawD){
      pdate=rawD;
      gsz=(raw.NAV!=null&&isFinite(Number(raw.NAV)))?Number(raw.NAV):((f&&f.price!=null)?Number(f.price):0);
      if(raw.NAVCHGRT!=null&&isFinite(Number(raw.NAVCHGRT)))chg=Math.round(Number(raw.NAVCHGRT)*100)/100;
    }
    if(chg==null&&f&&f.chg!=null&&isFinite(Number(f.chg)))chg=Number(f.chg);
    if(chg==null&&prev&&prev.nav!=null&&Number(prev.nav)>0&&gsz>0)chg=Math.round((gsz/Number(prev.nav)-1)*10000)/100;
    if(!gsz&&f&&f.price!=null)gsz=Number(f.price)||0;
    if(!pdate)pdate=fD||rawD||'';
    return {code,gzt:'',gsz:gsz||0,chg:chg==null?0:chg,live:false,est:false,pdate,nav:raw.NAV!=null?Number(raw.NAV):gsz,actual:true,name};
  }
  async function refresh(silent){
    if(state.loading)return;
    state.loading=true;
    const codes=collectCodes();
    const [m,r]=await Promise.all([
      fetchCodes(codes),
      fetch(RANK_API).then(r=>r.ok?r.json():null).then(j=>j&&j.Datas||[]).catch(()=>[])
    ]);
    state.rank=r;
    // 榜单接口字段：GZTIME 常是纯日期，GSZZL 才是当日实时涨幅；NAV 留空以免误当净值
    r.forEach(x=>{if(x&&x.FCODE&&!m[x.FCODE])m[x.FCODE]={FCODE:x.FCODE,NAV:null,PDATE:x.GZTIME,GSZZL:x.GSZZL,GSZ:x.GSZ,GZTIME:x.GZTIME}});
    const prev=state.map;
    const next={};
    Object.keys(m).forEach(c=>{
      const x=m[c];
      if(x.GSZZL==null&&x.NAV!=null&&prev[c]&&prev[c].nav!=null&&Number(prev[c].nav)>0)x._prevNav=Number(prev[c].nav);
      next[c]=normalize(x,c,prev[c]||(x._prevNav?{nav:x._prevNav}:null));
    });
    state.map=next;
    // 全市场覆盖：盘中并入今日估值；收盘后并入真实净值口径
    try{
      const all=(typeof ALL_DATA!=='undefined'&&ALL_DATA)||[];
      const trading=isTrading(),td=today();
      all.forEach(f=>{
        if(!f||!f.code)return;
        if(trading){
          if(f.gz==null||!f.gzt||String(f.gzt).slice(0,10)!==td)return;
          const cur=state.map[f.code];
          if(!cur||!cur.live||cur.est)state.map[f.code]=normalize(m[f.code]||{},f.code,prev[f.code]);
        }else{
          if(!navDate(f.navDate))return;
          state.map[f.code]=normalize(m[f.code]||{},f.code,prev[f.code]);
        }
      });
    }catch(e){}
    state.ts=Date.now();state.loading=false;render();
  }
  function sortedList(){
    const mode=state.focus;
    let arr;
    if(mode==='fav'||mode==='hold'){
      let ids=[];try{ids=JSON.parse(localStorage.getItem(mode==='fav'?'FUND_FAV':'FUND_HOLD')||'[]').map(x=>x.code)}catch(e){}
      arr=ids.map(c=>state.map[c]).filter(Boolean);
    }else{
      arr=Object.values(state.map).filter(x=>x.chg!=null);
      if(!isTrading()){
        const dates=arr.map(x=>navDate(x.pdate)).filter(Boolean).sort();
        if(dates.length){
          const latest=dates[dates.length-1];
          const cur=arr.filter(x=>navDate(x.pdate)===latest);
          if(cur.length)arr=cur;
        }
      }
    }
    return arr.sort((a,b)=>Math.abs(Number(b.chg)||0)-Math.abs(Number(a.chg)||0));
  }
  function rowHTML(x){
    const c=cls(x.chg);
    const badge=x.live?(x.est?'<span class="rt-live rt-est">估算</span>':'<span class="rt-live">实时</span>'):'<span class="rt-nav">净值</span>';
    const t=x.live?(x.gzt||'').slice(5,16):(x.pdate||'').slice(5);
    return '<div class="rt-row '+c+'" data-code="'+esc(x.code)+'"><div class="rt-name">'+esc(x.name||x.code)+
      '<div class="rt-sub">'+esc(x.code)+' · '+badge+' '+esc(t)+'</div></div>'+
      '<div class="rt-val '+c+'">'+pct(x.chg)+'<div class="rt-gsz">'+Number(x.gsz||0).toFixed(4)+'</div></div></div>';
  }
  function render(){
    const box=$('rtList');if(!box)return;
    const arr=sortedList();
    box.innerHTML=arr.length?arr.slice(0,40).map(rowHTML).join(''):('<div class="rt-empty">'+(isTrading()?'正在拉取当天实时涨幅…':'正在加载最新净值…')+'</div>');
    const ups=arr.filter(x=>Number(x.chg)>0).length,dns=arr.filter(x=>Number(x.chg)<0).length,liveN=arr.filter(x=>x.live).length;
    const stamp=$('rtStamp');
    if(stamp)stamp.textContent=(state.ts?new Date(state.ts).toLocaleTimeString('zh-CN',{hour12:false}):'--:--:--')+
      ' · 涨 '+ups+' / 跌 '+dns+(liveN?' · 盘中估值 '+liveN+' 只':' · 净值口径 '+arr.filter(x=>!x.live).length+' 只');
    const badge=$('rtMode');
    if(badge)badge.textContent=isTrading()?'● 盘中实时':'○ 已收盘 · 净值口径';
  }
  function bind(){
    document.querySelectorAll('[data-rtfocus]').forEach(b=>b.onclick=()=>{
      state.focus=b.dataset.rtfocus;
      document.querySelectorAll('[data-rtfocus]').forEach(x=>x.classList.toggle('active',x===b));
      render();
    });
    const rf=$('rtRefresh');if(rf)rf.onclick=()=>refresh(false);
    const more=$('rtMore');
    if(more)more.onclick=()=>{
      state.expanded=!state.expanded;
      const list=$('rtList');if(list)list.classList.toggle('folded',!state.expanded);
      more.textContent=state.expanded?'收起 ▴':'展开全部 40 只 ▾';
    };
    const list=$('rtList');if(list)list.onclick=e=>{
      const row=e.target.closest('.rt-row');if(!row)return;
      if(typeof openDetail==='function')openDetail(row.dataset.code);
    };
  }
  function start(){
    bind();refresh(false);
    state.timer=setInterval(()=>{if(!document.hidden)refresh(true)},15000);
  }
  window.HANK_REALTIME={refresh,start,state};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
