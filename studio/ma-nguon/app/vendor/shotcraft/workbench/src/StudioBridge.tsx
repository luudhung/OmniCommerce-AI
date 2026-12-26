// Added by Dinh Hung Luu Studio: project persistence and explicit save acknowledgements.
import React,{useEffect,useState} from 'react';
import {useStore} from './store';
import type {ProjectData} from './types';
const id=new URLSearchParams(location.search).get('studioProject');
export const StudioBridge:React.FC=()=>{
  const [state,setState]=useState('Đang mở dự án…');
  const [ready,setReady]=useState(!id);
  useEffect(()=>{
    if(!id){setState('Dự án độc lập · lưu JSON để giữ bản dựng');return;}
    let active=true,loaded=false,closing=false,timer:ReturnType<typeof setTimeout>,stop:(()=>void)|undefined;
    let pending:ProjectData|null=null,saving=false;
    const ack=()=>{if(closing&&loaded&&!saving&&!pending){closing=false;parent.postMessage({type:'studio-shotcraft-saved'},location.origin);}};
    const save=async()=>{if(saving||!pending)return;saving=true;let success=false;const project=pending;pending=null;try{const r=await fetch('/api/shotcraft/project',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,project})});if(!r.ok)throw new Error(await r.text());success=true;if(active)setState(pending?'Đang lưu…':'✓ Đã lưu trong Studio');}catch(e){pending||=project;if(active)setState('⚠ Chưa lưu: '+String(e));}finally{saving=false;if(pending&&active)timer=setTimeout(save,closing&&success?0:1200);else ack();}};
    fetch('/api/shotcraft/project?id='+encodeURIComponent(id)).then(r=>r.json()).then(data=>{if(!active)return;if(!data.project)throw new Error('Không thấy dự án');useStore.getState().setProject(data.project);loaded=true;setReady(true);setState('✓ Đã lưu trong Studio');stop=useStore.subscribe((s,prev)=>{if(s.project===prev.project)return;pending=s.project;setState('Đang lưu…');clearTimeout(timer);timer=setTimeout(save,800);});}).catch(e=>setState('⚠ '+String(e)));
    const message=(e:MessageEvent)=>{if(e.source!==parent||e.origin!==location.origin||e.data?.type!=='studio-shotcraft-close'||!loaded)return;closing=true;pending=useStore.getState().project;clearTimeout(timer);void save();};
    const unload=()=>{if(!loaded)return;const project=pending||useStore.getState().project;navigator.sendBeacon('/api/shotcraft/project',new Blob([JSON.stringify({id,project})],{type:'application/json'}));};
    window.addEventListener('message',message);window.addEventListener('pagehide',unload);
    return()=>{active=false;clearTimeout(timer);stop?.();window.removeEventListener('message',message);window.removeEventListener('pagehide',unload);};
  },[]);
  return <>{!ready&&<div role="status" style={{position:'fixed',inset:0,zIndex:9999,background:'#10151d',display:'grid',placeItems:'center',color:'#ddd'}}>{state}</div>}<div style={{position:'fixed',bottom:4,right:12,zIndex:10000,fontSize:11,color:state.startsWith('⚠')?'#ffb380':'#8cddba',background:'#10151ddd',padding:'3px 9px',borderRadius:5}}>{state}</div></>;
};
