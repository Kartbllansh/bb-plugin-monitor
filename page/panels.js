const option=(key,v,label,sel)=>action(key,'<span>'+esc(label)+'</span>'+(sel?ico('check'):''),'option'+(sel?' chosen':''),v);
function keywordPanel(){
 const t=cfg.topic,d=dictionary(t);
 modal('Ключевые слова','<p>'+topics[t]+'. Публикация попадёт в ленту, если в заголовке или анонсе есть хотя бы одно совпадение.</p><label for="include">Искать слова и фразы</label><textarea rows="7" id="include" maxlength="7000" placeholder="Например, электромобил*, автоваз*, BYD">'+esc(d.include)+'</textarea><div class="soft">Разделяйте запятыми или переносами строк. Звёздочка заменяет окончание слова. Регистр не важен.</div><label for="exclude">Исключить из результатов</label><textarea rows="2" id="exclude" maxlength="5000" placeholder="Например, ДТП, происшеств*">'+esc(d.exclude)+'</textarea><div class="row end">'+action('resetDict','Сбросить','ghost')+action('saveDict','Сохранить','primary')+'</div>')
}
function periodPanel(){
 const to=cfg.hours?now():cfg.end,from=cfg.hours?to-H*cfg.hours:cfg.start;
 modal('Период','<p>По времени выхода публикаций, МСК.</p><div class="tabs">'+[12,24,72].map(n=>action('quick',fmtRange({hours:n}),cfg.hours===n?'on':'',n)).join('')+'</div><div class="dual"><div><label for="from">С</label><input id="from" type="datetime-local" value="'+dt(from)+'"></div><div><label for="until">По</label><input id="until" type="datetime-local" value="'+dt(to)+'"></div></div><p class="soft" style="margin-top:12px">Свой интервал до 72 часов. В глубине архива возможны пропуски.</p><div class="row end">'+action('close','Отмена','ghost')+action('setPeriod','Применить','primary')+'</div>','timePanel');
 dialog.querySelectorAll('input').forEach(el=>el.addEventListener('input',()=>dialog.querySelectorAll('.tabs button').forEach(b=>b.classList.remove('on'))))
}
function sourcePanel(){
 modal('Издания',allKeys.map(s=>'<label class="choice"><span>'+logo(s)+editions[s]+'</span><input type="checkbox" name="edition" value="'+s+'" '+(cfg.sources.includes(s)?'checked':'')+'></label>').join('')+'<div class="row end">'+action('close','Отмена','ghost')+action('setSources','Применить','primary')+'</div>')
}
function filesPanel(){
 const f=(ac,name,desc,icon,dis=false)=>'<button data-action="'+ac+'" class="filechoice" '+(dis?'disabled':'')+'>'+ico(icon)+'<span>'+name+'<small class="soft">'+desc+'</small></span></button>';
 const last=read('current');
 modal('Подборки',f('save','Скачать подборку','Лента, тексты и ответы ИИ в одном файле JSON.','download',!(batch.items.length||batch.candidates?.length))+f('import','Открыть файл','Вернуть подборку с этого компьютера.','upload')+((last?.items?.length||last?.candidates?.length)?f('last','Последняя подборка',topics[last.topic]+' · '+last.items.length+' шт. · '+stamp(last.end),'clock'):'')+f('example','Пример для показа','Автопром · 9 публикаций за 12–14 декабря 2026 года.','book')+'<p class="soft" style="margin:15px 0 0">Подборки хранятся на вашем устройстве. Для переноса на другой компьютер скачайте файл.</p>')
}
function openSaved(data){
 try{
 const fail=()=>{throw Error('Не удалось открыть подборку. Выберите JSON, сохранённый в «Мониторе».')};
 const num=t=>Number.isSafeInteger(t)&&t>0&&t<9e12;
 if(data?.version!==1||!own(topics,data.topic)||!num(data.start)||!num(data.end)||data.start>data.end||data.end-data.start>72*H+60000||
 !Array.isArray(data.items)||(!data.items.length&&!data.candidates?.length)||data.items.length>3000||!Array.isArray(data.sources)||data.sources.length===0||data.sources.length>3||new Set(data.sources).size!==data.sources.length||data.sources.some(k=>typeof k!=='string'||!own(editions,k)))fail();
 const parseRow=x=>{
  if(!allowed(x)||!data.sources.includes(x.source)||typeof x.title!=='string'||!x.title.trim()||typeof x.lead!=='string'||typeof x.text!=='string'||!num(x.time)||typeof x.status!=='string'||!own(statusText,x.status))fail();
  return {attempted:!!x.attempted,feedLead:typeof x.feedLead==='string'?x.feedLead:x.lead,id:x.id,source:x.source,time:x.time,title:x.title,lead:x.lead,text:x.text,url:x.url,status:x.status,issue:clean(x.issue),match:clean(x.match)}
 };
 const rows=data.items.map(parseRow);
 const code=Brain.code(rows),idx=new Set(rows.map(i=>i.id));
 const next={version:1,demo:!!data.demo,topic:data.topic,sources:data.sources,items:rows,stats:{},saved:true,start:data.start,end:data.end,hours:[0,12,24,72].includes(data.hours)?data.hours:24,goal:clean(data.goal).slice(0,1200),rank:{},brief:[],briefCount:0};
 for(const s of next.sources){const st=data.stats?.[s]||{};next.stats[s]={failed:!!st.failed,interrupted:!!st.interrupted,reason:clean(st.reason).slice(0,480),from:num(st.from)&&num(st.to)?st.from:0,to:st.to,seen:Number.isSafeInteger(st.seen)?st.seen:0,warnings:Array.isArray(st.warnings)?st.warnings.slice(0,20).map(clean):[]}}
 if(data.monitorFormat===2){next.memo=data.memo;next.selections=data.selections;next.legacy=!!data.legacy;}
 if(data.monitorFormat!==2&&data.rank&&Object.keys(data.rank).length){
 const subset=rows.filter(x=>Object.hasOwn(data.rank,x.id));
 next.rank=Brain.parse('rank',subset,JSON.stringify({mode:'rank',code:Brain.code(subset),items:subset.map(({id})=>({id,score:data.rank[id].score,reason:data.rank[id].reason}))}))
 }
 if(data.monitorFormat!==2&&data.brief?.length){
 const set=new Set(data.brief.flatMap(x=>x.ids));const sub=rows.filter(r=>set.has(r.id));
 next.brief=Brain.parse('brief',sub,JSON.stringify({mode:'brief',code:Brain.code(sub),items:data.brief}));
 next.briefCount=Number.isSafeInteger(data.briefCount)?Math.min(rows.length,data.briefCount):rows.length;
 if(Array.isArray(data.briefIds)&&data.briefIds.length===next.briefCount&&data.briefIds.every(id=>idx.has(id))&&new Set(data.briefIds).size===next.briefCount)next.briefIds=data.briefIds
 }
 if(data.dict&&typeof data.dict.include==='string'&&typeof data.dict.exclude==='string')next.dict={include:data.dict.include.slice(0,7000),exclude:data.dict.exclude.slice(0,5000)};
 if(data.fixture==='monitor-offline-8'){
 next.fixture=data.fixture;
 for(const s of next.sources)next.stats[s].warnings=next.stats[s].warnings.filter(w=>!w.startsWith('Учебные материалы.'));
 next.candidates=(Array.isArray(data.candidates)?data.candidates:data.items).map(parseRow);
 }else if(Array.isArray(data.candidates))next.candidates=data.candidates.map(parseRow);
 if(next.candidates){
  if(next.candidates.length>3000||new Set(next.candidates.map(x=>x.url)).size!==next.candidates.length)fail();
  Brain.code(next.candidates);
  if(next.legacy||next.demo){const ids=new Set(Array.isArray(data.originalIds)?data.originalIds:rows.map(x=>x.id));next.originalIds=next.candidates.filter(x=>ids.has(x.id)).map(x=>x.id);}
  next.items=keywordRows(next);
 }else{next.legacy=true;next.originalIds=rows.map(x=>x.id);}
 closeBox();displayTopic='';if(!next.fixture)cfg={topic:next.topic,sources:next.sources,hours:next.hours,start:next.start,end:next.end};hero();applyBatch(next,!next.demo);
 if(next.fixture){const prefix=next.topic+'|';const saved=[...decisions.keys()].reverse().find(k=>k.startsWith(prefix));$('#meaning').value=saved?saved.slice(prefix.length):read('meaning-'+next.topic,defaultDescriptions[next.topic]);}
 if(data.monitorFormat===2)void restorePresentation(next,data.presentation);
 return true
 }catch(e){if(dialog.open)showErr(e.message);else notice('Подборка не открылась. Проверьте файл.');return false}
}
function saveFile(){
 return downloadBatch();
}
async function clipboard(str){
 try{await navigator.clipboard.writeText(str);return true}catch{}
 const t=document.createElement('textarea');t.style.cssText='position:fixed;top:0;left:-4000px;opacity:0';t.value=str;(dialog.open?dialog:document.body).append(t);t.select();let ok=false;try{ok=document.execCommand('copy')}catch{}t.remove();return ok
}
