let aiMode=false,eventView=false,task=null,taskMessage='',scopeKey='',openPanel='',answers=[],priorityActive=false;
let cache=new Map(),decisions=new Map(),groups=null,comparison=null,activeBrief=null,activeRank=null,lastBrief=null;
const defaultDescriptions={
 auto:'Меня интересуют производство, импорт, продажи, закупки, цены, поставки, регулирование и сервисные кампании автомобилей в России и мире. Пропускай ДТП, игрушки и советы по уходу за машиной.',
 realty:'Жильё и коммерческая недвижимость, строительство, сделки и ипотека в России и мире.',
 metals:'Производство и сбыт металлов, сырьё, цены и регулирование металлургии.',
 finance:'Банки, кредиты, инвестиции, финансовые рынки и регулирование.',
 it:'Технологические компании, программное обеспечение, оборудование и рынок ИТ.',
 ai:'Разработка и применение искусственного интеллекта, экономика и регулирование отрасли.',custom:''
};
let displayTopic='',appliedTopic='',importedCache=new Map(),waitingSelection=false;
function archiveBatch(){
 const entries=new Map([...importedCache,...cache]);
 return {...batch,monitorFormat:2,memo:[...entries].slice(-60),selections:[...decisions].map(([key,records])=>[key,[...records.values()]]),presentation:{rank:activeRank?.key,brief:activeBrief?.key,order:sorting}};
}
async function restorePresentation(next,presentation){
 const rows=selected(),snapshot=version(rows);
 for(const kind of ['rank','brief']){
  const key=presentation?.[kind];if(typeof key!=='string'||!importedCache.has(key))continue;
  try{
   const [actionName,stamp,extra]=JSON.parse(key);
   if(actionName!==kind||stamp!==snapshot||extra.goal!==(next.goal||''))continue;
   if(kind==='rank'&&extra.units.some(u=>u.ids.length!==1||u.ids[0]!==u.id))continue;
   const items=await bridge('verify',{input:makeInput(kind,rows,extra),items:importedCache.get(key)});
   if(batch!==next||task||version(selected())!==snapshot)return;
   cache.set(key,items);
   if(kind==='rank'){batch.rank=Object.fromEntries(items.map(r=>[r.id,r]));activeRank={key,eventGrades:null};if(presentation.order==='rank')sorting='rank';}
   else activeBrief=lastBrief={key,items,goal:extra.goal,ids:rows.map(x=>x.id)};
   drawFeed();
  }catch{importedCache.delete(key);}
 }
}
function syncMode(){
 $('#aiMode').setAttribute('aria-checked',String(aiMode));$('#modeText').textContent=aiMode?'По описанию темы':'По ключевым словам';
 $('#topicEditor').hidden=!aiMode;
 if(displayTopic!==cfg.topic){displayTopic=cfg.topic;$('#meaning').value=read('meaning-'+cfg.topic,defaultDescriptions[cfg.topic]);}
}
function invalidateResults(){
 cache.clear();eventView=false;groups=null;comparison=null;activeBrief=null;activeRank=null;lastBrief=null;answers=[];openPanel='';priorityActive=false;batch.rank={};batch.brief=[];batch.goal='';sorting='new';scopeKey='';
}
function resetAnalysis(next){
 cancelTask();cache=new Map();decisions=new Map();groups=null;comparison=null;answers=[];openPanel='';activeBrief=null;lastBrief=null;activeRank=null;scopeKey='';priorityActive=false;eventView=false;taskMessage='';
 aiMode=false;appliedTopic='';waitingSelection=false;importedCache=new Map(Array.isArray(next.memo)?next.memo.filter(e=>Array.isArray(e)&&e.length===2&&typeof e[0]==='string'&&Array.isArray(e[1])).slice(-60):[]);
 if(Array.isArray(next.selections))for(const e of next.selections){if(Array.isArray(e)&&typeof e[0]==='string'&&Array.isArray(e[1]))decisions.set(e[0],new Map(e[1].filter(d=>Number.isSafeInteger(d?.id)).map(d=>[d.id,d])));}
 if(next.empty){aiMode=false;$('#question').value='';}
}
function cancelTask(){
 if(task){task.ctrl.abort();task=null;}
 if($('#taskStatus')){$('#taskStatus').hidden=true;$('#taskStatus').replaceChildren();}
}
function setStatus(message,actionName='',label=''){
 taskMessage=message;const box=$('#taskStatus');box.hidden=!message;
 box.innerHTML=esc(message)+(actionName?action(actionName,label,'link'):'');
}
function progressTask(t,message){if(t===task)setStatus(message,'stopAI','Отменить');}
function startTask(name){if(task?.name===name)return null;cancelTask();return task={name,ctrl:new AbortController()};}
function finishTask(t){if(t===task){task=null;setStatus('');return true;}return false;}
function baseRows(){return batch.candidates||batch.items;}
function rowData({id,source,time,title,lead,text,status}){return {id,source,time,title,lead,text,status};}
function version(rows){return Brain.code(rows);}
function getTopic(){return clean($('#meaning').value);}
function decisionKey(){return batch.topic+'|'+(appliedTopic||getTopic());}
function currentDecisions(){return decisions.get(decisionKey())||new Map();}
function seenDecision(records,x){const d=records.get(x.id);return d?.version===version([x])&&['include','exclude','insufficient'].includes(d.decision)&&typeof d.reason==='string'&&typeof d.quote==='string'&&d.quote.length&&[x.title,x.lead,x.text].some(s=>s.includes(d.quote))?d:null;}
function articleLink(x,label){return batch.fixture?action('evidence',esc(label),'citation',x.id):external(x,esc(label));}
function citations(refs){
 return refs.map(r=>{const x=baseRows().find(x=>x.id===r.id);return x?'<div class="evidence">«'+esc(r.quote)+'» · '+articleLink(x,pub(x)+' · '+stamp(x.time))+'</div>':'';}).join('');
}
function rankDetails(r){
 if(!r.refs)return '';
 return '<details class="rankWhy"><summary>Почему такая оценка?</summary><p><b>Что известно.</b> '+esc(r.known)+' '+esc(r.confidence)+'</p>'+citations(r.refs)+'<p><b>Почему это важно.</b> '+esc(r.reason)+'</p>'+(r.watch?'<p><b>За чем следить.</b> '+esc(r.watch)+'</p>':'')+'</details>';
}
function comparisonDetails(){
 const ds=currentDecisions();if(!ds.size)return '';
 const words=new Set(keywordRows(batch).map(x=>x.id));
 return '<h3>Как изменился отбор</h3>'+baseRows().map(x=>{
  const d=seenDecision(ds,x);const label=!d?'Не проверено':d.decision==='insufficient'?'Недостаточно данных':(d.decision==='include')===words.has(x.id)?'':'ИИ '+(d.decision==='include'?'добавил':'исключил');
  return label?'<details><summary>'+esc(label+' · '+x.title)+'</summary>'+(d?'<p>'+esc(d.reason)+'</p>'+citations([{id:x.id,quote:d.quote}]):'')+'</details>':'';
 }).join('');
}
function batches(xs,chars=45000,count=12){
 const out=[];let group=[],size=0;
 for(const x of xs){const n=x.title.length+x.lead.length+x.text.length;if(group.length&&(group.length>=count||size+n>chars)){out.push(group);group=[];size=0;}group.push(x);size+=n;}
 if(group.length)out.push(group);return out;
}
function makeInput(kind,rows,extra={}){
 return {kind,rows:rows.map(rowData),topic:kind==='select'?getTopic():'',goal:'',question:'',history:[],scores:[],units:[],...extra};
}
async function requestAI(t,kind,rows,extra={}){
 return bridge('run',{type:'analyze',input:makeInput(kind,rows,extra)},t.ctrl.signal);
}
async function semantic(){
 if(!aiMode||batch.empty)return;
 if(!batch.candidates){batch.candidates=(batch.items||[]).slice();batch.originalIds=batch.candidates.map(x=>x.id);}
 const topic=getTopic();if(!topic){setStatus('Опишите тему и нажмите «Применить».');return;}
 appliedTopic=topic;
 const t=startTask('select:'+topic);if(!t)return;
 const original=batch,all=baseRows(),key=decisionKey(),records=decisions.get(key)||new Map();decisions.set(key,records);
 const show=()=>{waitingSelection=all.length>0&&!all.some(x=>seenDecision(records,x));batch.items=waitingSelection?keywordRows(batch):all.filter(x=>seenDecision(records,x)?.decision==='include');drawFeed();};
 const count=()=>all.filter(x=>seenDecision(records,x)).length;
 const pending=all.filter(x=>!seenDecision(records,x));
 try{
  show();
  if(!batch.fixture&&!batch.demo){const missing=pending.filter(x=>!x.attempted&&!x.text&&!batch.legacy);if(missing.length){progressTask(t,'Загружаем открытые тексты · 0 из '+missing.length);await readBodies(missing,t.ctrl.signal,(n,total)=>progressTask(t,'Загружено '+n+' из '+total));}}
  for(const rows of batches(pending)){
   if(t!==task)return;
   progressTask(t,'Проверено '+count()+' из '+all.length);
   const answer=await requestAI(t,'select',rows);
   if(t!==task||batch!==original)return;
   for(const d of answer){const x=rows.find(x=>x.id===d.id);records.set(d.id,{...d,version:version([x])});}
   show();
  }
  if(finishTask(t)){show();persist();if(eventView&&batch.items.length)analyzeView('events');}
 }catch(e){if(finishTask(t)){show();setStatus(e.message+' Проверено '+count()+' из '+all.length+'. Осталось '+(all.length-count())+'.','continueAI','Продолжить');}}
}
function updateSelection(){
 waitingSelection=false;
 groups=null;activeRank=null;batch.rank={};activeBrief=null;batch.brief=[];sorting='new';scopeKey='';answers=[];openPanel='';
 if(aiMode){semantic();}else{batch.items=keywordRows(batch);drawFeed();if(eventView&&batch.items.length)analyzeView('events');}
}
function visibleGroups(){
 if(!eventView||!groups)return [];
 const visible=selected(),idx=new Map(visible.map(x=>[x.id,x]));
 const list=groups.map(g=>{const rows=g.ids.map(id=>idx.get(id)).filter(Boolean);if(!rows.length)return null;
  rows.sort((a,b)=>b.time-a.time||a.id-b.id);const reduced=rows.length!==g.ids.length;
  return {...g,id:Math.min(...rows.map(x=>x.id)),title:reduced?rows[0].title:g.title,text:reduced?rows[0].lead:g.text,facts:g.facts.filter(f=>f.refs.every(r=>idx.has(r.id))),rows,time:rows[0].time};
 }).filter(Boolean);
 const grades=activeRank?.eventGrades||{};
 return list.sort((a,b)=>(sorting==='rank'?(grades[b.id]?.score??-1)-(grades[a.id]?.score??-1):sorting==='source'?editions[a.rows[0].source].localeCompare(editions[b.rows[0].source],'ru'):0)||(sorting==='old'?a.time-b.time:b.time-a.time)||a.id-b.id);
}
function coverage(source,ids){
 if(!batch.sources.includes(source)||filter&&filter!==source)return 'Не выбрано';
 if(ids.some(id=>baseRows().find(x=>x.id===id)?.source===source))return 'Есть публикация';
 const s=batch.stats[source];return !s||s.failed?'Не удалось проверить':s.interrupted||s.warnings?.some(w=>!batch.fixture||!w.startsWith('Учебные материалы'))?'Охват неполный':'В этой подборке не найдено';
}
function groupHTML(g,compare){
 const rows=g.rows||g.ids.map(id=>baseRows().find(x=>x.id===id)).filter(Boolean);
 const rank=eventView&&activeRank?.eventGrades?.[g.id];
 return '<details class="event" data-event="'+rows[0].id+'"><summary><span class="soft">'+(compare?'':stamp(Math.max(...rows.map(x=>x.time)))+' МСК · ')+[...new Set(rows.map(pub))].map(esc).join(' · ')+' · '+numberText(rows.length)+'</span><h3>'+esc(g.title)+'</h3><p>'+esc(g.text)+'</p>'+(rank?'<p class="reason">'+rank.score+' / 100 · '+esc(rank.reason)+'</p>':'')+'</summary>'+(rank?rankDetails(rank):'')+(compare?allKeys.map(s=>'<p>'+editions[s]+' · '+coverage(s,g.ids)+'</p>').join(''):'')+g.facts.map(f=>'<p>'+esc(f.text)+'</p>'+citations(f.refs)).join('')+rows.map(x=>'<details><summary>'+esc(pub(x)+' · '+x.title)+'</summary><p>'+esc(x.lead)+'</p><p>'+esc(x.text)+'</p><small>'+esc(statusText[x.status])+'</small> '+articleLink(x,'Оригинал')+'</details>').join('')+'</details>';
}
function comparisonHTML(){
 const sources=new Map(baseRows().map(x=>[x.id,x.source]));
 const shared=[],single=[];
 for(const g of comparison||[]){(new Set(g.ids.map(id=>sources.get(id))).size>1?shared:single).push(g);}
 return [[shared,'В нескольких изданиях'],[single,'В одном издании этой подборки']].filter(([rows])=>rows.length).map(([rows,title])=>'<h4>'+title+'</h4>'+rows.map(g=>groupHTML(g,true)).join('')).join('');
}
function drawPanel(){
 const panel=$('#answerPanel');panel.hidden=!openPanel;
 if(!openPanel){panel.replaceChildren();return;}
 panel.innerHTML='<div class="sectTop"><h3>'+(openPanel==='compare'?'Кто что написал':'Вопрос по подборке')+'</h3>'+action('closeAnswer',ico('x'),'icon')+'</div>'+(openPanel==='compare'?comparisonHTML():answers.map(a=>'<p><b>'+esc(a.q)+'</b></p>'+a.items.map(f=>'<p>'+esc(f.text)+'</p>'+citations(f.refs)).join('')).join(''));
 panel.querySelector('[data-action=closeAnswer]').setAttribute('aria-label','Закрыть ответ');
}
function drawBrief(){
 if(activeBrief){batch.brief=activeBrief.items.map(f=>({text:f.text,ids:[...new Set(f.refs.map(r=>r.id))]}));batch.briefCount=activeBrief.ids.length;batch.briefIds=activeBrief.ids;}
 drawSavedBrief();const header=$('#digest h3');if(header&&batch.goal)header.append(' · '+batch.goal);
}
function drawFeed(){
 const list=selected(),scope=version(list)+'|'+filter+'|'+normal($('#query').value);
 if(scopeKey&&scopeKey!==scope){
  if(task&&!task.name.startsWith('select:'))cancelTask();
  answers=[];comparison=null;openPanel='';activeBrief=null;batch.brief=[];batch.rank={};activeRank=null;
  if(sorting==='rank')sorting='new';
 }
 scopeKey=scope;drawNews();syncMode();
 $('#askBar').hidden=!batch.items.length;$('#view').hidden=false;
 const showEvents=eventView&&!!groups;
 $('[data-action=news]').setAttribute('aria-pressed',String(!eventView));$('[data-action=events]').setAttribute('aria-pressed',String(eventView));
 if(batch.empty){$('#news').innerHTML='<div class="empty"><h3>Публикаций пока нет</h3><p>Выберите период и нажмите «Собрать новости».</p></div>';$('#clearFeed').disabled=true;}else $('#clearFeed').disabled=false;
 if(showEvents){const gs=visibleGroups();$('#count').textContent=gs.length;if(gs.length)$('#news').innerHTML=gs.map(g=>groupHTML(g,false)).join('');}
 if(batch.fixture)$('#context').insertAdjacentHTML('afterbegin','<span class="fixture">Учебный пример</span>');
 if(aiMode&&waitingSelection)$('#context').insertAdjacentHTML('beforeend','<small>Пока показаны совпадения по словарю. Решений ИИ ещё нет.</small>');
 if(aiMode&&!waitingSelection&&!list.length&&!filter&&!clean($('#query').value)&&!batch.empty)$('#news').innerHTML='<div class="empty"><h3>По описанию темы совпадений пока нет</h3><p>Решения и непроверенные публикации доступны в деталях сбора.</p>'+action('report','Детали сбора','secondary')+'</div>';
 if(batch.added>0)$('#context').insertAdjacentHTML('beforeend','<small>Добавлено при повторе: '+batch.added+'. Для новых статей доступен анализ.</small>');
 if(batch.legacy)$('#context').insertAdjacentHTML('beforeend','<small>Открыта подборка 1.3. Анализ ограничен сохранёнными публикациями. Для сравнения отбора соберите ленты заново.</small>');
 if(batch.fixture){$$('[data-action=retrySource],[data-action=retry],[data-action=widen]').forEach(x=>x.remove());}
 const ds=currentDecisions();if(ds.size){const words=new Set(keywordRows(batch).map(x=>x.id));let add=0,del=0,other=0,unchecked=0;
  for(const x of baseRows()){const d=seenDecision(ds,x);if(!d)unchecked++;else if(d.decision==='insufficient')other++;else if(d.decision==='include'&&!words.has(x.id))add++;else if(d.decision==='exclude'&&words.has(x.id))del++;}
  $('#context').insertAdjacentHTML('beforeend',action('report','ИИ добавил '+add+' · исключил '+del+' · недостаточно данных '+other+' · не проверено '+unchecked,'link'));
 }
 drawBrief();drawPanel();
}
function brainPanel(){
 const rows=selected();modal('Мозги','<div class="taskActions"><small>'+numberText(rows.length)+' · '+(eventView?'События':'Новости')+'</small><label for="rankGoal">Что для вас важно?</label><textarea rows="2" id="rankGoal" maxlength="1200" placeholder="Общая редакционная значимость">'+esc(draftGoal)+'</textarea>'+action('rank','Расставить приоритеты','brainButton')+(activeRank?action('resumeRank','По приоритету','link'):'')+action('brief','Утренняя сводка')+action('compare','Кто что написал')+'</div>');
 $('#rankGoal').addEventListener('input',e=>{draftGoal=e.target.value;save('goal',draftGoal);if(task)cancelTask();});
}
function actionCacheKey(kind,rows,extra){return JSON.stringify([kind,version(rows),extra]);}
async function analyzeView(kind){
 if(aiMode&&waitingSelection){notice('Дождитесь первых решений ИИ или откройте выборку по словарю.');return;}
 if(kind==='rank'){draftGoal=clean($('#rankGoal')?.value??draftGoal);save('goal',draftGoal);}
 const rows=kind==='events'?batch.items:selected();
 if(!rows.length){notice('Сначала откройте или соберите подборку.');return;}
 if(kind==='compare'&&(filter||batch.sources.length<2)){notice('Для сравнения выберите хотя бы два издания и снимите фильтр издания.');return;}
 const q=clean($('#question').value);if(kind==='ask'&&!q){$('#question').focus();return;}
 const goal=kind==='rank'?draftGoal:batch.goal||'';
 const units=kind==='rank'?(eventView&&groups?visibleGroups().map(g=>({id:g.id,ids:g.rows.map(x=>x.id)})):rows.map(x=>({id:x.id,ids:[x.id]}))):[];
 const history=kind==='ask'?answers.slice(-4).map(a=>({q:a.q,a:a.items.map(f=>f.text).join(' ').slice(0,2000)})):[];
 const scores=kind==='ask'?Object.entries(eventView&&activeRank?.eventGrades||batch.rank||{}).map(([id,r])=>({id:+id,score:r.score,reason:r.reason})):[];
 const extra={goal:kind==='events'?'':goal,question:kind==='ask'?q:'',units,history,scores};
 const key=actionCacheKey(kind,rows,extra);
 const t=startTask(key);if(!t)return;
 if(kind==='rank'&&goal!==batch.goal){batch.rank={};activeRank=null;activeBrief=null;lastBrief=null;batch.brief=[];answers=[];openPanel='';batch.goal=goal;drawFeed();}
 closeBox();progressTask(t,'Читает ИИ · '+numberText(rows.length));
 try{
  let result=cache.get(key);
  if(!result&&importedCache.has(key)){
   try{result=await bridge('verify',{input:makeInput(kind,rows,extra),items:importedCache.get(key)});cache.set(key,result);}
   catch{importedCache.delete(key);}
  }
  if(!result){result=await requestAI(t,kind,rows,extra);if(t!==task)return;cache.set(key,result);}
  if(!finishTask(t))return;
  if(kind==='events'){groups=result;eventView=true;}
  if(kind==='rank'){
   const indexed=Object.fromEntries(result.map(r=>[r.id,r]));
   activeRank={key,eventGrades:eventView?indexed:null};batch.rank=eventView?{}:indexed;batch.goal=goal;sorting='rank';
  }
  if(kind==='brief'){activeBrief=lastBrief={key,items:result,ids:rows.map(x=>x.id),goal};}
  if(kind==='ask'){answers.push({q,items:result});openPanel='ask';$('#question').value='';}
  if(kind==='compare'){comparison=result;openPanel='compare';}
  drawFeed();persist();
 }catch(e){if(finishTask(t)){if(kind==='events')eventView=false;drawFeed();setStatus(e.message,'retryAnalysis','Повторить');$('#taskStatus').dataset.kind=kind;}}
}
function downloadBatch(){
 const blob=new Blob([JSON.stringify(archiveBatch(),null,2)]);blob.arrayBuffer().then(bytes=>bridge('download',{name:'Monitor-'+day(batch.end)+'-'+batch.topic+'.json',data:bytes})).then(()=>{closeBox();notice('Подборка передана на скачивание');}).catch(e=>notice(e.message));
}
function helpPanel(){modal('Как пользоваться','<p>Выберите отрасль, издания и период. «Собрать новости» проверяет открытые ленты. Словарь рядом с названием отрасли ищет совпадения в заголовке и анонсе.</p><p>«Читает ИИ» проверяет тот же список публикаций по вашему описанию. «События» объединяют сообщения об одном факте. Оба действия используют Codex.</p><p>В «Мозгах» можно задать цель, расставить приоритеты, сравнить издания или получить сводку. Вопрос над лентой относится к видимым материалам. Цитаты ведут к источникам.</p><p>Word сохраняет текущий порядок. Файл JSON и последняя подборка доступны через «Подборки».</p>','side');}
function futurePanel(){modal('Что дальше?','<h3>Что изменилось с прошлого раза</h3><p>Монитор сможет запоминать предыдущие подборки и показывать, какие события появились впервые, где добавились новые факты и какие публикации повторяют уже известное.</p><h3>Обзор по расписанию</h3><p>Можно будет выбрать дни и время, чтобы к началу рабочего дня получать готовую сводку и уведомление.</p>');}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-action]');if(!b||b.disabled)return;
 const a=b.dataset.action;if(busy&&!['stopAI','closeAnswer','evidence'].includes(a))return;
 if(a==='aiMode'){cancelTask();aiMode=!aiMode;syncMode();if(!batch.empty)updateSelection();}
 if(a==='applyTopic'){const txt=getTopic();if(!txt){notice('Опишите тему.');return;}save('meaning-'+cfg.topic,txt);cancelTask();if(!batch.empty)updateSelection();}
 if(a==='continueAI')semantic();
 if(a==='events'){if(batch.empty){notice('Сначала соберите новости.');return;}analyzeView('events');}
 if(a==='news'){cancelTask();eventView=false;if(activeRank?.eventGrades){activeRank=null;sorting='new';}drawFeed();}
 if(['rank','brief','compare','ask'].includes(a))analyzeView(a);
 if(a==='resumeRank'&&activeRank){sorting='rank';closeBox();drawFeed();}
 if(a==='future')futurePanel();
 if(a==='closeAnswer'){openPanel='';drawPanel();$('#question').focus({preventScroll:true});}
 if(a==='stopAI'){const reading=task?.name.startsWith('select:');cancelTask();setStatus(reading?'Проверка остановлена. Проверено '+currentDecisions().size+' из '+baseRows().length+'.':'Анализ остановлен.',reading?'continueAI':'',reading?'Продолжить':'');}
 if(a==='retryAnalysis')analyzeView($('#taskStatus').dataset.kind);
 if(a==='evidence'){const x=baseRows().find(x=>x.id===Number(b.dataset.val));if(x)modal(esc(x.title),'<p>'+esc(pub(x)+' · '+stamp(x.time)+' · '+statusText[x.status])+'</p><p>'+esc(x.lead)+'</p><p>'+esc(x.text)+'</p>'+(batch.fixture?'<small>Учебный пример</small>':''));}
 if(a==='chooseTopic'){cancelTask();eventView=false;groups=null;openPanel='';drawFeed();}
});
$('#question').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();analyzeView('ask');}});
$('#question').addEventListener('input',()=>{if(task&&!task.name.startsWith('select:'))cancelTask();});
$('#question').addEventListener('input',e=>{e.target.style.height='38px';e.target.style.height=Math.min(110,Math.max(38,e.target.scrollHeight))+'px';});
$('#meaning').addEventListener('input',()=>{if(task?.name.startsWith('select:'))cancelTask();});
