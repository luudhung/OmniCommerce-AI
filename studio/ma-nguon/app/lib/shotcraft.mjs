import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {spawn,spawnSync} from 'child_process';
import {fileURLToPath} from 'url';
import {createRequire} from 'module';
const require = createRequire(import.meta.url), D = require('./dung-video.js');
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const WB = path.join(APP, 'vendor', 'shotcraft', 'workbench');
const PROJECTS = path.join(APP, 'shotcraft-du-an'), MEDIA = path.join(APP, 'media');
const jobs = new Map();
export const activeJobs=()=>[...jobs.values()].filter(j=>j.status==='running');
function cancelJob(j){j.status='cancelled';if(process.platform==='win32')spawnSync('taskkill',['/PID',String(j.child.pid),'/T','/F'],{windowsHide:true});else j.child.kill('SIGTERM');}
export const cancelAll=()=>activeJobs().forEach(cancelJob);
export const SHOTCRAFT_CARDS = [
  {id:'studio-hero', name:'Sản phẩm nổi bật', description:'Cận cảnh ảnh/clip sản phẩm thật, ánh sáng và thẻ tiêu đề chuyển động'},
  {id:'studio-benefits', name:'Điểm nổi bật', description:'Các lợi ích lần lượt xuất hiện trên ảnh/clip thật'},
  {id:'studio-title', name:'Chữ nhấn động', description:'Chữ nhấn trên nền trong suốt, dùng ngắn ở hook hoặc từ khóa'},
  {id:'studio-offer', name:'Giá và lời mời', description:'Sản phẩm thật, giá người dùng cung cấp và lời kêu gọi cuối video'}
];
export function status() {
  const installed=fs.existsSync(path.join(WB,'node_modules','@remotion','cli','remotion-cli.js'));
  return {ready:installed&&fs.existsSync(path.join(WB,'dist','index.html')), installed, cards:SHOTCRAFT_CARDS, upstream:'71d8bb7baa8c06a1bf74e2b6b6ce25169f314dc1'};
}
const idOf = id => { if (!/^[\w-]{1,100}$/.test(String(id||''))) throw new Error('Mã dự án Shotcraft không hợp lệ'); return String(id); };
const projectFile = id => path.join(PROJECTS,idOf(id)+'.json');
function safeFile(root, value) {
  const f = path.resolve(root,String(value));
  if (!f.startsWith(path.resolve(root)+path.sep)) throw new Error('Đường dẫn không hợp lệ');
  return f;
}
const mediaName = value => { const n=String(value||''); if (!n || path.basename(n)!==n || n.includes('/')||n.includes('\\')) throw new Error('Tên media không hợp lệ'); return n; };
export function validateProject(p) {
  if (!p || !Array.isArray(p.tracks) || p.tracks.length>80) throw new Error('Timeline Shotcraft không hợp lệ');
  if (![24,25,30,50,60].includes(p.fps) || !Number.isInteger(p.width)||!Number.isInteger(p.height)||p.width<64||p.height<64||p.width>3840||p.height>3840) throw new Error('Kích thước hoặc FPS không hợp lệ');
  let count=0;
  for(const t of p.tracks) for(const c of t.clips||[]) {
    if (++count>2000 || !/^[\w:~.-]{1,160}$/.test(c.cardId) || !Number.isFinite(c.start)||c.start<0 || !Number.isFinite(c.duration)||c.duration<1||c.start+c.duration>p.fps*3600) throw new Error('Cảnh Shotcraft không hợp lệ');
    for(const k of ['speed','scale','opacity','x','y','inOffset']) if(!Number.isFinite(c[k])) throw new Error('Thông số cảnh không hợp lệ');
    if(c.speed<0.25||c.speed>4||c.inOffset<0) throw new Error('Tốc độ hoặc điểm cắt không hợp lệ');
    const f=c.props?.file;
    if(f && (typeof f!=='string'||/^\w+:|^\/|(?:^|\/)\.\.(?:\/|$)|\\/.test(f))) throw new Error('Chỉ dùng media trong thư viện local');
  }
  return p;
}
export function saveProject(id,p) {
  validateProject(p);fs.mkdirSync(PROJECTS,{recursive:true});
  const f=projectFile(id), temp=f+'.'+crypto.randomBytes(5).toString('hex')+'.tmp';
  fs.writeFileSync(temp,JSON.stringify(p));fs.renameSync(temp,f);return p;
}
export function readProject(id) { const f=projectFile(id);return fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):null; }
const clip=(cardId,start,duration,props={},extra={})=>({id:crypto.randomBytes(6).toString('hex'),cardId,start:Math.max(0,Math.round(start)),duration:Math.max(1,Math.round(duration)),inOffset:0,speed:1,opacity:1,scale:1,x:0,y:0,props,...extra});
export function fromStudio(m,scenes=[],baseFile='') {
  const fps=30,[width,height]=D.khungOf(m), layout=D.layout(m),frames=s=>Math.round(Math.max(0,+s||0)*fps),visual=[],audio=[],text=[];
  if(baseFile&&layout.total>0)visual.push(clip('video-clip',0,frames(layout.total),{file:'media/'+mediaName(baseFile),fit:'cover',muted:false,volume:1},{label:'Bản dựng Studio · có thể tách cảnh'}));
  for(const [index,k] of layout.clips.entries()) {
    const c=m.clips[index];if(!c)continue;
    if(baseFile)continue;
    if(c.type==='color'){visual.push(clip('text-basic',frames(k.start),frames(k.len),{content:'',bg:c.color||'#10131c'}));continue;}
    const props={file:'media/'+mediaName(c.file),fit:c.fit==='contain'?'contain':'cover',muted:!!c.mute,volume:c.volume??1};
    visual.push(clip(c.type==='image'?'image-clip':'video-clip',frames(k.start),frames(k.len),props,{inOffset:frames(c.in),speed:Math.min(4,Math.max(.25,c.speed||1)),label:c.file}));
  }
  for(const a of m.audio||[]) audio.push(clip('audio-clip',frames(a.start),frames(a.dur||layout.total),{file:'media/'+mediaName(a.file),volume:a.volume??1},{inOffset:frames(a.in),speed:Math.min(4,Math.max(.25,a.speed||1)),label:a.kind==='voice'?'Giọng đọc đã duyệt':a.file}));
  if(!baseFile)for(const t of m.texts||[]) text.push(clip('studio-title',frames(t.start),frames(t.dur),{title:String(t.text||'').replace(/\*/g,''),subtitle:'',accent:t.color||'#ffe14d',fontSize:t.size||64,position:t.y||50,transparent:true}));
  const motion=[];
  for(const s of (Array.isArray(scenes)?scenes:[]).slice(0,12)) {
    if(!SHOTCRAFT_CARDS.some(c=>c.id===s.card_id))continue;
    const start=Math.min(layout.total,Math.max(0,+s.bat_dau||0)),dur=Math.min(Math.max(.5,+s.thoi_luong||3),layout.total-start);if(dur<=0)continue;
    const source=layout.clips.find(c=>c.file&&start>=c.start&&start<c.start+c.len)?.file || (m.media||[]).find(f=>/\.(png|jpe?g|webp)$/i.test(f)) || (m.clips||[]).find(c=>c.file&&c.type==='video')?.file || '';
    motion.push(clip(s.card_id,frames(start),frames(dur),{title:String(s.tieu_de||''),subtitle:String(s.phu_de||''),file:source?'media/'+mediaName(source):'',isVideo:/\.(mp4|mov|webm|mkv)$/i.test(source),accent:s.mau||'#ffd54a',fontSize:Math.round(width*.06),position:50,transparent:s.card_id==='studio-title',duration:frames(dur)}));
  }
  return validateProject({name:m.name||'Shotcraft',fps,width,height,background:m.bg||'#10131c',tracks:[{id:'motion',name:'Shotcraft · AI',clips:motion},{id:'text',name:'Chữ và phụ đề',clips:text},{id:'visual',name:'Clip / ảnh',clips:visual},{id:'audio',name:'Giọng đọc và âm thanh',clips:audio}]});
}
function copyTree(src,dest) {
  if(!fs.existsSync(src))return;fs.mkdirSync(dest,{recursive:true});
  for(const e of fs.readdirSync(src,{withFileTypes:true})) {
    const a=path.join(src,e.name),b=path.join(dest,e.name);
    if(fs.statSync(a).isDirectory())copyTree(a,b);else {try{fs.linkSync(a,b);}catch{fs.copyFileSync(a,b);}}
  }
}
export function exportProject(p,outDir) {
  validateProject(p);if([...jobs.values()].some(j=>j.status==='running')) throw new Error('Đang xuất một video Shotcraft khác');
  const id=crypto.randomBytes(8).toString('hex'),dir=path.join(APP,'build','shotcraft-render-'+id);fs.mkdirSync(dir,{recursive:true});
  const pub=path.join(dir,'public');fs.mkdirSync(path.join(pub,'media'),{recursive:true});
  for(const t of p.tracks)for(const c of t.clips||[]){const f=c.props?.file;if(f?.startsWith('media/')){const n=mediaName(f.slice(6)),src=path.join(MEDIA,n),dst=path.join(pub,'media',n);if(!fs.existsSync(src))throw new Error('Không thấy media: '+n);if(!fs.existsSync(dst)){try{fs.linkSync(src,dst);}catch{fs.copyFileSync(src,dst);}}}}
  // Resolve only library assets and media used by this timeline, not the entire user's library.
  for(const n of ['textures','legacy-textures','bgmlib'])copyTree(path.join(WB,'public',n),path.join(pub,n));
  const props=path.join(dir,'props.json');fs.writeFileSync(props,JSON.stringify({project:p,renderExact:true}));
  fs.mkdirSync(outDir,{recursive:true});const name=(p.name||'Shotcraft').replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,70)+'-'+Date.now()+'.mp4',output=path.join(outDir,name);
  const job={id,status:'running',progress:0,output,lastLine:'Đang khởi động bộ xuất Remotion',name};jobs.set(id,job);
  const child=spawn(process.execPath,[path.join(WB,'node_modules','@remotion','cli','remotion-cli.js'),'render','src/remotion/index.ts','Main',output,'--props='+props,'--public-dir='+pub,'--concurrency=2','--log=verbose'],{cwd:WB,windowsHide:true});job.child=child;
  const log=buf=>{const lines=String(buf).replace(/\x1b\[[0-9;]*m/g,'').split(/[\r\n]/).filter(Boolean);for(const l of lines){job.lastLine=l.slice(-600);const bundle=l.match(/Bundling\s+(\d+)%/i),m=l.match(/(Rendered|Encoded)\s+(\d+)\/(\d+)/i);if(bundle)job.progress=Math.max(job.progress,Math.min(.2,+bundle[1]/500));if(m)job.progress=Math.max(job.progress,Math.min(.99,/rendered/i.test(m[1])?.2+.7*+m[2]/+m[3]:.9+.09*+m[2]/+m[3]));}};
  child.stdout.on('data',log);child.stderr.on('data',log);
  child.on('error',e=>{job.status='error';job.error={code:'spawnFailed',details:e.message};});
  child.on('close',code=>{if(job.status!=='cancelled'){job.status=code===0?'done':'error';if(code===0)job.progress=1;else job.error||={code:'renderFailed',details:job.lastLine};}try{fs.rmSync(dir,{recursive:true,force:true});if(job.status!=='done')fs.rmSync(output,{force:true});}catch{}});
  return {id};
}
export async function route(req,res,url,{readBody,sendJson,sendFile,outDir,getOutDir,openFolder}) {
  const p=url.pathname,get=req.method==='GET',post=req.method==='POST';
  if(get&&p==='/api/shotcraft/status'){sendJson(res,status());return true;}
  if(get&&p==='/api/shotcraft/project'){sendJson(res,{project:readProject(url.searchParams.get('id'))});return true;}
  if(post&&p==='/api/shotcraft/project'){const b=JSON.parse(await readBody(req));saveProject(b.id,b.project);sendJson(res,{ok:true});return true;}
  if(post&&p==='/api/shotcraft/import'){const b=JSON.parse(await readBody(req)),old=readProject(b.id);if(b.baseFile&&(!/^shotcraft-base-/.test(b.baseFile)||!fs.existsSync(path.join(MEDIA,mediaName(b.baseFile)))))throw new Error('Không thấy bản dựng nền Studio');if(old&&b.replace)fs.copyFileSync(projectFile(b.id),projectFile(b.id)+'.'+Date.now()+'.bak');const project=old&&!b.replace?old:saveProject(b.id,fromStudio(b.model,b.scenes||b.model.shotcraftScenes,b.baseFile||''));sendJson(res,{ok:true,project});return true;}
  if(post&&p==='/api/shotcraft/export'){const b=JSON.parse(await readBody(req));sendJson(res,exportProject(b.project,getOutDir?getOutDir():outDir));return true;}
  const match=p.match(/^\/api\/shotcraft\/export\/([a-f0-9]+)(\/(?:reveal|cancel))?$/);
  if(match){const j=jobs.get(match[1]);if(!j){sendJson(res,{error:{code:'notFound'}},404);return true;}
    if(post&&match[2]==='/reveal'&&j.status==='done'){openFolder(j.output);sendJson(res,{ok:true});return true;}
    if(post&&match[2]==='/cancel'&&j.status==='running'){cancelJob(j);sendJson(res,{ok:true});return true;}
    const {child,...data}=j;sendJson(res,data);return true;
  }
  if(get&&(p==='/shotcraft'||p.startsWith('/shotcraft/'))){const name=p==='/shotcraft'||p==='/shotcraft/'?'index.html':decodeURIComponent(p.slice(11));sendFile(req,res,safeFile(path.join(WB,'dist'),name));return true;}
  for(const prefix of ['textures','legacy-textures','bgmlib'])if(get&&p.startsWith('/'+prefix+'/')){sendFile(req,res,safeFile(path.join(WB,'public'),decodeURIComponent(p.slice(1))));return true;}
  return false;
}
