import test from 'node:test';
import assert from 'node:assert/strict';
import {article, discover} from '../sources.mjs';
import {RBC} from '../rbc.mjs';
import {VK} from '../vedkom.mjs';
import {validateResult} from '../analysis.mjs';

const rows=[{id:1,title:'Новая поставка',lead:'Продано 12 машин.',text:'Доставка началась в мае.'},{id:2,title:'Поставка запланирована',lead:'Срок уточняется.',text:''}];
test('reference checks reject invented quotes, unknown IDs, missing and duplicate scores',()=>{
 const input={kind:'rank',rows,units:rows.map(r=>({id:r.id,ids:[r.id]}))};
 const values=rows.map(r=>({id:r.id,score:61,reason:'Сведения о поставках',known:r.title,confidence:'Слова источника',watch:'',refs:[{id:r.id,quote:r.lead}]}));
 assert.equal(validateResult(input,{items:values}).length,2);
 for(const items of [[values[0]],[values[0],values[0]],[{...values[0],score:101},values[1]],[{...values[0],refs:[{id:1,quote:'Продано 30 машин.'}]},values[1]],[{...values[0],refs:[{id:2,quote:rows[1].lead}]},values[1]]])assert.throws(()=>validateResult(input,{items}));
});
test('groups are a partition and source facts remain inside their event',()=>{
 const g={ids:[1,2],title:'Доставка',text:'Заявлены поставки',facts:[{text:'Начало',refs:[{id:1,quote:rows[0].text}]}]};
 assert.equal(validateResult({kind:'events',rows},{items:[g]}).length,1);
 for(const groups of [[{...g,ids:[1]}],[{...g,ids:[1,1,2]}],[{...g,ids:[2]},{...g,ids:[1]}]])assert.throws(()=>validateResult({kind:'events',rows},{items:groups}));
});
test('complete HTML documents yield visible text and respect subscription barriers',()=>{
 const html='<html><head><meta name="description" content="Анонс"></head><body><div class="article__body"><p class="box-paragraph__text">Первый абзац</p><p class="box-paragraph__text">Последний абзац</p></div></body></html>';
 const v=VK.article('ved',html);assert.equal(v.status,'full');assert.match(v.text,/Последний абзац/);
 assert.equal(VK.article('ved',html.replace('<p class="box-paragraph__text">Последний','<div class="box-paywall">Доступ по подписке</div><p class="box-paragraph__text">Последний')).status,'paywall');
 const r=RBC.article('rbc','<html><body><div class="js-article-body"><p>Первый абзац статьи</p><p>Последний абзац</p></div></body></html>');assert.match(r.text,/Последний абзац/);
});
test('server refuses fixture originals and redirects outside the publisher list',async()=>{
 const signal=new AbortController().signal;
 await assert.rejects(article({source:'rbc',url:'https://www.rbc.ru/monitor-demo-offline/01'},signal));
 const previous=globalThis.fetch;let calls=0;
 try{globalThis.fetch=async()=>{calls++;return new Response(null,{status:302,headers:{location:'https://example.org/'}});};
 await assert.rejects(article({source:'rbc',url:'https://www.rbc.ru/news/0123456789abcdef01234567'},signal));assert.equal(calls,1);}finally{globalThis.fetch=previous;}
});
test('temporary failures retry once, HTTP 403 stays an explicit source failure',async()=>{
 const previous=globalThis.fetch;const signal=new AbortController().signal;let calls=0;
 try{
  globalThis.fetch=async()=>{calls++;return new Response(calls===1?'':'<html><head><meta name="description" content="Только анонс"></head><body></body></html>',{status:calls===1?503:200});};
  const r=await article({source:'rbc',url:'https://www.rbc.ru/news/0123456789abcdef01234567'},signal);
  assert.equal(calls,2);assert.equal(r.status,'lead');
  globalThis.fetch=async()=>new Response(null,{status:403});
  await assert.rejects(discover({source:'ved',topic:'auto',start:Date.now()-86400000,end:Date.now()},signal),/403/);
 }finally{globalThis.fetch=previous;}
});
