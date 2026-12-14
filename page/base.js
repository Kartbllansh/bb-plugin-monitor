'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const paths={
 erase:'M3 19.5h5.5l12-12a1.5 1.5 0 0 0 0-2.1l-2.9-2.9a1.5 1.5 0 0 0-2.1 0l-13 13a1.5 1.5 0 0 0 0 2.1l1.9 1.9M8.2 9.8l5.9 5.9M3 19.5h18',
 word:'M14 2H5.5A1.5 1.5 0 0 0 4 3.5v17A1.5 1.5 0 0 0 5.5 22h13a1.5 1.5 0 0 0 1.5-1.5V8zM14 2v6h6M7.5 11.5l2.2 6 2.3-5.3 2.3 5.3 2.2-6',
 folder:'M3 19V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM3 10h18',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.2Q12 12 12 14M12 17h.01',
 down:'m6 9 6 6 6-6',x:'M6 6l12 12M6 18 18 6',open:'M6 18 18 6M6 6h12v12',
 sort:'M8 5h14M8 11h10M8 17h6M3 4v16m-3-3 3 3 3-3',
 refresh:'M20 5v5h-5M4 19v-5h5M19.5 9A8 8 0 0 0 5 7m-1 8a8 8 0 0 0 15 2',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0M16 16l5 5',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
 layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
 sliders:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 brain:'M12 5a3 3 0 0 0-5.8-1 4 4 0 0 0-2.7 6.2A4 4 0 0 0 4 17a4 4 0 0 0 8 1V5Zm0 0a3 3 0 0 1 5.8-1 4 4 0 0 1 2.7 6.2 4 4 0 0 1-.5 6.8 4 4 0 0 1-8 1M6.2 4Q6 6 8 7M3.5 10.2Q5 9 6.5 10M4 17q1-3 4-2m4-4q-3 .5-3-2m3 4q3 0 3 3m5.5-5.8Q19 11 18 13m-.2-9Q19 7 16 8m4 9-2-1',
 check:'m4 12 5 5L20 6',copy:'M9 9h12v12H9zM5 15H3V3h12v2',book:'M5 3h11l4 4v14H5zM9 11h7M9 15h7M9 7h3',
 download:'M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5',upload:'M12 16V4m-5 5 5-5 5 5M3 15v5h18v-5',pause:'M6 6h12v12H6z',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7h.01',right:'m9 6 6 6-6 6'
};
const ico=k=>'<svg class="ico i-'+k+'" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>';
$$('[data-icon]').forEach(x=>x.outerHTML=ico(x.dataset.icon));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=s=>String(s??'').replace(/\s+/gu,' ').trim();
const normal=s=>clean(s).toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9+]+/gu,' ').trim();
const read=(k,f=null)=>stateStore[k]??f;
function save(key,value){stateStore[key]=value;bridge('save',{key,value}).catch(()=>notice('Не удалось сохранить данные. Скачайте подборку через «Подборки».'));return true}
const editions={ved:'Ведомости',rbc:'РБК',kom:'Коммерсантъ'};
const logo=s=>'<span aria-hidden="true" class="logo '+s+'">'+({ved:'В',kom:'Ъ',rbc:''})[s]+'</span>';
const pub=x=>x.url.includes('://www.autonews.ru/')?'РБК · Autonews':x.url.includes('://realty.rbc.ru/')?'РБК · Недвижимость':editions[x.source];
const topics={auto:'Автопром',realty:'Недвижимость',metals:'Металлургия',finance:'Банки и финансы',it:'ИТ и технологии',ai:'Искусственный интеллект',custom:'Своя тема'};
const words={
auto:'автопром*, автомобильн*, автопроизвод*, автоиндустр*, авторын*, автоэксперт*, автосалон*, автодилер*, автозавод*, автоконцерн*, автокомпонент*, автокредит*, автосбор*, автоэкспорт*, автопарк*, автотовар*, электропикап*, автобренд*, авторитейл*, автотор*, автопилот*, электрокар*, электромобил*, автоваз*, автостат*, автогигант*, москвич 3, камаз*, уаз, завод газ, лада*, аурус*, утильсбор*, утилизационный сбор, автозапчаст*, кроссовер*, седан*, внедорожник*, пикап*, спорткар*, хэтчбек*, рестайлинг*, беспилотные автомобили, автомобиль, автомобилей, автомобили, автомобилям, автомобиля, автомобилем, автомобилизация, автомобилях, производство машин, машинокомплект*, продажи машин, легковуш*, китайские машины, renault, tesla, nissan, toyota, bmw, mercedes*, vw, volkswagen, audi, ford, hyundai, kia, honda, byd, geely, chery, haval, lada, aurus, xiaomi su7, porsche, skoda, volvo, lexus, exeed, jaecoo, mazda, belgee, zeekr, peugeot, chevrolet, ferrari, jaguar, gac, jetour, jetta, jac, changan, li auto, sollers, autonews, митсубиси, ситроен, рено, мерседес*, бмв, тойота, тесла, джили, соллерс, ниссан, шкода, опель, хавейл, киа, хонда',
realty:'недвижимост*, ипотек*, ипотечн*, девелопер*, жилье, жилья, жильем, квартир*, жилой комплекс, жилого комплекса, жилищн*, новостро*, новостройк*, строительств*, стройк*, застройщик*, апартамент*, многоквартирн*, девелопмент*, эскроу, аренд*, первичный рынок, рынок жилья, дом рф, росреестр*, квадратного метра, жк, фонд реновации, реновац*',
metals:'металлург*, металлопрокат*, металл, металлов, металлы, металлопродукц*, сталь, стали в россии, выплавк*, стально*, чугун*, железная руда, железной руды, железоруд*, алюмин*, никел*, меди, медь, медный, цветные металлы, норникел*, северстал*, русал*, нлмк, ммк, мечел*, евраз*, евразхолдинг, тмк, металлоинвест*, золотодобы*, лом черных металлов',
finance:'банк*, банковск*, цб, центробанк*, ключев* ставк*, вклад*, депозит*, облигац*, ипотек*, кредит*, займы, микрофинанс*, финанс*, сбер*, втб, т банк, альфа банк, мосбирж*, валют*, цифровой рубль, cбербанк, инвестиц*, эквайринг*, бирж*',
it:'технологи*, программист*, цифровизац*, ит, it, цифровые сервисы, разработчик*, софт, программное обеспечение, программного обеспечения, интернет*, кибер*, чип*, процессор*, дата центр*, мессенджер*, телеком*, смартфон*, гаджет*, облачн*, microsoft, apple, samsung, google, nvidia, смартфон*, маркетплейс*, яндекс*, вк, мтс, ростелеком*, искусственн* интеллект*, нейросет*, ии, openai, chatgpt',
ai:'искусственн* интеллект*, нейросет*, нейронн* сет*, генеративн*, нейромодел*, языков* модел*, ии, ai, чат бот*, чатбот*, chatgpt, gpt*, gemini, claude, llm*, openai, anthropic, machine learning, машинно* обучен*, deepseek, алиса ai, gigachat, гигачат, нейронк*, миджорни, midjourney, sora, copilot, большие языковые модели',
custom:''};
const exclusions={auto:'дтп, авария, совершил наезд, подорвал*, пострада*, погиб*, беспилотник*, при крушении, при атаке, дрон*, взрыв, загорелся, автокатастроф*, утонул*, уголовное дело, таксист*, перестрелк*, всу, при обстреле, затонул*, пешеход*, скрылся с места, лобовое столкновение, столкнул*, бпла, формул* 1, автогон*, снегопад*, гололед*, как завести, как починить, печк* в машин*, печк* в автомобил*, раритет*, ретроавтомобил*, редк* родстер*, ретромодел*, выставили на продажу в россии, автомобильн* пункт* пропуска, автомобильн* переход*, автомобильн* дорог*, особенности владения, наезд на, пострадал*, омбудсмен*, смертельн*, задержан*, наехал*'};
const allKeys=Object.keys(editions),own=(o,k)=>Object.hasOwn(o,k);
const local=true;
const demoItems=/*EXAMPLE*/[];
const drawings=/*ARTS*/{};
const car=$('#illustration').innerHTML;
const now=()=>Date.now(), H=3600000, zone='Europe/Moscow';
const format=(t,options)=>new Date(t).toLocaleString('ru-RU',{timeZone:zone,...options});
const day=t=>new Date(t+3*H).toISOString().slice(0,10), dt=t=>new Date(t+3*H).toISOString().slice(0,16);
const hh=t=>format(t,{hour:'2-digit',minute:'2-digit'}), md=t=>format(t,{month:'2-digit',day:'2-digit'}), stamp=t=>md(t)+' в '+hh(t);
const periodText=cfg=>day(cfg.start)===day(cfg.end)?md(cfg.start)+' · '+hh(cfg.start)+'–'+hh(cfg.end):md(cfg.start)+' '+hh(cfg.start)+' – '+md(cfg.end)+' '+hh(cfg.end);
const fmtDay=t=>format(t,{day:'numeric',month:'long',year:'numeric'}).replace(' г.','');
const fmtRange=cfg=>({12:'За 12 часов',24:'За 24 часа',72:'За 3 дня',0:'Свой период'})[cfg.hours];
const numberText=(n,arr=['публикация','публикации','публикаций'])=>n+' '+arr[(n%100>=11&&n%100<=14)?2:n%10===1?0:[2,3,4].includes(n%10)?1:2];
const dictionary=t=>read('dict-'+t)||{include:words[t],exclude:exclusions[t]||''};
const split=s=>[...new Set((s||'').split(/[,;\n]+/).map(x=>clean(x).toLowerCase()).filter(x=>normal(x)))];
function wordTest(list){
 const entries=split(list).map(raw=>[raw,raw.split(/\s+/).flatMap(w=>normal(w).split(' ').filter(Boolean).map(s=>[s,w.endsWith('*')]))]);
 return sentence=>{
  const tokens=normal(sentence).split(' ');
  return entries.find(([word,tests])=>tokens.some((_,i)=>tests.every(([p,prefix],j)=>prefix?tokens[i+j]?.startsWith(p):tokens[i+j]===p)))?.[0]||''
 }
}
function allowed(x){
 try{
  const u=new URL(x.url);
  return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&own(editions,x.source)&&
  ({rbc:['www.rbc.ru','www.autonews.ru','realty.rbc.ru'],ved:['www.vedomosti.ru'],kom:['www.kommersant.ru']})[x.source].includes(u.host)
 }catch{return false}
}
const statusText={lead:'Только анонс',title:'Текст не загружен',partial:'Фрагмент',paywall:'По подписке',full:'Текст получен'};
const demo=()=>({version:1,demo:true,topic:'auto',sources:allKeys,items:structuredClone(demoItems),stats:{},start:Date.parse('2026-12-12T00:00+03:00'),end:Date.parse('2026-12-14T20:00+03:00'),goal:'',rank:{},brief:[],hours:72});
let batch=demo(), cfg={topic:'auto',hours:24,sources:allKeys.slice(),start:now()-24*H,end:now()},filter='',sorting='new',opened=new Set(),busy=false,run=null;
const notes={rank:'',brief:''}; let draftGoal='',brainMode='rank',brainItems=[],toastTimer,dialogAnchor=null;
const dialog=$('#dialog');
function notice(msg){clearTimeout(toastTimer);$('#toast').textContent=msg;$('#toast').hidden=false;toastTimer=setTimeout(()=>$('#toast').hidden=true,3600)}
function showErr(msg){let e=$('#err');if(e){e.hidden=!msg;e.textContent=msg;if(msg)e.scrollIntoView({block:'nearest'})}else notice(msg)}
function closeBox(){if(dialog.open)dialog.close()}
function action(name,txt,cls='secondary',val=''){return '<button class="'+cls+'" data-action="'+name+'" data-val="'+esc(val)+'">'+txt+'</button>'}
function modal(title,html,style='',anchor=null){
 dialog.className=style;dialog.removeAttribute('style');
 dialog.innerHTML=(style==='pop'?'<h2 id="dialogTitle" hidden>'+title+'</h2>':'<div class="sectTop"><h2 id="dialogTitle">'+title+'</h2><button class="icon" aria-label="Закрыть" data-action="close">'+ico('x')+'</button></div>')+html+'<div class="error" id="err" role="alert" hidden></div>';
 if(!dialog.open)dialog.showModal();
 dialogAnchor=anchor;
 if(style==='pop'&&anchor){const r=anchor.getBoundingClientRect(),h=dialog.offsetHeight;dialog.style.left=Math.max(9,Math.min(innerWidth-dialog.offsetWidth-12,r.left))+'px';dialog.style.top=Math.max(9, Math.min(innerHeight-h-10,r.bottom+7))+'px'}
 dialog.scrollTop=0
}
dialog.addEventListener('click',e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeBox()}});
window.addEventListener('resize',()=>{if(dialog.open&&dialog.classList.contains('pop'))closeBox()});
function fresh(){
 if(batch.empty){$('#stale').hidden=true;return}
 const diff=!batch.fixture&&!batch.legacy&&(cfg.topic!==batch.topic||cfg.sources.join()!==batch.sources.join()||(!batch.demo&&(cfg.hours!==batch.hours||(!cfg.hours&&(cfg.start!==batch.start||cfg.end!==batch.end))||!!batch.dict&&JSON.stringify(dictionary(cfg.topic))!==JSON.stringify(batch.dict))));
 const flag=$('#stale');
 flag.hidden=!diff;
 if(diff)flag.textContent='Новые параметры ещё не применены. В ленте — '+(batch.demo?'пример «Автопром».':'предыдущая подборка.')+' Нажмите «Собрать новости».'
}
function hero(){
 save('settings',structuredClone(cfg));
 syncMode();
 fresh();
 $('#subjectTitle').textContent=topics[cfg.topic];
 $('#industry').style.fontSize=topics[cfg.topic].length>19?'clamp(23px,3.2vw,40px)':'';
 $('#illustration').innerHTML=cfg.topic==='auto'?car:drawings[cfg.topic]||'';
 $('#sourceLabel').textContent=cfg.sources.length===3?'Все издания':cfg.sources.length===1?editions[cfg.sources[0]]:'Два издания';
 $('#periodLabel').textContent=fmtRange(cfg);$('#periodLabel').parentElement.title=cfg.hours?'Выбрать период':periodText(cfg)+' МСК';
 $('#words').title='Ключевые слова · '+split(dictionary(cfg.topic).include).length;
}
