import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { discover, article } from "./sources.mjs";
import { analyze, analysisInput, validateResult } from "./analysis.mjs";

const source=z.enum(["ved","rbc","kom"]);
const task=z.discriminatedUnion("type",[
  z.object({type:z.literal("discover"),source,topic:z.enum(["auto","realty","metals","finance","it","ai","custom"]),start:z.number().int().positive(),end:z.number().int().positive()}),
  z.object({type:z.literal("article"),source,url:z.string().url().max(3000)}),
  z.object({type:z.literal("analyze"),input:analysisInput})
]);
const jobId=z.object({key:z.string().uuid()});
const storedKey=z.string().regex(/^(?:current|emptyView|goal|settings|meaning-(?:auto|realty|metals|finance|it|ai|custom)|dict-(?:auto|realty|metals|finance|it|ai|custom))$/);
export const rpcContract=defineRpcContract({
  start:{input:jobId.extend({task}),output:z.object({accepted:z.boolean()})},
  poll:{input:jobId,output:z.object({state:z.enum(["working","done","error"]),value:z.string()})},
  stop:{input:jobId,output:z.boolean()},
  verify:{input:z.object({input:analysisInput,items:z.array(z.unknown()).max(3000)}),output:z.string()},
  load:{input:z.null(),output:z.record(z.string(),z.string())},
  save:{input:z.object({key:storedKey,value:z.string().max(22*1024*1024)}),output:z.boolean()}
});
type Job={controller:AbortController,state:"working"|"done"|"error",value:string,at:number};
export default function monitor(bb:BbPluginApi){
  const db=bb.storage.database();
  db.exec("CREATE TABLE IF NOT EXISTS monitor_state (key TEXT PRIMARY KEY,value TEXT NOT NULL)");
  const jobs=new Map<string,Job>();
  bb.rpc.register(rpcContract,{
    load:()=>Object.fromEntries((db.prepare("SELECT key,value FROM monitor_state").all() as {key:string,value:string}[]).map(r=>[r.key,r.value])),
    verify:({input,items})=>JSON.stringify(validateResult(input,{items})),
    save:({key,value})=>{JSON.parse(value);db.prepare("INSERT INTO monitor_state(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(key,value);return true;},
    start:({key,task})=>{
      for(const [id,j] of jobs)if(j.state!=="working"&&j.at<Date.now()-180000)jobs.delete(id);
      if(jobs.has(key))return {accepted:true};
      if([...jobs.values()].filter(j=>j.state==="working").length>=16)throw Error("Завершите текущую проверку и повторите.");
      if(task.type==="discover"&&(task.end<=task.start||task.end-task.start>72*3600000+60000||task.end>Date.now()+60000))throw Error("Недопустимый период.");
      const j:Job={controller:new AbortController(),state:"working",value:"",at:Date.now()};jobs.set(key,j);
      const signal=j.controller.signal;
      const run=task.type==="discover"?discover(task,signal):task.type==="article"?article(task,signal):analyze(task.input,signal);
      void run.then(v=>{j.value=JSON.stringify(v);j.state="done";},e=>{j.state="error";j.value=e instanceof Error?e.message:"Не удалось завершить запрос.";}).finally(()=>{j.at=Date.now();});
      return {accepted:true};
    },
    poll:({key})=>{const job=jobs.get(key);return job?{state:job.state,value:job.value}:{state:"error" as const,value:"Проверка завершена или плагин перезапущен."};},
    stop:({key})=>{jobs.get(key)?.controller.abort();jobs.delete(key);return true;}
  });
  bb.onDispose(()=>{for(const job of jobs.values())job.controller.abort();jobs.clear();});
}
