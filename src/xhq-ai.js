/* ===== XHQ 自研 AI 融合引擎 v1 =====
 * 架构：本地量化内核（本站 2000+ 真实基金净值 / 动量·回调·技术·风险）
 *     + 开源大模型基座（Pollinations 匿名 Nemotron 3.5 Lightning 30B-A3B MoE）
 *     + 多专家融合提示 + BYOK 开源模型路由（OpenRouter / 自定义 OpenAI 兼容端点）
 * 所有数据都来自本站真实快照，本地内核永远先出结果，LLM 做增强解读并自动降级。
 */
(function(){
  'use strict';
  const $=(id)=>document.getElementById(id);
  const esc=(s)=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const STORE_KEY='XHQ_AI_CHAT_V1';
  const CFG_KEY='XHQ_AI_CFG_V1';
  const COOL_MS=46000; // Pollinations 匿名免费档：1 reply / 45s

  const OPEN_MODELS=[
    {id:'deepseek/deepseek-r1:free',name:'DeepSeek R1（开源·推理）'},
    {id:'qwen/qwen3-32b:free',name:'Qwen3 32B（开源·通识）'},
    {id:'meta-llama/llama-3.3-70b-instruct:free',name:'Llama 3.3 70B（开源·Meta）'},
    {id:'mistralai/mistral-small-3.1-24b-instruct:free',name:'Mistral Small 3.1 24B（开源）'}
  ];

  const DEFAULT_CFG={
    route:'pollinations',
    openrouterModel:OPEN_MODELS[0].id,
    openrouterKey:'',
    localModel:'kilo-auto',
    localKey:'sk-freellmapi',
    customUrl:'',
    customModel:'',
    customKey:''
  };
  let cfg=Object.assign({},DEFAULT_CFG);
  try{cfg=Object.assign(cfg,JSON.parse(localStorage.getItem(CFG_KEY)||'{}'))}catch(e){}
  const saveCfg=()=>{try{localStorage.setItem(CFG_KEY,JSON.stringify(cfg))}catch(e){}};

  let history=[];
  try{history=JSON.parse(localStorage.getItem(STORE_KEY)||'[]')}catch(e){}
  if(!Array.isArray(history))history=[];
  let lastCall=0,busy=false;

  /* ---------- 1. 本地数据内核：从 SNAPSHOT 真实净值提取上下文 ---------- */
  const snap=()=>{
    try{if(typeof SNAPSHOT!=='undefined'&&SNAPSHOT&&SNAPSHOT.data)return SNAPSHOT}catch(e){}
    try{if(window.SNAPSHOT&&window.SNAPSHOT.data)return window.SNAPSHOT}catch(e){}
    return null;
  };
  const data=()=>{const s=snap();return s?s.data:[]};
  const SECTORS={
    '白酒':/白酒|茅台|五粮液|泸州老窖|食品饮料/, '半导体':/半导体|芯片|集成电路|科创|电子/,
    '军工':/军工|国防|航天/, '黄金':/黄金|贵金属|有色/, '新能源':/新能源|光伏|电池|锂电|储能/,
    '医药':/医药|医疗|生物|创新药/, '银行':/银行|金融|红利/, 'AI算力':/人工智能|AI|算力|机器人|通信|计算机/,
    '债券':/债券|纯债|利率债|信用债/, '港股':/港股|恒生/, '美股':/美股|纳斯达克|标普|QDII/
  };
  function matchFunds(q){
    const all=data();if(!all.length)return [];
    const code=(q.match(/\b(\d{6})\b/)||[])[1];
    if(code){const f=all.filter(x=>x.code===code);if(f.length)return f}
    const sec=Object.keys(SECTORS).find(k=>SECTORS[k].test(q));
    const hits=all.filter(x=>{
      const s=(x.nick||'')+' '+(x.full||'')+' '+(x.sec||'');
      return sec?SECTORS[sec].test(s):false;
    });
    if(hits.length)return hits;
    // 名称关键词：取问句里的 2~4 字中文片段
    const words=(q.match(/[\u4e00-\u9fa5]{2,4}/g)||[]).filter(w=>!/什么|怎么|帮我|分析|一下|推荐|现在|最近|基金|可以|哪些|是不是|有没有|今天|的话|比较|风险|方向/.test(w));
    for(const w of words){
      const m=all.filter(x=>((x.nick||'')+' '+(x.full||'')).includes(w));
      if(m.length>=1&&m.length<=400)return m;
    }
    return [];
  }
  function stats(list){
    const n=list.length||1;
    const avg=(k)=>list.reduce((a,x)=>a+(Number(x[k])||0),0)/n;
    return {
      count:list.length,
      prob:avg('prob'),
      chg:avg('chg'),
      c5:avg('c5'),
      m3:avg('m3'),
      up:list.filter(x=>x.chg>0).length,
      strong:list.filter(x=>x.prob>=60).length,
      pull:list.filter(x=>x.pb&&x.pb.level==='big').length
    };
  }
  function topN(list,key,desc,n){
    return list.slice().sort((a,b)=>((Number(b[key])||0)-(Number(a[key])||0))*(desc?1:-1)).slice(0,n);
  }
  function localKernel(q){
    const all=data();
    if(!all.length)return {ok:false,text:'本地基金快照未加载（请检查 src/data.js 是否加载成功）。',items:[]};
    const qAll=stats(all);
    const hits=matchFunds(q);
    const isScope=hits.length>0&&hits.length<all.length;
    const cur=stats(isScope?hits:all);
    let txt='【XHQ 本地量化内核 · 实时快照】\n';
    txt+='全库 '+all.length+' 只基金：平均动量概率 '+qAll.prob.toFixed(1)+'%，强信号(' +
      '≥60%) '+qAll.strong+' 只，大回调预警 '+qAll.pull+' 只。\n';
    if(isScope){
      txt+='命中 '+hits.length+' 只相关标的：平均概率 '+cur.prob.toFixed(1)+'%，平均日涨跌 '+
        (cur.chg>=0?'+':'')+cur.chg.toFixed(2)+'%，近5日 '+(cur.c5>=0?'+':'')+cur.c5.toFixed(2)+'%，近3月 '+
        (cur.m3>=0?'+':'')+cur.m3.toFixed(2)+'%，上涨 '+cur.up+' 只，强信号 '+cur.strong+' 只，大回调预警 '+cur.pull+' 只。\n';
      const best=topN(hits,'prob',true,3);
      const worst=topN(hits,'c5',false,3);
      txt+='动量居前：'+best.map(x=>x.code+' '+x.nick+'('+x.prob+'%)').join('、')+'。\n';
      txt+='近5日涨幅居前：'+best.slice(0,3).map(x=>x.code+' '+x.nick+'('+(x.c5>=0?'+':'')+x.c5+'%)').join('、')+'。\n';
      txt+='近5日表现最弱：'+worst.map(x=>x.code+' '+x.nick+'('+(x.c5>=0?'+':'')+x.c5+'%)').join('、')+'。\n';
    }else{
      const best=topN(all,'prob',true,5);
      const pull=topN(all,'c5',false,5);
      txt+='动量居前：'+best.map(x=>x.code+' '+x.nick+'('+x.prob+'%)').join('、')+'。\n';
      txt+='近5日表现最弱：'+pull.map(x=>x.code+' '+x.nick+'('+(x.c5>=0?'+':'')+x.c5+'%)').join('、')+'。\n';
    }
    return {ok:true,text:txt.trim(),items:isScope?topN(hits,'prob',true,6):topN(all,'prob',true,6),scope:isScope?hits.length:all.length};
  }

  /* ---------- 2. 开源模型路由与融合调用 ---------- */
  function routeInfo(){
    if(cfg.route==='openrouter')return {
      label:'OpenRouter · '+cfg.openrouterModel,
      url:'https://openrouter.ai/api/v1/chat/completions',
      model:cfg.openrouterModel,
      key:cfg.openrouterKey,
      headers:{'HTTP-Referer':location.origin,'X-Title':'XHQ Self-Developed AI'}
    };
    if(cfg.route==='freellmapi')return {
      label:'本机 freellmapi · 375 开源模型（仅本机可用）',
      url:'http://127.0.0.1:3001/v1/chat/completions',
      model:cfg.localModel||'kilo-auto',key:cfg.localKey||'sk-freellmapi',headers:{}
    };
    if(cfg.route==='custom'&&cfg.customUrl)return {
      label:'自定义开源端点 · '+(cfg.customModel||'auto'),
      url:cfg.customUrl,model:cfg.customModel||'auto',key:cfg.customKey,headers:{}
    };
    return {
      label:'Pollinations 开源 · Nemotron 3.5 Lightning 30B-A3B',
      url:'https://text.pollinations.ai/openai/v1/chat/completions',
      model:'openai-fast',key:'',headers:{}
    };
  }
  async function callLLM(messages,maxTokens){
    const r=routeInfo();
    const headers=Object.assign({'Content-Type':'application/json'},r.headers);
    if(r.key)headers.Authorization='Bearer '+r.key;
    const body={model:r.model,messages:messages,max_tokens:maxTokens||520,temperature:0.65,stream:false};
    const ctrl=new AbortController();
    const timer=setTimeout(()=>ctrl.abort(),55000);
    const t0=performance.now();
    try{
      const resp=await fetch(r.url,{method:'POST',headers:headers,body:JSON.stringify(body),signal:ctrl.signal});
      const raw=await resp.text();
      let j={};try{j=JSON.parse(raw)}catch(e){}
      if(!resp.ok){
        const msg=j.error?.message||j.message||raw.slice(0,140);
        let code=resp.status;
        if(code===402){const m=String(msg).match(/(\d+)\s*seconds?/i);lastCall=Date.now()-(m?46000-(Number(m[1])*1000):0)}
        throw new Error('HTTP '+code+' · '+msg);
      }
      const content=j.choices?.[0]?.message?.content||j.choices?.[0]?.text||'';
      if(!content)throw new Error('模型返回空内容');
      return {text:content.trim(),ms:Math.round(performance.now()-t0),model:j.model||r.model,usage:j.usage||null,label:r.label};
    }finally{clearTimeout(timer)}
  }

  const SYSTEM_BASE='你是「XHQ 自研 AI」，由本地量化内核 + 开源大模型基座融合而成，服务于一个 2000+ 只公募基金的实时研究网站。'+
    '既是基金投研助手，也是能自然聊天的 AI：日常闲聊、问候、知识问答、写作改写都正常回应，语气亲切简洁，并结合对话上下文连续交流。'+
    '铁律：下面【本地量化内核】里的数字全是「近5日涨跌幅」（负数才是下跌），务必按涨跌方向如实解读，禁止把正数说成回撤/跌幅，禁止把全库统计说成某个板块的结论。'+
    '要求：1) 优先使用用户提供的【本地量化内核】真实数字，绝不编造净值或概率；2) 用中文、条理清晰、不超过 4 点，每点尽量带具体数字；'+
    '3) 结尾注明「仅供研究参考，不构成投资建议」；4) 不输出 Markdown 标题，只用简洁编号。';

  function buildPrompt(q,kernel,mode){
    let role='';
    if(mode==='expert'){
      role='\n请按三个专家视角依次输出：①动量派（看概率与齐涨）②风控派（看近5日回调与最大回撤风险）③配置派（给出仓位与分散建议）。每次引用上面真实数字。';
    }else if(mode==='free'){
      const prev=history.slice(-6).map(m=>({role:m.role==='user'?'user':'assistant',content:m.text}));
      return [{role:'system',content:'你是「XHQ 自研 AI」，一个亲切、聪明、能自然聊天的中文 AI 助手，回答简洁有条理。'},
              ...prev,{role:'user',content:q}];
    }
    const ctx=kernel.ok?('\n\n【本地量化内核 · 真实快照】\n'+kernel.text):'\n\n【本地量化内核】本次未命中本地基金数据，请直接回答，不要编造任何基金净值或概率。';
    const prev=history.slice(-4).filter(m=>m.text&&m.role==='user').map(m=>'用户此前问：'+m.text);
    return [
      {role:'system',content:SYSTEM_BASE},
      {role:'user',content:(prev.length?prev.join('\n')+'\n\n':'')+'【用户问题】'+q+ctx+role+'\n\n请融合本地量化结果与你的推理给出最终回答。'}
    ];
  }

  /* ---------- 3. 渲染与交互 ---------- */
  function fmtTime(ts){return new Date(ts).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})}
  function addMsg(role,text,meta){
    history.push({role:role,text:text,meta:meta||'',ts:Date.now()});
    while(history.length>40)history.shift();
    try{localStorage.setItem(STORE_KEY,JSON.stringify(history))}catch(e){}
    renderChat();
  }
  function renderChat(){
    const box=$('xhqChat');if(!box)return;
    if(!history.length){
      box.innerHTML='<div class="xhq-empty"><div class="xhq-empty-ico">🧠</div><div>我是 <b>XHQ 自研 AI</b>，本地量化内核已载入 '+
        data().length+' 只真实基金。问我基金、板块、回调风险或今日方向试试～</div></div>';
      return;
    }
    box.innerHTML=history.map(m=>{
      const who=m.role==='user'?'我':'XHQ AI';
      const cls=m.role==='user'?'u':'a';
      return '<div class="xhq-msg '+cls+'"><div class="xhq-who">'+who+
        (m.meta?' <span class="xhq-meta">'+esc(m.meta)+'</span>':'')+' <span class="xhq-ts">'+fmtTime(m.ts)+'</span></div>'+
        '<div class="xhq-bubble">'+esc(m.text).replace(/\n/g,'<br>')+'</div></div>';
    }).join('');
    box.scrollTop=box.scrollHeight;
  }
  function setStatus(s,cls){
    const el=$('xhqStatus');if(!el)return;
    el.textContent=s;el.className='xhq-status '+(cls||'');
  }
  function coolLeft(){return Math.max(0,Math.ceil((COOL_MS-(Date.now()-lastCall))/1000))}

  async function ask(q,mode){
    q=String(q||'').trim();if(!q||busy)return;
    busy=true;
    const btn=$('xhqSend');if(btn)btn.disabled=true;
    addMsg('user',q);
    const kernel=localKernel(q);
    const route=routeInfo();
    const useLLM=mode!=='local'&&(route.key||cfg.route==='freellmapi'||coolLeft()===0);

    if(!kernel.ok){
      if(mode==='local'||!useLLM){
        addMsg('a',kernel.text,'本地内核');
        setStatus('本地快照未就绪','warn');
        busy=false;if(btn)btn.disabled=false;return;
      }
      setStatus('开源模型自由对话中…','run');
      try{
        const out=await callLLM(buildPrompt(q,kernel,mode),520);
        lastCall=Date.now();
        addMsg('a',out.text,'开源基座 · '+(out.ms/1000).toFixed(1)+'s · '+out.model);
        setStatus('自由对话完成 · '+route.label,'ok');
      }catch(e){
        lastCall=Date.now();
        addMsg('a',kernel.text+'\n\n〔开源模型暂不可用：'+e.message+'〕','降级 · '+route.label);
        setStatus('开源模型暂不可用','warn');
      }
      busy=false;if(btn)btn.disabled=false;return;
    }
    if(mode==='local'||!useLLM){
      addMsg('a',kernel.text,'本地量化内核 · '+kernel.scope+' 只'+(coolLeft()?(' · 大模型冷却 '+coolLeft()+'s'):''));
      setStatus('本地内核即时完成'+(coolLeft()?(' · 开源模型 '+coolLeft()+'s 后可增强'):''),'ok');
      busy=false;if(btn)btn.disabled=false;return;
    }
    setStatus('开源模型融合推理中…','run');
    try{
      const out=await callLLM(buildPrompt(q,kernel,mode),mode==='expert'?680:520);
      lastCall=Date.now();
      const tag=(mode==='expert'?'三专家融合':'量化+开源融合')+' · '+(out.ms/1000).toFixed(1)+'s · '+out.model;
      addMsg('a',out.text,tag);
      setStatus('融合完成 · '+route.label,'ok');
    }catch(e){
      lastCall=Date.now();
      addMsg('a',kernel.text+'\n\n〔开源模型暂不可用：'+e.message+'，已自动降级为本地量化内核〕','本地降级 · '+route.label);
      setStatus('已降级本地内核 · '+String(e.message).slice(0,70),'warn');
    }
    busy=false;if(btn)btn.disabled=false;
  }

  function bind(){
    const inp=$('xhqInput'),btn=$('xhqSend');
    if(btn)btn.onclick=()=>{const v=inp.value;inp.value='';ask(v,$('xhqMode').value)};
    if(inp)inp.onkeydown=(e)=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();btn.click()}};
    const clr=$('xhqClear');if(clr)clr.onclick=()=>{history=[];try{localStorage.removeItem(STORE_KEY)}catch(e){}renderChat();setStatus('已清空对话','')};
    document.querySelectorAll('[data-xhq-q]').forEach(el=>el.onclick=()=>ask(el.getAttribute('data-xhq-q'),$('xhqMode').value));
    const routeSel=$('xhqRoute');if(routeSel){
      routeSel.value=cfg.route;
      routeSel.onchange=()=>{cfg.route=routeSel.value;saveCfg();syncCfg();setStatus('引擎已切换：'+routeInfo().label,'ok')};
    }
    const om=$('xhqOpenModel');if(om){
      om.innerHTML=OPEN_MODELS.map(m=>'<option value="'+m.id+'">'+m.name+'</option>').join('');
      om.value=cfg.openrouterModel;
      om.onchange=()=>{cfg.openrouterModel=om.value;saveCfg()};
    }
    const ok=$('xhqOpenKey');if(ok){ok.value=cfg.openrouterKey;ok.oninput=()=>{cfg.openrouterKey=ok.value.trim();saveCfg()}}
    const cu=$('xhqCustomUrl');if(cu){cu.value=cfg.customUrl;cu.oninput=()=>{cfg.customUrl=cu.value.trim();saveCfg()}}
    const cm=$('xhqCustomModel');if(cm){cm.value=cfg.customModel;cm.oninput=()=>{cfg.customModel=cm.value.trim();saveCfg()}}
    const lm=$('xhqLocalModel');if(lm){lm.value=cfg.localModel||'kilo-auto';lm.oninput=()=>{cfg.localModel=lm.value.trim();saveCfg()}}
    const ck=$('xhqCustomKey');if(ck){ck.value=cfg.customKey;ck.oninput=()=>{cfg.customKey=ck.value.trim();saveCfg()}}
    syncCfg();renderChat();renderStats();
    setInterval(()=>{
      const el=$('xhqCool');if(!el)return;
      const c=coolLeft();
      el.textContent=c?('开源限流冷却 '+c+'s'):'开源引擎就绪';
      el.className='xhq-cool '+(c?'wait':'ready');
    },1000);
  }
  function renderStats(){
    const all=data(),n=all.length||1;
    const fc=$('xhqFundCount'),kn=$('xhqKernelNum'),st=$('xhqStats');
    if(fc)fc.textContent=all.length;
    if(kn)kn.textContent=all.length+' 只基金';
    if(!st)return;
    const s=stats(all);
    const rows=[
      ['基金样本',all.length+' 只'],
      ['平均动量概率',s.prob.toFixed(1)+'%'],
      ['强信号 ≥60%',s.strong+' 只'],
      ['大回调预警',s.pull+' 只'],
      ['快照日期',(snap()&&snap().t)?new Date(snap().t).toLocaleDateString('zh-CN'):'--']
    ];
    st.innerHTML=rows.map(([k,v])=>'<div class="xhq-kv"><span>'+k+'</span><b>'+esc(v)+'</b></div>').join('');
  }
  function syncCfg(){
    const box=$('xhqByok');if(!box)return;
    box.classList.toggle('hidden',cfg.route==='pollinations');
    $('xhqOrBox').classList.toggle('hidden',cfg.route!=='openrouter');
    const lbox=$('xhqLocalBox');if(lbox)lbox.classList.toggle('hidden',cfg.route!=='freellmapi');
    $('xhqCuBox').classList.toggle('hidden',cfg.route!=='custom');
    const el=$('xhqEngine');if(el)el.textContent=routeInfo().label;
  }

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
  window.XHQ_AI={ask:ask,localKernel:localKernel,routeInfo:routeInfo,OPEN_MODELS:OPEN_MODELS,coolLeft:coolLeft};
})();
