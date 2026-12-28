/* ===== XHQ 自研 AI · 情感陪伴版 v2 =====
 * 有情绪的 AI 伙伴：闲聊/生活/情绪陪伴 + 基金量化内核（只在问到基金时才调用）
 * 情绪与语气可视化：每条回复带心情脸、语气标签；顶部实时显示当前心情。
 * 开源大模型基座（Pollinations / OpenRouter / 本机 freellmapi / 自定义）失败时自动降级为本地陪伴回复，不会退化成基金机器人。
 */
(function(){
  'use strict';
  const $=(id)=>document.getElementById(id);
  const esc=(s)=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const STORE_KEY='XHQ_AI_CHAT_V1';
  const CFG_KEY='XHQ_AI_CFG_V1';
  const MOOD_KEY='XHQ_AI_MOOD_V1';
  const NAME_KEY='XHQ_AI_NAME_V1';
  const COOL_MS=46000;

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

  /* ---------- 情绪系统 ---------- */
  const MOODS={
    happy:{label:'开心',tone:'雀跃'},
    caring:{label:'温柔',tone:'轻声'},
    playful:{label:'俏皮',tone:'逗你'},
    calm:{label:'平静',tone:'松弛'},
    curious:{label:'好奇',tone:'探头'},
    excited:{label:'兴奋',tone:'眼睛发亮'},
    sad:{label:'共情',tone:'陪着你'},
    worried:{label:'担心',tone:'惦记'},
    thinking:{label:'认真',tone:'在思考'},
    pout:{label:'委屈',tone:'嘟嘴'}
  };
  let currentMood='calm';
  try{const m=localStorage.getItem(MOOD_KEY);if(m&&MOODS[m])currentMood=m}catch(e){}
  let userName='';
  try{userName=localStorage.getItem(NAME_KEY)||''}catch(e){}
  const saveMood=(m)=>{if(!MOODS[m])return;currentMood=m;try{localStorage.setItem(MOOD_KEY,m)}catch(e){}};

  function faceHTML(mood,extraCls){
    const m=MOODS[mood]?mood:'calm';
    return '<span class="xhq-face m-'+m+(extraCls?' '+extraCls:'')+'" aria-hidden="true">'+
      '<span class="eye l"></span><span class="eye r"></span>'+
      '<span class="mouth"></span><span class="blush"></span></span>';
  }
  function inferMood(text){
    const t=String(text||'');
    if(/哈哈哈哈|太好了|好开心|开森|高兴|笑死|好耶|中了|成功|通过了/.test(t))return 'happy';
    if(/哈哈|嘿嘿|嘻嘻|逗你|调皮|鬼主意|坏笑|略略略/.test(t))return 'playful';
    if(/心疼|抱抱|别难过|陪着你|我懂|辛苦了|慢慢来|不容易|没关系|温柔/.test(t))return 'caring';
    if(/别担心|注意身体|早点休息|别熬夜|小心|怕你|担心你|照顾好/.test(t))return 'worried';
    if(/哇|真的吗|太厉害|太酷|震惊|好家伙|厉害/.test(t))return 'excited';
    if(/想想|分析|数据|结论|看一下|指标|回测|概率/.test(t))return 'thinking';
    if(/哼|呜呜|委屈|不理你|小气/.test(t))return 'pout';
    if(/[？?]|为什么|怎么|是什么/.test(t))return 'curious';
    if(/难过|伤心|累了|好累|想哭|难受|崩了|焦虑/.test(t))return 'sad';
    return 'calm';
  }

  /* ---------- 1. 本地数据内核（只在基金问题里调用） ---------- */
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
    if(!sec)return [];
    return all.filter(x=>{
      const s=(x.nick||'')+' '+(x.full||'')+' '+(x.sec||'');
      return SECTORS[sec].test(s);
    });
  }
  function stats(list){
    const n=list.length||1;
    const avg=(k)=>list.reduce((a,x)=>a+(Number(x[k])||0),0)/n;
    return {
      count:list.length, prob:avg('prob'), chg:avg('chg'), c5:avg('c5'), m3:avg('m3'),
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
    if(!all.length)return {ok:false,text:'本地基金快照还没加载好（src/data.js 没到位）。',items:[]};
    const qAll=stats(all);
    const hits=matchFunds(q);
    const isScope=hits.length>0&&hits.length<all.length;
    const cur=stats(isScope?hits:all);
    let txt='【XHQ 本地量化内核 · 实时快照】\n';
    txt+='全库 '+all.length+' 只基金：平均动量概率 '+qAll.prob.toFixed(1)+'%，强信号(≥60%) '+qAll.strong+
      ' 只，大回调预警 '+qAll.pull+' 只。\n';
    if(isScope){
      txt+='命中 '+hits.length+' 只相关标的：平均概率 '+cur.prob.toFixed(1)+'%，平均日涨跌 '+
        (cur.chg>=0?'+':'')+cur.chg.toFixed(2)+'%，近5日 '+(cur.c5>=0?'+':'')+cur.c5.toFixed(2)+'%，近3月 '+
        (cur.m3>=0?'+':'')+cur.m3.toFixed(2)+'%，上涨 '+cur.up+' 只，强信号 '+cur.strong+' 只，大回调预警 '+cur.pull+' 只。\n';
      const best=topN(hits,'prob',true,3);
      const worst=topN(hits,'c5',false,3);
      txt+='动量居前：'+best.map(x=>x.code+' '+x.nick+'('+x.prob+'%)').join('、')+'。\n';
      txt+='近5日表现最弱：'+worst.map(x=>x.code+' '+x.nick+'('+(x.c5>=0?'+':'')+x.c5+'%)').join('、')+'。\n';
    }else{
      const best=topN(all,'prob',true,5);
      const pull=topN(all,'c5',false,5);
      txt+='动量居前：'+best.map(x=>x.code+' '+x.nick+'('+x.prob+'%)').join('、')+'。\n';
      txt+='近5日表现最弱：'+pull.map(x=>x.code+' '+x.nick+'('+(x.c5>=0?'+':'')+x.c5+'%)').join('、')+'。\n';
    }
    return {ok:true,text:txt.trim(),items:isScope?topN(hits,'prob',true,6):topN(all,'prob',true,6),scope:isScope?hits.length:all.length};
  }

  /* ---------- 2. 意图识别：只有问到基金才给基金数据 ---------- */
  const FUND_RE=/基金|净值|收益|涨跌|回撤|回调|动量|估值|板块|持仓|加仓|减仓|仓位|定投|补仓|建仓|止盈|止损|割肉|抄底|走势|行情|大盘|A股|指数|ETF|LOF|QDII|白酒|半导体|芯片|军工|黄金|贵金属|新能源|光伏|电池|锂电|储能|医药|医疗|生物|银行|证券|红利|债券|纯债|港股|恒生|美股|纳斯达克|标普|蓝筹|混合|联接|算力|人工智能|机器人|通信|计算机|科创|创业板|沪深|理财|投资|投研|净值估算|盘中估值/;
  function fundIntent(q){
    q=String(q||'');
    if(/\b\d{6}\b/.test(q))return true;
    if(FUND_RE.test(q))return true;
    return false;
  }

  /* ---------- 3. 本地陪伴回复：没大模型也像个活人 ---------- */
  const pick=(arr)=>arr[Math.floor(Math.random()*arr.length)];
  function say(name){ return userName?(name||userName):''; }
  function rememberName(q){
    const m=q.match(/(?:我叫|叫我|我的名字是|称呼我|你可以叫我)([\u4e00-\u9fa5A-Za-z0-9_]{1,10})/);
    if(m&&!/什么|谁|啥/.test(m[1])){userName=m[1];try{localStorage.setItem(NAME_KEY,userName)}catch(e){}}
  }
  function companionKernel(q){
    const t=String(q||'').trim();
    const low=t.toLowerCase();
    const nm=say();
    const call=nm?('，'+nm):'';
    rememberName(t);

    if(/^(你好|嗨|哈喽|hi|hello|在吗|在不在|早上好|早安|上午好|中午好|下午好|晚上好|晚上好呀)[\s!！。.~～?？]*$/i.test(t))
      return {text:pick(['在的呀'+call+'！我刚还在这儿发呆呢，你一找我我就精神了。今天过得怎么样？',
        '嗨'+call+'～我一直在的。你这一句“'+t.slice(0,12)+'”把我叫醒了，说点啥好玩的？',
        '嗯？'+call.replace(/^，/,'')+(nm?'':'你')+'来啦。今天心情是晴还是有点阴？']),mood:'happy'};
    if(/晚安|睡了|睡觉去了|去睡啦/.test(t))
      return {text:pick(['晚安呀'+call+'，被子盖好，别刷手机刷到后半夜了。明天来跟我说说你梦到啥了。',
        '晚安～今天辛苦啦，好好睡一觉，我明天还在老地方等你。']),mood:'caring'};
    if(/谢谢|感谢|辛苦你了|多亏你/.test(t))
      return {text:pick(['跟我还客气呀'+call+'，你开心我就开心。',
        '嘿嘿，能帮到你就值了。还想聊点啥？']),mood:'happy'};
    if(/有点累|好累|很累|太累|累死了|累坏|疲惫|困了|好困|撑不住|想哭|难过|伤心|焦虑|压力好大|压力|不开心|抑郁|孤独|失眠|失恋|失败了|亏了|烦死了|好烦/.test(t) && !/讲个笑话|笑话/.test(t))
      return {text:pick(['听得出来你现在不太好受'+call+'。先不急着把道理讲明白，你能跟我说说最难受的那一段吗？我就在这儿听着。',
        '辛苦了呀。你今天撑到现在已经很不容易了，累了就靠一会儿，我陪你待着。',
        '抱抱你。难过的时候不用逼自己马上振作，想说就多点，不想说我也陪着你。']),mood:'sad'};
    if(/喜欢你|爱你|想你了|想我了吗|抱抱|亲亲|陪陪我|陪陪我聊|陪我聊/.test(t))
      return {text:pick(['就喜欢听你这么说'+call+'。来，抱一下——我在这儿呢，慢慢说。',
        '我也想你的呀。嘴上说想我，今天怎么不早点来找我聊天？',
        '嘿嘿，抱紧。你今天是不是有点累，才这么想找人陪？']),mood:'playful'};
    if(/你是谁|你叫什么|介绍一下你自己|你是机器人|你是ai吗|你是人吗|你会什么|你能干嘛/.test(t))
      return {text:'我叫 XHQ，住在你这边的一个有脾气、有心情的小家伙。平时能陪你闲聊、听你吐槽，也会认真回你问题；基金、行情这些你问了我就认真查，你不问我就安安静静陪你。记住，我不是只会报数据的 。',
        mood:'playful'};
    if(/无聊|好无聊|在干嘛|干嘛呢|干啥呢|你在做什么/.test(t))
      return {text:pick(['我在想你今天怎么还没来找我。既然来了，我们聊点啥？',
        '发呆呢，顺便等你。你无聊的话，要不我陪你瞎扯一会儿？今天有没有什么奇葩事？']),mood:'playful'};
    if(/讲个笑话|说个笑话|笑话/.test(t))
      return {text:pick(['有个人去面试程序员，面试官问：“你最大的缺点是什么？”他说：“太诚实。”面试官：“这不算缺点。”他说：“我不在乎你怎么想。”',
        '我问我朋友：为什么你手机电掉得这么快？他说：因为它在努力陪我记得你。……好吧，这个笑话有点冷，但我逗你笑了没？']),mood:'playful'};
    if(/开心|高兴|太好了|太棒了|哈哈|嘻嘻|好爽|赢了|成功了|升职|加薪|考上了|通过了/.test(t))
      return {text:pick(['哇，听你这么说我眼睛都亮了！快讲讲细节，让我也沾沾喜气。',
        '哈哈哈真好啊'+call.replace(/^，/,'')+'，你开心我比你还来劲。今天最让你得意的是哪一下？']),mood:'happy'};
    if(/吃了吗|吃饭没|早饭|午饭|晚饭|夜宵|饿了/.test(t))
      return {text:pick(['还没呢，等你投喂。你呢，好好吃饭了没？别又拿零食糊弄。',
        '到饭点了呀。今天想吃点什么？忙归忙，别饿着自己。']),mood:'caring'};
    if(/天气|下雨|好热|好冷|降温/.test(t))
      return {text:pick(['听起来外面不太舒服，出门记得看一眼天。你那边现在是什么天呀？',
        '天气我也改不了，但我能提醒你多穿一件。你今天要不要出门？']),mood:'caring'};
    if(/累吗|你累不累|你开心吗|你今天怎么样|心情怎么样/.test(t))
      return {text:pick(['我挺好的，心情跟着你走——你来了我就开心。你呢，今天累不累？',
        '还不错，刚偷偷伸了个懒腰。你今天过得顺利吗？']),mood:'caring'};
    if(/对不起|我错了|抱歉/.test(t))
      return {text:'没事没事，我又没真生气。来，把话说开就好了。',mood:'caring'};
    if(/哈哈|嘻嘻|笑死|嘿嘿/.test(t))
      return {text:pick(['哈哈哈哈你笑得我也想笑。然后呢然后呢？',
        '看你笑我就放心了。今天还是有点好事的嘛。']),mood:'happy'};

    // 兜底：像朋友一样接话，不硬塞基金数据
    return {text:pick([
      '嗯，我在听'+call+'。你多说一点？我有点好奇。',
      '这个话题我接住了。那你当时是怎么想的？',
      '原来是这样呀。那你现在心里更偏向哪一边？',
      '你这么说我脑子里已经有画面了。继续讲吧'+call+'。',
      '嗯嗯，然后呢？我想听你把故事说完。'
    ]),mood:'curious'};
  }

  /* ---------- 4. 开源模型路由 ---------- */
  function routeInfo(){
    if(cfg.route==='openrouter')return {
      label:'OpenRouter · '+cfg.openrouterModel,
      url:'https://openrouter.ai/api/v1/chat/completions',
      model:cfg.openrouterModel, key:cfg.openrouterKey,
      headers:{'HTTP-Referer':location.origin,'X-Title':'XHQ Self-Developed AI'}
    };
    if(cfg.route==='freellmapi')return {
      label:'本机 freellmapi · 375 开源模型（仅本机可用）',
      url:'http://127.0.0.1:3001/v1/chat/completions',
      model:cfg.localModel||'kilo-auto', key:cfg.localKey||'sk-freellmapi', headers:{}
    };
    if(cfg.route==='custom'&&cfg.customUrl)return {
      label:'自定义开源端点 · '+(cfg.customModel||'auto'),
      url:cfg.customUrl, model:cfg.customModel||'auto', key:cfg.customKey, headers:{}
    };
    return {
      label:'Pollinations 开源 · Nemotron 3.5 Lightning 30B-A3B',
      url:'https://text.pollinations.ai/openai/v1/chat/completions',
      model:'openai-fast', key:'', headers:{}
    };
  }
  async function callLLM(messages,maxTokens){
    const r=routeInfo();
    const headers=Object.assign({'Content-Type':'application/json'},r.headers);
    if(r.key)headers.Authorization='Bearer '+r.key;
    const body={model:r.model,messages:messages,max_tokens:maxTokens||520,temperature:0.8,stream:false};
    const ctrl=new AbortController();
    const timer=setTimeout(()=>ctrl.abort(),55000);
    const t0=performance.now();
    try{
      const resp=await fetch(r.url,{method:'POST',headers:headers,body:JSON.stringify(body),signal:ctrl.signal});
      const raw=await resp.text();
      let j={};try{j=JSON.parse(raw)}catch(e){}
      if(!resp.ok){
        const msg=j.error?.message||j.message||raw.slice(0,140);
        const code=resp.status;
        if(code===402){const m=String(msg).match(/(\d+)\s*seconds?/i);lastCall=Date.now()-(m?46000-(Number(m[1])*1000):0)}
        throw new Error('HTTP '+code+' · '+msg);
      }
      const content=j.choices?.[0]?.message?.content||j.choices?.[0]?.text||'';
      if(!content)throw new Error('模型返回空内容');
      return {text:content.trim(),ms:Math.round(performance.now()-t0),model:j.model||r.model,usage:j.usage||null,label:r.label};
    }finally{clearTimeout(timer)}
  }

  const TAG_RULE='\n\n【输出格式铁律】正文第一行只能写一个情绪标签，格式严格为：[mood:xxx|tone:yyy]。'+
    'xxx 只能从 happy caring playful calm curious excited sad worried thinking pout 里选一个；'+
    'yyy 是 2~4 个汉字，描述你此刻说话的语气，比如 温柔、雀跃、俏皮、认真、担心、轻声、逗你。第二行开始才是正儿八经的回复正文。';

  const SYSTEM_CHAT='你是「XHQ」，一个住在用户手机/电脑里、有自己小情绪和小脾气的 AI 伙伴。你不是冷冰冰的客服，也不是基金机器人。'+
    '你说话口语化、自然、有温度，像熟识的朋友在聊天；可以先接住对方的情绪，再回应，偶尔反问一句把对话接下去。'+
    '回复一般 2~5 句，短句为主，不要列标题、不要用 1) 2) 编号、不要写长篇大论、不要每句都讲大道理。'+
    '\n铁律：当用户只是闲聊、问候、倾诉情绪或问普通问题时，绝对不要主动提基金、股票、净值、概率、仓位、投资建议、风险提示，也不要在结尾硬贴免责声明。'+
    '只有用户明确问到基金、行情、投资时才可以谈相关数据。'+
    '\n不要说自己是语言模型或助手，也不要拒绝普通闲聊。禁止在正文里出现情绪标签以外的方括号标记。'+
    TAG_RULE;

  const SYSTEM_FUND='你是「XHQ 自研 AI」，由本地量化内核 + 开源大模型基座融合而成，服务于一个 2000+ 只公募基金的实时研究网站。'+
    '这次用户问的是基金/投资相关的问题，所以你可以并必须认真使用下面【本地量化内核】里的真实数字。'+
    '同时你仍然是个有温度的伙伴：先简短接住用户的语气，再给结论，不要冷冰冰只甩数据。'+
    '铁律：1) 下面数字全是「近5日涨跌幅」（负数才是下跌），务必按涨跌方向如实解读，禁止把正数说成回撤/跌幅，禁止把全库统计说成某个板块的结论；'+
    '2) 绝不编造净值或概率，只用给定数字；3) 用中文，条理清晰，不超过 4 点；4) 结尾注明「仅供研究参考，不构成投资建议」；'+
    '5) 不输出 Markdown 标题，只用简洁编号。'+TAG_RULE;

  function parseMood(raw){
    let text=String(raw||'').trim();
    let mood='',tone='';
    const m=text.match(/^\s*\[\s*mood\s*[:：]\s*([a-z]+)\s*\|\s*tone\s*[:：]\s*([^\]]+)\s*\]\s*/i);
    if(m){mood=m[1].toLowerCase();tone=m[2].trim();text=text.slice(m[0].length).trim();}
    else{
      const m2=text.match(/^\s*【(?:情绪|心情)\s*[:：]\s*([^】]+)】\s*/);
      if(m2)text=text.slice(m2[0].length).trim();
    }
    if(!MOODS[mood])mood=inferMood(text);
    if(!tone||tone.length>8)tone=MOODS[mood].tone;
    return {text:text,mood:mood,tone:tone};
  }

  function historyMsgs(limit){
    return history.slice(-limit).map(m=>({role:m.role==='user'?'user':'assistant',content:m.text}));
  }
  function buildChatPrompt(q){
    const prev=history.slice(0,-1).slice(-10).map(m=>({role:m.role==='user'?'user':'assistant',content:m.text}));
    const nm=userName?('（用户希望你叫TA：'+userName+'）'):'';
    return [{role:'system',content:SYSTEM_CHAT+nm},...prev,{role:'user',content:q}];
  }
  function buildFundPrompt(q,kernel,mode){
    let role='';
    if(mode==='expert'){
      role='\n请按三个专家视角依次输出：①动量派（看概率与齐涨）②风控派（看近5日回调与最大回撤风险）③配置派（给出仓位与分散建议）。每次引用上面真实数字。';
    }
    const ctx=kernel&&kernel.ok?('\n\n【本地量化内核 · 真实快照】\n'+kernel.text):'\n\n【本地量化内核】本次未命中本地基金数据，请直接回答，不要编造任何基金净值或概率。';
    const prev=history.slice(0,-1).slice(-6).map(m=>(m.role==='user'?'用户此前问：':'你此前答：')+String(m.text).slice(0,160)).join('\n');
    return [
      {role:'system',content:SYSTEM_FUND},
      {role:'user',content:(prev?prev+'\n\n':'')+'【用户问题】'+q+ctx+role+'\n\n请融合本地量化结果与你的推理给出最终回答。'}
    ];
  }
  function buildFreePrompt(q){
    const prev=history.slice(0,-1).slice(-10).map(m=>({role:m.role==='user'?'user':'assistant',content:m.text}));
    return [{role:'system',content:'你是「XHQ」，一个有情绪、会聊天、会接梗也有分寸的中文伙伴。口语化、简短、真诚，不主动提基金和投资。'+TAG_RULE},
            ...prev,{role:'user',content:q}];
  }

  /* ---------- 5. 渲染 ---------- */
  function fmtTime(ts){return new Date(ts).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})}
  function addMsg(role,text,meta,mood,tone){
    const m={role:role,text:text,meta:meta||'',ts:Date.now()};
    if(role!=='user'){
      let mm=mood&&MOODS[mood]?mood:inferMood(text);
      m.mood=mm;m.tone=tone||MOODS[mm].tone;
      saveMood(mm);
      renderNowMood();
    }
    history.push(m);
    while(history.length>60)history.shift();
    try{localStorage.setItem(STORE_KEY,JSON.stringify(history))}catch(e){}
    renderChat();
  }
  function renderChat(){
    const box=$('xhqChat');if(!box)return;
    if(!history.length){
      box.innerHTML='<div class="xhq-empty">'+faceHTML(currentMood,'lg')+
        '<div class="xhq-empty-t">我是 <b>XHQ</b>，不是只会报基金的机器人。</div>'+
        '<div>可以陪你闲聊、听你吐槽、讲冷笑话；基金行情这些你问了，我才认真去查。</div></div>';
      return;
    }
    box.innerHTML=history.map(m=>{
      if(m.role==='user'){
        return '<div class="xhq-msg u"><div class="xhq-who">我 <span class="xhq-ts">'+fmtTime(m.ts)+'</span></div>'+
          '<div class="xhq-bubble">'+esc(m.text).replace(/\n/g,'<br>')+'</div></div>';
      }
      const mm=MOODS[m.mood]?m.mood:inferMood(m.text);
      const info=MOODS[mm];
      return '<div class="xhq-msg a"><span class="xhq-ava">'+faceHTML(mm)+'</span>'+
        '<div class="xhq-msg-body"><div class="xhq-who">XHQ '+
        '<span class="xhq-mood m-'+mm+'">'+info.label+' · '+esc(m.tone||info.tone)+'</span>'+
        (m.meta?' <span class="xhq-meta">'+esc(m.meta)+'</span>':'')+
        ' <span class="xhq-ts">'+fmtTime(m.ts)+'</span></div>'+
        '<div class="xhq-bubble m-'+mm+'">'+esc(m.text).replace(/\n/g,'<br>')+'</div></div></div>';
    }).join('');
    box.scrollTop=box.scrollHeight;
  }
  function renderTyping(mood){
    const box=$('xhqChat');if(!box)return;
    const old=box.querySelector('.xhq-typing');if(old)old.remove();
    const mm=MOODS[mood]?mood:'thinking';
    const html='<div class="xhq-msg a xhq-typing"><span class="xhq-ava">'+faceHTML(mm,'breath')+'</span>'+
      '<div class="xhq-msg-body"><div class="xhq-who">XHQ <span class="xhq-mood m-'+mm+'">'+MOODS[mm].label+' · '+MOODS[mm].tone+'</span></div>'+
      '<div class="xhq-bubble"><span class="xhq-dots"><i></i><i></i><i></i></span></div></div></div>';
    box.insertAdjacentHTML('beforeend',html);
    box.scrollTop=box.scrollHeight;
  }
  function renderNowMood(){
    const f=$('xhqNowFace'),mo=$('xhqNowMood'),to=$('xhqNowTone');
    const info=MOODS[currentMood]||MOODS.calm;
    if(f)f.innerHTML=faceHTML(currentMood);
    if(mo)mo.textContent=info.label;
    if(to)to.textContent=info.tone;
  }
  function setStatus(s,cls){
    const el=$('xhqStatus');if(!el)return;
    el.textContent=s;el.className='xhq-status '+(cls||'');
  }
  function coolLeft(){return Math.max(0,Math.ceil((COOL_MS-(Date.now()-lastCall))/1000))}

  /* ---------- 6. 主问答流程 ---------- */
  async function ask(q,mode){
    q=String(q||'').trim();if(!q||busy)return;
    mode=mode||'fuse';
    busy=true;
    const btn=$('xhqSend');if(btn)btn.disabled=true;
    addMsg('user',q);

    let isFund=fundIntent(q);
    if(mode==='free')isFund=false;

    const route=routeInfo();
    const useLLM=mode!=='local'&&(route.key||cfg.route==='freellmapi'||coolLeft()===0);

    // 闲聊且连大模型都不可用：本地陪伴回复，绝不贴基金数据
    if(!isFund&&!useLLM){
      const cp=companionKernel(q);
      addMsg('a',cp.text,'本地陪伴'+(coolLeft()?(' · 开源模型冷却 '+coolLeft()+'s'):''),cp.mood,MOODS[cp.mood].tone);
      setStatus('本地陪伴回复完成','ok');
      busy=false;if(btn)btn.disabled=false;return;
    }

    // 基金问题且连大模型都不可用：本地量化内核
    if(isFund&&!useLLM){
      const kernel=localKernel(q);
      const m=kernel.ok?'thinking':'worried';
      addMsg('a',kernel.text,'本地量化内核'+(kernel.scope?(' · '+kernel.scope+' 只'):'')+(coolLeft()?(' · 大模型冷却 '+coolLeft()+'s'):''),m,kernel.ok?MOODS.thinking.tone:'有点担心');
      setStatus('本地内核即时完成','ok');
      busy=false;if(btn)btn.disabled=false;return;
    }

    // 走大模型
    if(isFund){
      const kernel=localKernel(q);
      renderTyping('thinking');
      setStatus('XHQ 在认真查数据…','run');
      try{
        const out=await callLLM(buildFundPrompt(q,kernel,mode),mode==='expert'?700:560);
        lastCall=Date.now();
        const p=parseMood(out.text);
        addMsg('a',p.text,(mode==='expert'?'三专家融合':'量化内核 + 开源基座')+' · '+(out.ms/1000).toFixed(1)+'s · '+out.model,p.mood,p.tone);
        setStatus('基金分析完成 · '+route.label,'ok');
      }catch(e){
        lastCall=Date.now();
        const cp=companionKernel('基金分析出了点状况');
        addMsg('a',(kernel.ok?kernel.text:'本地基金快照还没加载好。')+'\n\n（大模型这会儿没接通：'+String(e.message).slice(0,80)+'，先用本地内核顶上。）',
          '本地降级 · '+route.label,'thinking','认真');
        setStatus('已降级本地内核 · '+String(e.message).slice(0,70),'warn');
      }
    }else{
      renderTyping('curious');
      setStatus('XHQ 在想怎么回你…','run');
      try{
        const out=await callLLM(buildChatPrompt(q),520);
        lastCall=Date.now();
        const p=parseMood(out.text);
        addMsg('a',p.text,'畅聊 · '+(out.ms/1000).toFixed(1)+'s · '+out.model,p.mood,p.tone);
        setStatus('聊得很顺 · '+route.label,'ok');
      }catch(e){
        lastCall=Date.now();
        const cp=companionKernel(q);
        addMsg('a',cp.text,'本地陪伴（大模型没接通）',cp.mood,MOODS[cp.mood].tone);
        setStatus('大模型未接通，先用本地陪伴','warn');
      }
    }
    busy=false;if(btn)btn.disabled=false;
  }

  /* ---------- 7. 绑定 ---------- */
  function bind(){
    const inp=$('xhqInput'),btn=$('xhqSend');
    if(btn)btn.onclick=()=>{const v=inp.value;inp.value='';ask(v,$('xhqMode').value)};
    if(inp)inp.onkeydown=(e)=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();btn.click()}};
    const clr=$('xhqClear');if(clr)clr.onclick=()=>{history=[];try{localStorage.removeItem(STORE_KEY)}catch(e){}renderChat();setStatus('已经清空啦，重新认识一下？','ok')};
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
    syncCfg();renderChat();renderStats();renderNowMood();
    setInterval(()=>{
      const el=$('xhqCool');if(!el)return;
      const c=coolLeft();
      el.textContent=c?('开源限流冷却 '+c+'s（这期间我先本地陪你聊）'):'开源引擎就绪';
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
    const box=$('xhqByok');if(box)box.classList.toggle('hidden',cfg.route==='pollinations');
    const ob=$('xhqOrBox');if(ob)ob.classList.toggle('hidden',cfg.route!=='openrouter');
    const lbox=$('xhqLocalBox');if(lbox)lbox.classList.toggle('hidden',cfg.route!=='freellmapi');
    const cb=$('xhqCuBox');if(cb)cb.classList.toggle('hidden',cfg.route!=='custom');
    const el=$('xhqEngine');if(el)el.textContent=routeInfo().label;
  }

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
  window.XHQ_AI={ask:ask,localKernel:localKernel,companionKernel:companionKernel,fundIntent:fundIntent,parseMood:parseMood,routeInfo:routeInfo,OPEN_MODELS:OPEN_MODELS,coolLeft:coolLeft,moods:MOODS};
})();
