const orderNames={new:'Сначала новые',old:'Сначала старые',source:'По изданию'};
function selected(){
 const q=normal($('#query').value),r=batch.rank||{};
 return batch.items.filter(x=>(!filter||x.source===filter)&&(!q||normal(x.title+' '+x.lead+' '+x.text).includes(q))).sort((a,b)=>{
 const t=b.time-a.time;
 if(sorting==='old')return -t;
 if(sorting==='source')return editions[a.source].localeCompare(editions[b.source],'ru')||t||a.id-b.id;
 if(sorting==='rank')return (r[b.id]?.score??-1)-(r[a.id]?.score??-1)||t||a.id-b.id;
 return t||a.id-b.id
 })
}
const external=(x,title)=>batch.fixture?action('evidence',title,'link',x.id):'<a target="_blank" rel="noopener noreferrer" href="'+esc(x.url)+'">'+title+'</a>';
const sep='<span class="sep"></span>';
const fullInfo={paywall:'Издание ограничило доступ. На странице показана только открытая часть.',lead:'Новость найдена. Полный текст получить не удалось, доступен анонс.',title:'Новость найдена, но загрузить текст не удалось.',partial:'Получен только фрагмент материала. Полную версию можно проверить на сайте издания.'};
function card(x,showDay){
 const expand=opened.has(x.id),rd=batch.rank?.[x.id],short=!batch.demo&&x.status!=='full';
 let lead=clean(x.lead),body=x.text.trim();
 if(lead===x.title)lead='';
 if(!lead&&body)lead=clean(body.split('\n')[0]).slice(0,480);
 if(lead&&body.startsWith(lead))body=body.slice(lead.length).trim();
 const retry=!batch.fixture&&short&&x.status!=='paywall'?' <button class="link" data-action="retry" data-val="'+x.id+'">Повторить</button>':'';
 let txt=expand?'<div class="fulltext" id="body'+x.id+'">'+(short?'<div class="info warn">'+esc(x.issue||fullInfo[x.status])+retry+'</div>':'')+body.split(/\n+/).filter(Boolean).map(p=>'<p>'+esc(p)+'</p>').join('')+(!aiMode&&x.match?'<div class="soft" style="margin-top:12px">Совпадение по словарю · '+esc(x.match)+'</div>':'')+'<div class="articleActions">'+external(x,batch.fixture?'Читать учебный текст':'Открыть в издании '+ico('open'))+action('toggle','Свернуть','ghost',x.id)+'</div></div>':'';
 return '<article class="newsitem'+(expand?' expanded':'')+'" id="article'+x.id+'">'+
 '<time class="stamp" title="'+stamp(x.time)+' МСК" datetime="'+new Date(x.time).toISOString()+'">'+hh(x.time)+(showDay?'<small>'+md(x.time)+'</small>':'')+'</time>'+
 '<div class="meta">'+logo(x.source)+esc(pub(x))+(short?'<span class="status">'+sep+statusText[x.status]+'</span>':'')+(rd?'<span class="score">'+rd.score+' / 100</span>':'')+'</div>'+
 '<div class="copyblock"><h3><button data-action="toggle" aria-expanded="'+expand+'" data-val="'+x.id+'" class="headline">'+esc(x.title)+'</button></h3>'+
 (lead?'<div class="lead">'+esc(lead)+'</div>':'')+(rd?'<p class="reason">'+esc(rd.reason)+'</p>':'')+(rd?rankDetails(rd):'')+txt+'</div><span class="expand">'+ico('down')+'</span></article>'
}
function drawSavedBrief(){
 const target=$('#digest');target.hidden=!batch.brief?.length;
 if(target.hidden){target.innerHTML='';return}
 target.innerHTML='<div class="sectTop"><h3>'+ico('brain')+' Утренняя сводка</h3><div class="grow"></div><button class="icon" data-action="copyDigest" title="Скопировать сводку" aria-label="Скопировать сводку">'+ico('copy')+'</button><button class="icon" data-action="hideDigest" title="Свернуть сводку" aria-label="Свернуть сводку">'+ico('down')+'</button></div><div id="digestText"><ol>'+batch.brief.map(x=>'<li>'+esc(x.text)+' <span class="references">'+x.ids.map(id=>{const r=batch.items.find(n=>n.id===id);return external(r,esc(editions[r.source])+' · '+hh(r.time)+ico('open'))}).join(' ')+'</span></li>').join('')+'</ol><div class="soft">'+(batch.briefCount?'Учтено публикаций — '+batch.briefCount+' из '+batch.items.length+'. ':'')+'Подготовлено с помощью ИИ. Сверяйте факты по ссылкам.</div></div>'
}
const needsRetry=st=>!!(st?.failed||st?.interrupted);
const retrySourceButton=s=>batch.fixture?'':action('retrySource','Повторить только «'+editions[s]+'»','secondary source-retry',s);
const checkWebsite=s=>batch.fixture?'':'<a class="link check-site" href="'+({ved:'https://www.vedomosti.ru/',rbc:'https://www.rbc.ru/',kom:'https://www.kommersant.ru/lenta'})[s]+'" target="_blank" rel="noopener noreferrer">Открыть сайт '+ico('open')+'</a>';
function drawNews(){
 fresh();
 $('#view').hidden=false;
 if(batch.empty){
  $('#context').replaceChildren();$('#filters').replaceChildren();$('#news').replaceChildren();
  $('#word').disabled=true;$('#brains').disabled=true;$('#count').textContent='0';
  return
 }
 const list=selected(), stats=batch.stats;
 const incomplete=batch.sources.some(s=>needsRetry(stats[s])||stats[s]?.warnings?.length);
 const label=orderNames[sorting]||'Сортировка';
 $('#sortLabel').textContent=label;
 $('#sort').setAttribute('aria-label',sorting==='rank'?'Сортировка':'Сортировка · '+label);
 $('#sort').title=label;
 $('#count').textContent=list.length;$('#brains').disabled=!list.length;
 $('#word').disabled=!list.length;
 $('#word').title=list.length?'Скачать в Word · '+numberText(list.length):'Нет публикаций для выгрузки';
 $('#filters').innerHTML=['',...batch.sources].map(s=>'<button class="'+(filter===s?'active':'')+'" aria-pressed="'+(filter===s)+'" data-action="filter" data-val="'+s+'">'+(s&&!batch.demo?'<span class="dot '+(needsRetry(stats[s])||stats[s]?.warnings?.length?'bad':'good')+'"></span>':'')+(s?editions[s]:'Все')+' <small>'+(needsRetry(stats[s])?'—':s?batch.items.filter(x=>x.source===s).length:batch.items.length)+'</small></button>').join('')+'<div class="grow"></div>'+(batch.demo?'':action('report',ico('info')+' Детали сбора','report'));
 let info=batch.demo?'<span>Пример за 12–14 декабря 2026</span>'+sep+'<span>Краткие пересказы</span>':(batch.saved?'<span>Сохранено</span>'+sep:'')+'<span>'+topics[batch.topic]+'</span>'+sep+'<span>'+periodText(batch)+' МСК</span>'+sep+action('report',(incomplete?'Охват неполный':(batch.items.filter(x=>x.status==='full').length+' из '+batch.items.length+' с текстом'))+' '+ico('info'),'link');
 if(!batch.demo&&incomplete&&batch.items.length) info+=sep+'<span>С текстом '+batch.items.filter(x=>x.status==='full').length+' из '+batch.items.length+'</span>';
 if(!batch.demo&&batch.items.length&&batch.sources.some(s=>stats[s]?.failed))info+=sep+'<span class="warn">Не удалось проверить '+batch.sources.filter(s=>stats[s]?.failed).map(s=>editions[s]).join(', ')+'</span>';
 if(!batch.demo&&batch.sources.some(s=>stats[s]?.interrupted))info+=sep+'<span class="warn">Проверка прервана · '+batch.sources.filter(s=>stats[s]?.interrupted).map(s=>editions[s]).join(', ')+'</span>';
 if(!batch.demo&&batch.items.length&&Object.keys(batch.rank||{}).length&&Object.keys(batch.rank).length<batch.items.length)info+=sep+'<span>Оценено '+Object.keys(batch.rank).length+' из '+batch.items.length+'</span>';
 if(!cfg.hours&&(batch.end!==cfg.end||batch.start!==cfg.start))info+=sep+'<span>Выбран интервал '+periodText(cfg)+'</span>';
 if(!local&&batch.demo)info+=sep+action('help','Режим HTML','link');
 if(sorting==='rank'&&batch.goal)info+='<span style="width:100%;overflow-wrap:anywhere">Цель · '+esc(batch.goal)+'</span>';
 $('#context').innerHTML='<div class="info">'+info+'</div>';
 if(!list.length){
 const dead=batch.sources.every(s=>stats[s]?.failed);
 let title='Совпадений нет',desc='Уточните ключевые слова или расширьте период.',extra=action('keywords','Изменить словарь','secondary')+action('widen','Взять 3 дня','secondary');
 if(dead){title='Не удалось проверить издания';desc=local?'Проверьте интернет или перезапустите «Монитор». Можно открыть сохранённую подборку.':'Браузер мог ограничить чтение сайтов. Для полного сбора запустите Monitor.exe из архива для Windows.';extra=action('collect','Повторить','secondary')+action('example','Открыть пример','secondary')}
 else if(filter&&needsRetry(stats[filter])){
  const st=stats[filter];
  title=st.interrupted?'Проверка прервана':'Не удалось проверить издание';
  desc=st.interrupted?'Вы открыли ленту до окончания проверки.':esc(st.reason||'Количество новостей неизвестно.');
  extra=action('clear','Все публикации','secondary')+retrySourceButton(filter)
 }
 else if(filter||$('#query').value){title='Нет совпадений в текущей ленте';desc='Попробуйте убрать фильтры.';extra=action('clear','Все публикации','secondary')}
 else if(incomplete){title='В доступных материалах совпадений нет';desc='Часть лент не охватывает выбранный период. Проверьте детали сбора.';extra+=action('report','Детали сбора','secondary')}
 $('#news').innerHTML='<div class="empty"><h3>'+title+'</h3><p>'+desc+'</p>'+extra+'</div>';return
 }
 let key='';
 $('#news').innerHTML=list.map(x=>{let label='';const group=sorting==='new'||sorting==='old',d=day(x.time);
 if(group&&key!==d){key=d;label='<div class="dateHead">'+fmtDay(x.time)+'</div>'}
 return label+card(x,!group)}).join('');
}
function persist(){
 if(batch.items.length||batch.candidates?.length){if(!save('current',archiveBatch()))notice('Не хватило места для автосохранения. Скачайте подборку в меню «Подборки».')}
}
function applyBatch(next,remember=true){
 resetAnalysis(next);
 if(!next.empty)save('emptyView',null);
 brainItems=[];
 batch=next;opened.clear();filter='';$('#query').value='';$('#searchBox').hidden=true;sorting=Object.keys(batch.rank||{}).length?'rank':'new';
 notes.rank=notes.brief='';draftGoal=batch.goal||read('goal','');brainMode='rank';
 if(remember)persist();drawBrief();drawFeed()
}
function clearFeed(silent=false){
 closeBox();
 const blank={...structuredClone(cfg),empty:true,items:[],stats:{},rank:{},brief:[],goal:''};
 if(!blank.start||!blank.end){blank.end=now();blank.start=blank.end-24*H}
 applyBatch(blank,false);
 save('emptyView',cfg);
 if(!silent){
  clearTimeout(toastTimer);$('#toast').hidden=true;
  $('#collect').focus({preventScroll:true});window.scrollTo(0,0)
 }
}
function restoreEmptyView(){
 const c=read('emptyView');
 if(!c||!own(topics,c.topic)||!Array.isArray(c.sources)||!c.sources.length||c.sources.some(s=>!own(editions,s))
   ||![0,12,24,72].includes(c.hours)||!Number.isSafeInteger(c.start)||!Number.isSafeInteger(c.end)
   ||c.start<=0||c.end>9e12||c.end<=c.start||c.end-c.start>72*H+60000)return false;
 cfg={topic:c.topic,sources:c.sources,hours:c.hours,start:c.start,end:c.end};
 clearFeed(true);hero();return true
}
function report(){
 const n=batch.items.length,ok=batch.items.filter(x=>x.status==='full').length;
 const rows=batch.sources.map(s=>{const st=batch.stats[s]||{},xs=batch.items.filter(x=>x.source===s);
 const details=needsRetry(st)?
  '<p class="warn">'+(st.interrupted?'Проверка прервана. Вы открыли ленту до её завершения.':esc(st.reason||'Не удалось получить ленты.'))+' Количество новостей неизвестно.</p>'+retrySourceButton(s)+(st.interrupted?'':checkWebsite(s)):
  '<p>По теме — '+xs.length+'. С текстом — '+xs.filter(x=>x.status==='full').length+'.'+(!xs.length?' Совпадений в доступных лентах нет.':'')+'</p>'+
  (st.from?'<p>Публикаций за период — '+st.seen+'.<br>Последняя запись в ленте — '+stamp(st.to)+' МСК.</p>':'')+
  (st.warnings||[]).map(w=>'<p class="warn">'+esc(w)+'</p>').join('')+retrySourceButton(s);
 return '<div class="reportrow" id="report-'+s+'"><div class="row">'+logo(s)+'<b>'+editions[s]+'</b></div>'+details+'</div>'
 }).join('');
 const method=aiMode?'ИИ проверяет заголовки, анонсы и доступные тексты.':'Словарь проверяет заголовки и анонсы.';
 modal('Детали сбора',comparisonDetails()+'<p>'+periodText(batch)+' МСК · '+esc(topics[batch.topic])+'</p><div class="neutral">Найдено '+n+' · С текстом '+ok+' · Частично '+(n-ok)+'</div>'+rows+'<p class="soft" style="margin-top:16px">'+(batch.fixture?'Используются восемь учебных материалов.': 'Охват ограничен доступными лентами и рубриками изданий.')+' '+method+'</p>'+(batch.fixture?'':action('collect',batch.sources.length>1?'Повторить весь сбор':'Повторить сбор','primary full')))
}
