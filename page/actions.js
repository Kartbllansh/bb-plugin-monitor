$('#fileOpen').addEventListener('change',async e=>{
 const f=e.target.files[0];if(!f)return;
 try{if(f.size>20*1024*1024)throw Error('Максимальный размер файла — 20 МБ.');const data=JSON.parse(await f.text());if(openSaved(data))notice('Подборка открыта')}catch{showErr('Не удалось прочитать файл. Выберите сохранённую подборку JSON до 20 МБ.')}e.target.value=''
});
$('#query').addEventListener('input',drawFeed);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&busy){run.ctl.abort();finishRun()}else if(e.key==='Escape'&&!dialog.open&&!$('#searchBox').hidden){$('#showSearch').focus();$('#query').value='';$('#searchBox').hidden=true;drawFeed()}});
document.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-action]');if(!b||b.disabled)return;
 const a=b.dataset.action,v=b.dataset.val;
 if(busy&&!['cancel','useFound','toggle','close','clearFeed'].includes(a))return;
 switch(a){
 case 'close':closeBox();break;
 case 'help':helpPanel();break;
 case 'files':filesPanel();break;
 case 'save':saveFile();break;
 case 'word':exportWord();break;
 case 'clearFeed':finishRun();clearFeed();break;
 case 'import':$('#fileOpen').click();break;
 case 'last':openSaved(read('current'));break;
 case 'example':closeBox();cfg.topic='auto';cfg.sources=allKeys.slice();cfg.hours=24;hero();applyBatch(demo(),false);break;
 case 'topics':modal('Отрасль',Object.entries(topics).map(([k,l])=>option('chooseTopic',k,l,cfg.topic===k)).join(''),'pop',b);break;
 case 'chooseTopic':cfg.topic=v;closeBox();hero();if(v==='custom'&&!aiMode)keywordPanel();break;
 case 'keywords':keywordPanel();break;
 case 'resetDict':$('#include').value=words[cfg.topic];$('#exclude').value=exclusions[cfg.topic]||'';showErr('');break;
 case 'saveDict':{
 const include=split($('#include').value),exclude=split($('#exclude').value);if(!include.length){showErr('Укажите хотя бы одно слово или фразу.');break}
 if(!save('dict-'+cfg.topic,{include:include.join(', '),exclude:exclude.join(', ')})){showErr('Сохранение недоступно. Разрешите локальное хранение в браузере.');break}
 closeBox();hero();notice('Словарь сохранён. Нажмите «Собрать новости».');break
 }
 case 'period':periodPanel();break;
 case 'quick':cfg.hours=+v;closeBox();hero();drawFeed();break;
 case 'setPeriod':{
 const active=dialog.querySelector('.tabs .on');
 if(active){cfg.hours=+active.dataset.val}else{
 const st=Date.parse($('#from').value+':00+03:00'),to=Date.parse($('#until').value+':00+03:00');
 if(!Number.isFinite(st)||!Number.isFinite(to)||st>=to){showErr('Начало периода должно быть раньше окончания.');break}
 if(to-st>72*H){showErr('Выберите период не длиннее трёх суток.');break}
 if(st>now()||to>now()+60000){showErr('Выберите период, который уже завершился. Время московское.');break}
 cfg={...cfg,hours:0,start:st,end:Math.min(to+59999,st+72*H,now())}
 }
 closeBox();hero();drawFeed();break
 }
 case 'sources':sourcePanel();break;
 case 'setSources':{let s=$$('[name=edition]:checked').map(b=>b.value);if(!s.length){showErr('Выберите хотя бы одно издание.');break}cfg.sources=s;hero();closeBox();break}
 case 'widen':cfg.hours=72;hero();startCollection();break;
 case 'collect':startCollection();break;
 case 'useFound':if(run)finishEarly();break;
 case 'cancel':run?.ctl.abort();finishRun();notice('Сбор остановлен. Предыдущая лента сохранена.');break;
 case 'report':report();break;
 case 'retrySource':startCollection(v);break;
 case 'retry':retryArticle(b,+v);break;
 case 'filter':filter=v;drawFeed();break;
 case 'search':$('#searchBox').hidden=false;$('#query').focus();break;
 case 'closeSearch':case 'clear':if(a==='clear')filter='';$('#query').value='';$('#searchBox').hidden=true;drawFeed();break;
 case 'sort':modal('Порядок новостей',Object.entries(orderNames).map(([k,l])=>option('order',k,l,sorting===k)).join(''),'pop',b);break;
 case 'order':if(own(orderNames,v)){closeBox();sorting=v;drawFeed()}break;
 case 'resumeRank':{
  if(brainMode!=='rank'||!brainItems.some(x=>batch.rank?.[x.id]))break;
  closeBox();sorting='rank';drawFeed();$('.feedtop').scrollIntoView({block:'nearest'});break
 }
 case 'toggle':{
 const id=+v,x=batch.items.find(n=>n.id===id),old=$('#article'+v);if(!x||!old)break;
 const above=old.getBoundingClientRect().top<0;
 if(opened.has(id))opened.delete(id);else opened.add(id);
 old.outerHTML=card(x,sorting==='rank'||sorting==='source');
 const node=$('#article'+v);if(above)node.scrollIntoView({block:'start'});if(!e.detail)node.querySelector('.headline').focus({preventScroll:true});break
 }
 case 'brain':brainPanel();break;
 case 'hideDigest':$('#digestText').hidden=!$('#digestText').hidden;b.style.transform=$('#digestText').hidden?'rotate(-90deg)':'';break;
 case 'copyDigest':{
 const text='Утренняя сводка · '+topics[batch.topic]+'\n'+periodText(batch)+' МСК\n\n'+batch.brief.map((p,i)=>(i+1)+'. '+p.text+'\n'+p.ids.map(id=>batch.items.find(x=>x.id===id).url).join('\n')).join('\n\n');
 if(await clipboard(text))notice('Сводка и ссылки скопированы');else{modal('Скопируйте сводку','<textarea rows="12" id="manual">'+esc(text)+'</textarea>');$('#manual').select()}break
 }
 }
});
const storedSettings=read('settings');if(storedSettings&&own(topics,storedSettings.topic))Object.assign(cfg,storedSettings);
if(!restoreEmptyView()){const last=read('current');if(!last||!openSaved(last))clearFeed(true)}hero();drawFeed();
