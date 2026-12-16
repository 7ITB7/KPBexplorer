'use strict';
/* AI layer. Optional: everything else in the app works without it.
   Runs on the user's own OpenRouter key, kept only in this browser's storage.
   Answers are saved on the device, so reopening one is free and works offline.
   A monthly spending cap stops calls once it is reached. */
const AI={
  get key(){return Store.get('ai.key','')}, set key(v){Store.set('ai.key',v)},
  get model(){return Store.get('ai.model','')}, get model2(){return Store.get('ai.model2','')},
  get cap(){return +Store.get('ai.cap',2)},
  month(){const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')},
  spent(){const s=Store.get('ai.spent',{}); return s.m===this.month()?s.usd:0},
  addSpend(usd){const s={m:this.month(),usd:this.spent()+(usd||0)}; Store.set('ai.spent',s); return s.usd},
  ready(){return !!this.key},
  models:null,
  async loadModels(){ if(this.models) return this.models;
    try{const r=await fetch('https://openrouter.ai/api/v1/models'); const d=await r.json();
      const keep=/^(google|anthropic|openai|deepseek|meta-llama|mistralai|qwen|x-ai|moonshotai)\//;
      this.models=(d.data||[]).filter(m=>keep.test(m.id)&&!/:free$|image|audio|embed|vision-preview|search/.test(m.id)&&(m.context_length||0)>=32000&&m.pricing)
        .map(m=>({id:m.id,name:m.name||m.id,in:+m.pricing.prompt*1e6,out:+m.pricing.completion*1e6})).filter(m=>m.in>0&&m.in<6)
        .sort((a,b)=>a.in-b.in);
    }catch(e){this.models=[]}
    return this.models },
  /* sensible defaults picked from the live list: a fast Gemini Flash, and a different family for the second opinion */
  async defaults(){const L=await this.loadModels(), ids=L.map(m=>m.id);
    const ver=id=>{const m=id.match(/(\d+(?:\.\d+)?)/); return m?+m[1]:0};
    const best=re=>ids.filter(id=>re.test(id)).sort((a,b)=>ver(b)-ver(a))[0];
    const a=best(/^google\/gemini-[\d.]+-flash$/)||'google/gemini-2.5-flash';
    const b=best(/^anthropic\/claude-(?:haiku-[\d.]+|[\d.]+-haiku)$/)||best(/^openai\/gpt-[\d.]+-mini$/)||a;
    return [a,b]},
  async pick(second){ let m=second?this.model2:this.model; if(m) return m; const d=await this.defaults(); return second?d[1]:d[0] },
  /* cache */
  ck(k){return 'aic.'+k},
  cached(k){const c=Store.get('aicache',{}); return c[k]||null},
  remember(k,v){const c=Store.get('aicache',{}); c[k]={v,t:Date.now()}; const ks=Object.keys(c); if(ks.length>160){ks.sort((a,b)=>c[a].t-c[b].t).slice(0,ks.length-160).forEach(x=>delete c[x])} Store.set('aicache',c)},
  /* one call. msgs: [{role,content}]. Returns text. Throws Error with a plain message. */
  async call(msgs,o={}){
    if(!this.key) throw new Error('Add your OpenRouter key in AI settings first.');
    if(this.spent()>=this.cap) throw new Error(`This month's AI cap of $${this.cap.toFixed(2)} is reached. You can raise it in AI settings.`);
    const model=o.model||await this.pick(o.second);
    const body={model,messages:msgs,max_tokens:o.max||1400,temperature:o.temp==null?0.4:o.temp,usage:{include:true}};
    if(o.json) body.response_format={type:'json_object'};
    let r; try{ r=await fetch('https://openrouter.ai/api/v1/chat/completions',{method:'POST',headers:{'Authorization':'Bearer '+this.key,'Content-Type':'application/json','HTTP-Referer':location.origin,'X-Title':"KP's Biblical History Explorer"},body:JSON.stringify(body)}) }
    catch(e){ throw new Error('Could not reach OpenRouter. Check the connection, and that the key in AI settings is right.') }
    let d=null; try{d=await r.json()}catch(e){}
    if(!r.ok||!d||d.error){const m=d&&d.error&&d.error.message||('OpenRouter answered '+r.status);
      throw new Error(r.status===401?'OpenRouter did not accept the key. Check it in AI settings.':r.status===402?'Your OpenRouter account is out of credit.':m)}
    const u=d.usage||{}; let cost=u.cost; if(cost==null){const L=this.models||[], m=L.find(x=>x.id===model); cost=m?((u.prompt_tokens||0)*m.in+(u.completion_tokens||0)*m.out)/1e6:0}
    this.addSpend(cost); this.meter();
    const t=d.choices&&d.choices[0]&&d.choices[0].message&&d.choices[0].message.content||'';
    return {text:t,model,cost};
  },
  async json(msgs,o={}){const r=await this.call(msgs,Object.assign({json:true},o)); let t=r.text.trim().replace(/^```(?:json)?\s*|\s*```$/g,'');
    const i=t.indexOf('{'), j=t.lastIndexOf('}'); if(i>=0&&j>i) t=t.slice(i,j+1);
    try{return Object.assign(JSON.parse(t),{_model:r.model,_cost:r.cost})}catch(e){throw new Error('The AI answer came back garbled. Try again.')}},
  meter(){const el=$('#ai-meter'); if(el) el.innerHTML=aiMeterHTML()}
};
const shortModel=id=>String(id||'').split('/').pop().replace(/-/g,' ');
function aiMeterHTML(){const s=AI.spent(), c=AI.cap, p=Math.min(100,c?s/c*100:0); return `<div class="meter"><i style="width:${p}%"></i></div><div class="lbl" style="margin-top:6px">$${s.toFixed(3)} of $${c.toFixed(2)} used this month</div>`}
/* a short line under tools that need AI when no key is set */
function aiNeedHTML(what){return `<div class="ai-need"><b>${esc(what)} uses AI.</b> It runs on your own OpenRouter key, so it costs you a few cents at most and nothing is shared with this app. <button class="lnk" data-act="aiset">Set up AI</button></div>`}
/* settings */
ACT.aiset=()=>Sheet.open({title:'AI settings',full:true,render(el){
  el.innerHTML=`<div class="prose"><p>The AI tools (Examine, Hunt, Tribunal) run on your own <b>OpenRouter</b> key. Make one free at openrouter.ai, add a few dollars of credit, and paste the key here. It stays in this browser only.</p></div>
  <div class="lbl" style="margin:14px 0 6px">OpenRouter key</div>
  <div class="row"><input id="ai-k" class="inp" type="password" autocomplete="off" placeholder="sk-or-…" value="${esc(AI.key)}" style="flex:1"><button class="btn" data-act="aikeysave">Save</button></div>
  <div class="lbl" style="margin:18px 0 6px">Monthly cap</div>
  <div class="row"><input id="ai-cap" class="inp" type="number" min="0" step="0.5" value="${AI.cap}" style="width:110px" data-chg="aicap"><span class="sub" style="margin:0">dollars a month. Calls stop when it is reached.</span></div>
  <div id="ai-meter" style="margin-top:10px">${aiMeterHTML()}</div>
  <div class="lbl" style="margin:20px 0 6px">Main model</div><select id="ai-m1" class="inp" data-chg="aimodel" data-k="1"><option>Loading the model list…</option></select>
  <div class="lbl" style="margin:16px 0 6px">Second opinion (the Skeptic)</div><select id="ai-m2" class="inp" data-chg="aimodel" data-k="2"><option>Loading…</option></select>
  <p class="note">A different maker for the Skeptic keeps the two from simply agreeing with each other. Prices are per million tokens; one Examine costs about a cent on the defaults.</p>
  <div class="row" style="margin-top:14px"><button class="btn sm" data-act="aiclear">Clear saved AI answers</button><span class="sub" style="margin:0">${Object.keys(Store.get('aicache',{})).length} saved</span></div>`;
  (async()=>{const L=await AI.loadModels(), d=await AI.defaults();
    const opts=cur=>L.length?L.map(m=>`<option value="${esc(m.id)}" ${m.id===cur?'selected':''}>${esc(m.name)} · $${m.in.toFixed(2)} in / $${m.out.toFixed(2)} out</option>`).join(''):`<option value="${esc(cur)}">${esc(cur)}</option>`;
    const a=$('#ai-m1'), b=$('#ai-m2'); if(a) a.innerHTML=opts(AI.model||d[0]); if(b) b.innerHTML=opts(AI.model2||d[1]);
    if(!L.length&&a) a.insertAdjacentHTML('afterend','<p class="note">Could not load the model list right now. The defaults will be used.</p>')})();
}});
ACT.aikeysave=()=>{const v=($('#ai-k').value||'').trim(); AI.key=v; toast(v?'Key saved on this device':'Key removed')};
ACT.aicap=el=>{Store.set('ai.cap',Math.max(0,+el.value||0)); AI.meter()};
ACT.aimodel=el=>{Store.set(el.dataset.k==='1'?'ai.model':'ai.model2',el.value); toast('Model saved')};
ACT.aiclear=()=>{Store.set('aicache',{}); toast('Saved AI answers cleared'); Sheet.redraw()};

/* light markdown for AI answers: paragraphs, bold, bullet lines, [n] citations */
function aiMD(t,cite){return String(t||'').split(/\n{2,}/).map(p=>{let h=esc(p.trim()).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/\*(.+?)\*/g,'<i>$1</i>');
  if(cite) h=h.replace(/\[(\d{1,2})\]/g,(m,n)=>cite(+n)||m);
  if(/^(- |• )/m.test(p)) return '<ul>'+h.split(/\n/).map(l=>'<li>'+l.replace(/^(- |• )/,'')+'</li>').join('')+'</ul>';
  return '<p>'+h.replace(/\n/g,'<br>')+'</p>'}).join('')}

/* ---------- Tribunal: why the Bibles disagree on one verse ---------- */
async function vTribunal(el,b,c,v){
  const key='trib.'+b+'.'+c+'.'+v, hit=AI.cached(key);
  const head=`<p class="sub" style="margin-top:2px">Every Bible in the app, the original words and the dictionary go before the AI. It reports where the translations split, what the original allows, and anything hidden in the wording, kept apart from what is certain.</p>`;
  if(hit){el.innerHTML=head+tribHTML(hit.v)+`<div class="row" style="margin-top:12px"><button class="btn sm" data-act="tribrun" data-re="1">Ask again</button></div>`;return}
  el.innerHTML=head+(AI.ready()?`<button class="btn pri" data-act="tribrun">Hold the tribunal</button><p class="note">Costs about a cent. The answer is saved on this device.</p>`:aiNeedHTML('The Tribunal'));
}
ACT.tribrun=async el=>{const o=Sheet.top(), b=o.b, c=o.c, v=o.v, box=$('#vp'); const key='trib.'+b+'.'+c+'.'+v;
  box.innerHTML='<div class="think"><i></i><span>Gathering the Bibles and the original words…</span></div>';
  try{
    const lines=[]; for(const t of TRO){ if(!hasBook(t,b)) continue; const x=await verseText(t,b,c,v); if(x) lines.push(`${t} (${TRI[t][0]}, ${TRI[t][1]}): ${x}`) }
    let words=''; if(BI[b]<66){const d=await J(`il/${b}.json`), ws=d&&d[c-1]&&d[c-1][v-1]; if(ws) words=ws.map(w=>`${w[0]} [${w[1]}] = "${w[2]}" (${w[3]})`).join('; ')}
    box.querySelector('span').textContent='The tribunal is sitting…';
    const sys=`You are a careful textual scholar of Hebrew, Aramaic, Greek and Latin Bibles. You explain to a curious non-specialist why Bible translations of one verse differ. Use only the evidence given plus standard lexical knowledge. Separate what is certain from what is interpretation, and label any hidden-meaning idea (wordplay, number, acrostic, double sense) as "possible" unless it is widely recognized. Never invent manuscript readings. Answer in JSON.`;
    const user=`Verse: ${refStr(b,c,v)}\n\nTranslations:\n${lines.join('\n')}\n\nOriginal words (word [transliteration] = gloss (Strong's)):\n${words||'not available for this book'}\n\nReturn JSON: {"summary":"one or two plain sentences on the main difference, or that they agree","splits":[{"word":"original word","translit":"…","choices":"which Bibles say what","range":"what the word can mean","best":"most defensible reading and why"}],"hidden":[{"idea":"…","status":"recognized|possible|unlikely","why":"…"}],"literal":"your own very literal English rendering"}. At most 4 splits and 3 hidden items.`;
    const r=await AI.json([{role:'system',content:sys},{role:'user',content:user}],{max:1600});
    AI.remember(key,r); if(Sheet.top()===o&&o.tab==='trib') Sheet.redraw();
  }catch(e){box.innerHTML=`<p class="note err">${esc(e.message)}</p><button class="btn sm" data-act="tribrun">Try again</button>`}
};
function tribHTML(r){let h=`<div class="ai-card"><div class="lbl">The finding</div><p class="lead">${esc(r.summary||'')}</p>`;
  if(r.literal) h+=`<div class="lbl" style="margin-top:12px">Word for word</div><p class="lit">${esc(r.literal)}</p>`; h+='</div>';
  (r.splits||[]).forEach(s=>{h+=`<div class="ai-card split"><h3>${esc(s.word||'')} <em>${esc(s.translit||'')}</em></h3><p><b>The Bibles:</b> ${esc(s.choices||'')}</p><p><b>It can mean:</b> ${esc(s.range||'')}</p><p><b>Best reading:</b> ${esc(s.best||'')}</p></div>`});
  if((r.hidden||[]).length) h+=`<div class="lbl" style="margin:16px 0 8px">Hidden in the wording</div>`+r.hidden.map(x=>`<div class="ai-card hid"><span class="tag ${x.status==='recognized'?'g':x.status==='possible'?'b':''}">${esc(x.status||'')}</span><p style="margin-top:6px"><b>${esc(x.idea||'')}</b></p><p>${esc(x.why||'')}</p></div>`).join('');
  return h+`<p class="sub" style="margin-top:10px">AI reading by ${esc(shortModel(r._model))}. Check it against the Words tab before relying on it.</p>`}
