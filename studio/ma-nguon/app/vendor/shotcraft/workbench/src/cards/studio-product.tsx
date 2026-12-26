// Added by Dinh Hung Luu Studio. Editable product scenes for the Shotcraft integration.
import React from 'react';
import {AbsoluteFill,Img,OffthreadVideo,interpolate,spring,staticFile,useCurrentFrame,useVideoConfig} from 'remotion';
import type {CardDef} from './types';
type P={title?:string;subtitle?:string;file?:string;isVideo?:boolean;accent?:string;fontSize?:number;position?:number;transparent?:boolean;duration?:number};
const Product:React.FC<P & {kind:string}>=({kind,title='Sản phẩm của bạn',subtitle='',file='',isVideo=false,accent='#ffd54a',fontSize=72,position=50,transparent=false,duration=150})=>{
  const f=useCurrentFrame(),{fps,width,height}=useVideoConfig();
  const enter=spring({frame:f,fps,config:{damping:18,stiffness:100}}),out=interpolate(f,[Math.max(0,duration-10),duration],[1,0],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});
  const media=file?(isVideo?<OffthreadVideo src={staticFile(file)} muted style={{width:'100%',height:'100%',objectFit:'cover'}}/>:<Img src={staticFile(file)} style={{width:'100%',height:'100%',objectFit:'cover'}}/>):null;
  const titleOnly=kind==='title';
  return <AbsoluteFill style={{fontFamily:'"Segoe UI",sans-serif',color:'white',background:transparent||titleOnly?'transparent':'#10141f',opacity:out}}>
    {!titleOnly&&media&&<AbsoluteFill style={{opacity:.65,transform:`scale(${1.05+f*.0003})`}}>{media}</AbsoluteFill>}
    {!titleOnly&&<AbsoluteFill style={{background:'linear-gradient(180deg,rgba(0,0,0,.15),rgba(0,0,0,.85))'}}/>}
    {kind==='hero'&&<div style={{position:'absolute',inset:'10%',border:`2px solid ${accent}`,borderRadius:Math.min(width,height)*.025,boxShadow:`0 0 ${80*enter}px ${accent}45`,transform:`perspective(1600px) rotateY(${(1-enter)*14}deg) scale(${.88+.12*enter})`}}/>}
    <div style={{position:'absolute',top:`${titleOnly?position:kind==='offer'?60:48}%`,left:'8%',right:'8%',transform:`translateY(calc(-50% + ${(1-enter)*65}px))`,opacity:enter,textAlign:'center'}}>
      <div style={{fontWeight:900,fontSize:Math.min(fontSize,width*.09),lineHeight:1.15,textShadow:'0 3px 14px #000',whiteSpace:'pre-wrap',overflowWrap:'anywhere',color:accent}}>{title}</div>
      {kind!=='benefits'&&subtitle&&<div style={{fontSize:Math.min(fontSize*.52,width*.045),lineHeight:1.4,marginTop:height*.025,whiteSpace:'pre-wrap',textShadow:'0 2px 8px #000'}}>{subtitle}</div>}
      {kind==='benefits'&&subtitle.split(/\n|•/).filter(Boolean).slice(0,4).map((s,i)=>{const p=spring({frame:Math.max(0,f-10-i*8),fps,config:{damping:18}});return <div key={i} style={{fontSize:Math.min(fontSize*.5,width*.045),padding:'14px 20px',marginTop:16,background:'#101828dd',borderLeft:`5px solid ${accent}`,borderRadius:8,opacity:p,transform:`translateX(${(1-p)*70}px)`}}>{s}</div>})}
    </div>
  </AbsoluteFill>;
};
export const STUDIO_CARDS:CardDef[]=['hero','benefits','title','offer'].map((kind,i)=>({
  id:'studio-'+kind,name:['Sản phẩm nổi bật','Điểm nổi bật','Chữ nhấn động','Giá và lời mời'][i],category:'Studio · Sản phẩm',durationInFrames:150,durationProp:'duration',accent:'#ffd54a',
  component:((p:P)=><Product {...p} kind={kind}/>) as React.ComponentType<Record<string,unknown>>,
  schema:[{type:'textarea',key:'title',label:'Tiêu đề',default:'Sản phẩm của bạn'},{type:'textarea',key:'subtitle',label:'Nội dung / mỗi lợi ích một dòng',default:''},{type:'text',key:'file',label:'Ảnh / clip trong thư viện',default:''},{type:'boolean',key:'isVideo',label:'Dùng clip video',default:false},{type:'color',key:'accent',label:'Màu nhấn',default:'#ffd54a'},{type:'slider',key:'fontSize',label:'Cỡ chữ',default:72,min:20,max:160,step:1},{type:'slider',key:'position',label:'Vị trí chữ (%)',default:50,min:5,max:95,step:1},{type:'boolean',key:'transparent',label:'Nền trong suốt',default:kind==='title'}]
}));
