/* ===== 养基宝同款·当天实时涨幅看板（独立模块，全天可用） =====
   主源：天天基金批量估值接口 fundcomapi.tiantianfunds.com（CORS *，50只/批）
   盘中：GSZZL / GSZ / GZTIME 实时估算，15秒自动刷新
   收盘：自动回落到当日/最近净值涨幅（ALL_DATA/SNAPSHOT 的 chg 与接口 NAV）
   不依赖登录态、不依赖全量净值拉取完成，打开即有数据
*/
(function(){
  const EST_API='https://fundcomapi.tiantianfunds.com/mm/newCore/FundValuationLast?FIELDS=FCODE,GSZZL,GZTIME,GSZ,NAV,PDATE&FCODES=';
  const RANK_API='https://fundmobapi.eastmoney.com/FundMNewApi/FundMNValuationList?plat=Android&product=EFund&Version=1&deviceid=1&pageIndex=1&pageSize=30';
  const state={map:{},rank:[],ts:0,timer:null,loading:false,focus:'all',expanded:false};
  const $=id=>document.getElementById(id);
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const pct=v=>{const n=Number(v);return isFinite(n)?((n>0?'+':'')+n.toFixed(2)+'%'):'--'};
  const cls=v=>Number(v)>0?'up':Number(v)<0?'down':'flat';
  const today=()=>{const d=new Date(),p=x=>(x<10?'0':'')+x;return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())};
  function isTrading(){const w=new Date().getDay(),m=new Date().getHours()*60+new Date().getMinutes();return w>=1&&w<=5&&m>=9*60+15&&m<=15*60+5}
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
    const gzt=raw.GZTIME||'';
    const f=localFund(code);
    const name=(f&&(f.nick||f.full))||(state.rank.find(v=>v.FCODE===code)||{}).SHORTNAME||code;
    const rawLive=gzt.slice(0,10)===today()&&raw.GSZ!=null&&raw.GSZZL!=null;
    // 本基金没有官方实时估值（如黄金 QDII 净值还停在 12-23）时，复用 app.js 算好的今日盘中估值（官方或同板块代理估算）
    const fLive=!!(f&&f.gz!=null&&f.gzt&&String(f.gzt).slice(0,10)===today());
    if(rawLive||fLive){
      let chg,gsz,at,est;
      if(rawLive){chg=Number(raw.GSZZL);gsz=Number(raw.GSZ);at=gzt;est=false;}
      else{chg=Number(f.gz);gsz=(f.gsz!=null&&f.gsz>0)?Number(f.gsz):(Number(f.price)||0);at=String(f.gzt);est=!!f.gzp;}
      if(!isFinite(gsz)||!gsz)gsz=Number(raw.NAV)||(f&&Number(f.price))||0;
      return {code,gzt:at,gsz,chg,live:true,est,gzp:est,pdate:today(),nav:raw.NAV,name};
    }
    let chg=null,gsz=Number(raw.NAV);
    if(prev&&prev.nav!=null&&Number(prev.nav)>0&&raw.NAV!=null)chg=Math.round((Number(raw.NAV)/Number(prev.nav)-1)*10000)/100;
    if(chg==null&&f&&f.chg!=null)chg=Number(f.chg);
    if(!isFinite(gsz)||!gsz)gsz=(f&&f.price!=null)?Number(f.price):0;
    const pdate=(f&&f.navDate&&(!raw.PDATE||f.navDate>raw.PDATE))?f.navDate:(raw.PDATE||(f&&f.navDate)||'');
    return {code,gzt,gsz:gsz||0,chg:chg==null?0:chg,live:false,est:false,pdate,nav:raw.NAV,name};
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
    Object.keys(m).forEach(c=>{
      const x=m[c];
      if(x.GSZZL==null&&x.NAV!=null&&prev[c]&&prev[c].nav!=null&&Number(prev[c].nav)>0)x._prevNav=Number(prev[c].nav);
      state.map[c]=normalize(x,c,prev[c]||(x._prevNav?{nav:x._prevNav}:null));
    });
    // 全市场覆盖：app.js 已把 2134 只都算出了今日盘中估值（官方或同板块代理），这里直接并入，黄金 QDII 等未在首批列表里的基金也能拿到今日估值
    try{
      const all=(typeof ALL_DATA!=='undefined'&&ALL_DATA)||[];
      all.forEach(f=>{
        if(!f||!f.code)return;
        if(f.gz==null||!f.gzt||String(f.gzt).slice(0,10)!==today())return;
        const cur=state.map[f.code];
        if(!cur||!cur.live||cur.est)state.map[f.code]=normalize(m[f.code]||{},f.code,prev[f.code]);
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
    }
    return arr.sort((a,b)=>Math.abs(Number(b.chg)||0)-Math.abs(Number(a.chg)||0));
  }
  function rowHTML(x){
    const c=cls(x.chg);
    const badge=x.live?(x.est?'<span class="rt-live rt-est">估算</span>':'<span class="rt-live">实时</span>'):'<span class="rt-nav">净值</span>';
    const t=x.live?(x.gzt||'').slice(11,16):(x.pdate||'').slice(5);
    return '<div class="rt-row '+c+'" data-code="'+esc(x.code)+'"><div class="rt-name">'+esc(x.name||x.code)+
      '<div class="rt-sub">'+esc(x.code)+' · '+badge+' '+esc(t)+'</div></div>'+
      '<div class="rt-val '+c+'">'+pct(x.chg)+'<div class="rt-gsz">'+Number(x.gsz||0).toFixed(4)+'</div></div></div>';
  }
  function render(){
    const box=$('rtList');if(!box)return;
    const arr=sortedList();
    box.innerHTML=arr.length?arr.slice(0,40).map(rowHTML).join(''):'<div class="rt-empty">正在拉取当天实时涨幅…</div>';
    const ups=arr.filter(x=>Number(x.chg)>0).length,dns=arr.filter(x=>Number(x.chg)<0).length,liveN=arr.filter(x=>x.live).length;
    const stamp=$('rtStamp');
    if(stamp)stamp.textContent=(state.ts?new Date(state.ts).toLocaleTimeString('zh-CN',{hour12:false}):'--:--:--')+
      ' · 涨 '+ups+' / 跌 '+dns+(liveN?' · 盘中估值 '+liveN+' 只':' · 净值口径');
    const badge=$('rtMode');
    if(badge)badge.textContent=isTrading()?'● 盘中实时':'○ 收盘净值';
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
