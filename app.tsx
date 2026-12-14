import { useEffect, useRef, useState } from "react";
import { definePluginApp, experimental_PluginIcon as PluginIcon, useRpc, useBbNavigate } from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "./server";
import page from "./page.json";
import "./launcher.css";

const feedPath = "feed";
const volumes = "monitor/volumes";

function MonitorShortcut() {
  const navigate = useBbNavigate();
  return (
    <button className="monitor-shortcut" type="button" aria-label="Открыть Монитор" onClick={() => navigate.toPluginPanel(feedPath)}>
      <span className="monitor-shortcut-mark" aria-hidden="true">
        <PluginIcon pluginId="monitor" icon={volumes} className="monitor-shortcut-glyph" />
      </span>
      <span className="monitor-shortcut-copy">
        <strong>Монитор</strong>
        <span>Отраслевые новости</span>
      </span>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M3 8h9m-4-4 4 4-4 4" />
      </svg>
    </button>
  );
}

function Monitor(){
  const rpc=useRpc<typeof rpcContract>();
  const nav=useBbNavigate();
  const frame=useRef<HTMLIFrameElement>(null);
  const api=useRef({rpc,nav});api.current={rpc,nav};
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    let mounted=true;
    const pending=new Set<string>();
    let saves=Promise.resolve<unknown>(undefined);
    async function receive(event:MessageEvent){
      if(event.source!==frame.current?.contentWindow||event.data?.monitor!==1)return;
      const {id,method,args}=event.data;
      if(typeof id!=="string"||!args||typeof method!=="string")return;
      const caller=api.current.rpc;
      function reply(ok:boolean,value:unknown){if(mounted)frame.current?.contentWindow?.postMessage({monitor:1,id,ok,value},"*");}
      try{
        if(method==="load"){await saves;reply(true,await caller.call("load",null));}
        else if(method==="save"){saves=saves.catch(()=>{}).then(()=>caller.call("save",{key:args.key,value:JSON.stringify(args.value)}));await saves;reply(true,true);}
        else if(method==="verify"){reply(true,JSON.parse(await caller.call("verify",args)));}
        else if(method==="run"){
          pending.add(id);
          await caller.call("start",{key:id,task:args});
          while(mounted&&pending.has(id)){
            const state=await caller.call("poll",{key:id});
            if(state.state!=="working"){if(state.state==="error")throw Error(state.value);reply(true,JSON.parse(state.value));break;}
            await new Promise(resolve=>setTimeout(resolve,args.type==="analyze"?500:180));
          }
          if(!mounted||!pending.has(id))await caller.call("stop",{key:id});
          pending.delete(id);
        }else if(method==="cancel"){
          if(pending.delete(args.key))await caller.call("stop",{key:args.key});reply(true,true);
        }else if(method==="open"){
          const url=new URL(args.url);
          const hosts=["www.vedomosti.ru","www.kommersant.ru","www.rbc.ru","realty.rbc.ru","www.autonews.ru","arg.tools","t.me"];
          if(url.protocol!=="https:"||!hosts.includes(url.host)||url.username||url.password||url.href.includes("monitor-demo-offline"))throw Error("Ссылка недоступна.");
          reply(true,api.current.nav.openUrl(url.href));
        }else if(method==="download"){
          if(!(args.data instanceof ArrayBuffer)||args.data.byteLength>25*1024*1024||!/^.+\.(json|docx)$/.test(args.name))throw Error("Файл не распознан.");
          const link=document.createElement("a");const url=URL.createObjectURL(new Blob([args.data],{type:args.name.endsWith(".json")?"application/json":"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}));
          link.href=url;link.download=args.name.replace(/[\\/]/g,"-");document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),20000);reply(true,true);
        }
      }catch(e){pending.delete(id);reply(false,e instanceof Error?e.message:"Не удалось выполнить действие.");}
    }
    window.addEventListener("message",receive);setReady(true);
    return ()=>{mounted=false;window.removeEventListener("message",receive);for(const key of pending)void api.current.rpc.call("stop",{key}).catch(()=>{});pending.clear();};
  },[]);
  return ready?<iframe ref={frame} title="Монитор — отраслевые новости" sandbox="allow-scripts allow-downloads" srcDoc={page} style={{width:"100%",height:"100%",minHeight:240,flex:"1 1 0",border:0,display:"block",background:"white"}}/>:null;
}
export default definePluginApp(app => {
  app.slots.navPanel({ id: "feed", path: feedPath, title: "Монитор", icon: volumes, component: Monitor });
  app.slots.homepageSection({ id: "open-monitor", title: "Монитор", component: MonitorShortcut });
  app.slots.experimental_threadAction({
    id: "open-feed",
    title: "Монитор",
    icon: volumes,
    group: "monitor",
    placement: "header",
    item: ({ navigate }) => ({
      label: "Монитор",
      detail: "Открыть отраслевую ленту",
      icon: volumes,
      run: () => navigate.toPluginPanel(feedPath),
    }),
  });
});
