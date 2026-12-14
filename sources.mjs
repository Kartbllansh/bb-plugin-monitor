import { createHash } from 'node:crypto';
import { RBC } from './rbc.mjs';
import { VK } from './vedkom.mjs';

const hosts = new Set(['www.vedomosti.ru','www.kommersant.ru','rssexport.rbc.ru','www.rbc.ru','www.autonews.ru','realty.rbc.ru']);
const editions = {ved:['www.vedomosti.ru'],kom:['www.kommersant.ru'],rbc:['www.rbc.ru','www.autonews.ru','realty.rbc.ru']};
const limit = 9 * 1024 * 1024;
const pause = ms => new Promise(resolve=>setTimeout(resolve,ms));
function checked(raw) {
  const u = new URL(raw);
  if(raw.length>3000 || u.protocol!=='https:' || !hosts.has(u.host) || u.username || u.password ||
     u.pathname.includes('monitor-demo-offline') || u.searchParams.has('demo')) throw Error('Адрес вне списка открытых источников.');
  return u;
}
const active=new Map();
const blockedUntil=new Map();
async function retrieve(initial,signal) {
  let u=checked(initial);
  for(let n=0;n<5;n++){
    signal.throwIfAborted();
    if((blockedUntil.get(u.host)||0)>Date.now())throw Object.assign(Error('Издание ограничило частоту запросов.'),{status:429});
    const res=await fetch(u,{redirect:'manual',signal,headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/133.0.0.0 Safari/537.36','Accept':'application/rss+xml, application/xml, text/html, */*'}});
    if([301,302,303,307,308].includes(res.status)){
      await res.body?.cancel();
      if(!res.headers.get('location'))throw Error('Пустой адрес перенаправления.');
      u=checked(new URL(res.headers.get('location'),u).href); continue;
    }
    if(!res.ok){
      await res.body?.cancel();const wait=res.headers.get('retry-after');
      if(res.status===429||wait){
        const until=wait&&/^\d+$/.test(wait)?Date.now()+Number(wait)*1000:Date.parse(wait||'');
        blockedUntil.set(u.host,Math.max(Date.now()+1000,Number.isFinite(until)?until:Date.now()+60000));
      }
      throw Object.assign(Error('Издание ответило HTTP '+res.status+'.'),{status:res.status,retryable:[408,500,502,503,504].includes(res.status)&&!wait});
    }
    let bytes=0; const chunks=[];
    for await(const part of res.body){bytes+=part.length;if(bytes>limit)throw Error('Размер страницы превышает 9 МБ.');chunks.push(part);}
    if(!bytes)throw Object.assign(Error('Издание вернуло пустую страницу.'),{retryable:true});
    const buffer=Buffer.concat(chunks);
    const encoding=(res.headers.get('content-type')||'')+buffer.subarray(0,200).toString('ascii');
    return new TextDecoder(/windows-1251|cp1251/i.test(encoding)?'windows-1251':'utf-8').decode(buffer);
  }
  throw Error('Слишком много перенаправлений.');
}
async function raw(url,signal){
  const host=checked(url).host;
  while((active.get(host)||0)>=3){signal.throwIfAborted();await pause(80);}
  active.set(host,(active.get(host)||0)+1);
  try{
    for(let i=0;;i++){
      try{return await retrieve(url,AbortSignal.any([signal,AbortSignal.timeout(16000)]));}
      catch(e){if(signal.aborted)throw e;
        if(!i&&(e.retryable||e.name==='TimeoutError'||e.name==='TypeError'&&e.message==='fetch failed')){await pause(700);continue;}
        const code=e.status?'http':e.name==='TimeoutError'?'timeout':e.message==='fetch failed'?'connection':'discovery';
        throw Object.assign(Error(code==='timeout'?'Время ожидания истекло.':code==='connection'?'Не удалось подключиться к сайту.':e.message),{code,status:e.status});
      }
    }
  }finally{active.set(host,active.get(host)-1);}
}
export async function discover({source,topic,start,end},signal){
  const parser=source==='rbc'?RBC:VK;
  const budget=AbortSignal.any([signal,AbortSignal.timeout(62000)]);
  const result=await parser.discover(source,topic,start,end,url=>raw(url,budget));
  const rows=new Map();
  for(const entry of result.items){
    if(!entry.title||!Number.isFinite(entry.time)||!editions[source].includes(checked(entry.url).hostname))continue;
    if(!rows.has(entry.url)||!rows.get(entry.url).lead)rows.set(entry.url,entry);
  }
  const dated=[...rows.values()];
  if(!dated.length)throw Error('В источнике не удалось распознать записи с датами.');
  const candidates=dated.filter(x=>x.time>=start&&x.time<=end).map(x=>({
    id:parseInt(createHash('sha256').update(x.url).digest('hex').slice(0,12),16)+1,source,url:x.url,time:x.time,title:x.title,lead:x.lead||'',text:'',status:x.lead?'lead':'title',match:'',issue:'',attempted:false
  }));
  const from=Math.min(...dated.map(x=>x.time)),to=Math.max(...dated.map(x=>x.time));
  return {candidates,stats:{failed:false,seen:candidates.length,from,to,warnings:[...result.warnings,...(to<start?['Последняя запись в ленте старше выбранного периода.']:[])]}};
}
export async function article({url,source},signal){
  const u=checked(url);
  if(!editions[source].includes(u.host))throw Error('Ссылка принадлежит другому изданию.');
  const data=(source==='rbc'?RBC:VK).article(source,await raw(u.href,signal),u.href);
  return {...data,attempted:true};
}
