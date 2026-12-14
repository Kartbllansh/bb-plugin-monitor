function keywordRows(data){
 if(!data.candidates)return data.items||[];
 if((data.legacy||data.demo)&&Array.isArray(data.originalIds)){const keep=new Set(data.originalIds);return data.candidates.filter(x=>keep.has(x.id));}
 const dict=data.dict||dictionary(data.topic),include=wordTest(dict.include),exclude=wordTest(dict.exclude);
 return data.candidates.filter(x=>{const sentence=x.title+' '+(x.feedLead??x.lead);const match=include(sentence);x.match=match&&!exclude(sentence)?match:'';return !!x.match;});
}
function progress(){
 if(!run)return;
 $('#progress').innerHTML='<div class="run"><div class="row"><h2>Собираем ленту</h2>'+action('cancel','Остановить','ghost')+'</div>'+run.cfg.sources.map(s=>'<div class="flow">'+logo(s)+'<b>'+editions[s]+'</b><small>'+esc(run.info[s]||'Проверяем ленты…')+'</small></div>').join('')+(run.rows.size?action('useFound','Открыть уже найденное','secondary'):'')+'</div>';
}
async function loadBody(x,signal){
 const details=await bridge('run',{type:'article',source:x.source,url:x.url},signal);
 const lead=clean(details.lead)||x.lead;
 return {...x,feedLead:x.feedLead??x.lead,...details,lead,status:details.status==='title'&&lead?'lead':details.status,issue:'',attempted:true};
}
async function readBodies(rows,signal,onProgress){
 let cursor=0,done=0;
 async function worker(){while(!signal.aborted&&cursor<rows.length){const x=rows[cursor++];try{Object.assign(x,await loadBody(x,signal));}catch(e){if(signal.aborted)return;x.issue='Не удалось загрузить текст. '+e.message;x.attempted=true;}onProgress?.(++done,rows.length);}}
 await Promise.all([worker(),worker(),worker()]);
}
function finishRun(){
 if(!run)return;run.ctl.abort();run=null;busy=false;$('#progress').hidden=true;$('#view').hidden=false;
 $('#collect').disabled=false;$('#collect').innerHTML=ico('refresh')+'Собрать новости';
}
function finishCollection(ctx,early=false){
 if(run!==ctx)return;
 const prev=ctx.previous;
 const candidates=[...ctx.rows.values()].sort((a,b)=>b.time-a.time||a.id-b.id);
 const data={version:1,demo:false,...ctx.cfg,sources:prev?.sources||ctx.cfg.sources,dict:ctx.dict,candidates,stats:{...prev?.stats,...ctx.stats},goal:'',rank:{},brief:[]};
 for(const s of ctx.cfg.sources)if(!ctx.finished.has(s)&&early)data.stats[s]={...data.stats[s],interrupted:true,warnings:data.stats[s]?.warnings||[]};
 if(prev){const old=archiveBatch();data.memo=old.memo;data.selections=old.selections;data.added=candidates.length-(prev.candidates||prev.items).length;}
 data.items=keywordRows(data);
 finishRun();const desired=aiMode;
 applyBatch(data,!!candidates.length);aiMode=desired;hero();
 if(desired&&candidates.length)semantic();
}
function finishEarly(){if(run)finishCollection(run,true);}
async function startCollection(retry=''){
 if(busy||retry&&(batch.fixture||batch.demo||!batch.sources.includes(retry)))return;
 const prev=retry?batch:null;
 const c=structuredClone(prev?{topic:prev.topic,hours:prev.hours,start:prev.start,end:prev.end,sources:[retry]}:cfg);
 const dict=prev?.dict||dictionary(c.topic);
 if(aiMode&&!clean($('#meaning').value)){notice('Опишите тему для отбора.');$('#meaning').focus();return;}
 if(!aiMode&&!split(dict.include).length){keywordPanel();return;}
 if(!retry&&c.hours){c.end=now();c.start=c.end-H*c.hours;}
 closeBox();cancelTask();
 const ctx=run={cfg:c,dict,previous:prev,rows:new Map((prev?.candidates||prev?.items||[]).map(x=>[x.url,x])),info:{},stats:{},finished:new Set(),ctl:new AbortController()};
 const signal=ctx.ctl.signal;
 busy=true;$('#progress').hidden=false;$('#collect').disabled=true;progress();
 await Promise.all(c.sources.map(async source=>{
  try{
   const result=await bridge('run',{type:'discover',source,topic:c.topic,start:c.start,end:c.end},signal);
   if(signal.aborted)return;ctx.stats[source]=result.stats;
   const fresh=[];for(const x of result.candidates)if(!ctx.rows.has(x.url)){ctx.rows.set(x.url,x);fresh.push(x);}
   const found=keywordRows({topic:c.topic,dict,candidates:fresh});
   ctx.info[source]='За период '+result.candidates.length+' · по словарю '+found.length;progress();
   await readBodies(aiMode?fresh:found,signal,(n,total)=>{ctx.info[source]='Прочитано '+n+' из '+total;progress();});
   ctx.info[source]='Проверено · за период '+result.candidates.length;ctx.finished.add(source);
  }catch(e){if(signal.aborted)return;ctx.stats[source]={failed:true,reason:e.message,warnings:[]};ctx.info[source]='Не удалось проверить';ctx.finished.add(source);}
  if(run===ctx)progress();
 }));
 if(!signal.aborted)finishCollection(ctx);
}
async function retryArticle(btn,id){
 if(batch.fixture||batch.demo||busy)return;
 const context=batch;const x=(batch.candidates||batch.items).find(r=>r.id===id);if(!x)return;
 btn.disabled=true;
 try{const updated=await loadBody(x);if(context!==batch)return;
  if(({full:4,partial:3,paywall:2,lead:1,title:0})[updated.status]<({full:4,partial:3,paywall:2,lead:1,title:0})[x.status])throw Error('Более полного текста пока нет.');
  const previous=version([x]);Object.assign(x,updated);
  if(version([x])!==previous){cancelTask();invalidateResults();if(aiMode)updateSelection();}
  persist();drawFeed();notice(statusText[x.status]);
 }catch(e){notice(e.message);}finally{btn.disabled=false;}
}
