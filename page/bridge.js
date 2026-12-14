const stateStore=Object.create(null),receipts=new Map();
window.addEventListener('message',e=>{
 if(e.source!==parent||e.data?.monitor!==1)return;
 const receipt=receipts.get(e.data.id);if(!receipt)return;
 receipts.delete(e.data.id);e.data.ok?receipt.resolve(e.data.value):receipt.reject(Error(e.data.value));
});
function bridge(method,args,signal){
 if(signal?.aborted)return Promise.reject(Error('Отменено.'));
 const id=typeof crypto.randomUUID==='function'?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(Number(c)^crypto.getRandomValues(new Uint8Array(1))[0]&15>>Number(c)/4).toString(16));
 return new Promise((resolve,reject)=>{
  const abort=()=>{receipts.delete(id);void bridge('cancel',{key:id}).catch(()=>{});reject(Error('Отменено.'));};
  const finish=fn=>v=>{signal?.removeEventListener('abort',abort);fn(v);};
  receipts.set(id,{resolve:finish(resolve),reject:finish(reject)});
  signal?.addEventListener('abort',abort,{once:true});parent.postMessage({monitor:1,id,method,args},'*');
 });
}
document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!a||a.download)return;e.preventDefault();if(a.href.startsWith('https://'))bridge('open',{url:a.href}).catch(()=>{});});
