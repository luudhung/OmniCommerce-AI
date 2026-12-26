/* Native Studio entry and the embedded Shotcraft Workbench. */
async function ensureShotcraft() {
  const state=await api('/api/shotcraft/status');if(state.ready)return true;
  $('#mcard').innerHTML='<h2>Chuẩn bị Shotcraft</h2><p>Cài một lần bộ dựng Motion Workbench và Remotion để chỉnh cảnh, timeline và xuất MP4.</p><p class="hint">Mã Shotcraft: Apache-2.0. Remotion có điều kiện cấp phép riêng cho việc sử dụng thương mại và phân phối phần mềm. <a href="https://www.remotion.dev/docs/license" target="_blank" rel="noopener">Xem giấy phép Remotion</a>.</p><div id="sc-install" class="progress"></div>';
  $('#modal').classList.add('on');const progress=$('#sc-install');
  try{await runJob('/api/job/shotcraft-setup',log=>{const p=jobProg(log);showProg(progress,{title:'Đang chuẩn bị Shotcraft',pct:p?.pct??null,buoc:p?.buoc||'Cài bộ dựng video…'});},{});closeModal();return true;}
  catch(e){showProg(progress,{title:'Chưa chuẩn bị xong',buoc:e.message});return false;}
}
async function openShotcraft(options={}) {
  pause();if(!await ensureShotcraft())return;
  const project=M, id=M.shotcraftId||PID||('sc-'+Date.now());
  const previous=await api('/api/shotcraft/project?id='+enc(id));
  let baseFile='';
  if((!previous.project||options.replace)&&M.clips.length){
    $('#mcard').innerHTML='<h2>Chuẩn bị bản dựng cho Shotcraft</h2><p>Giữ nguyên hình, chữ, bộ lọc và chuyển cảnh của Studio. Giọng đọc và nhạc được đưa sang thành track riêng.</p><div id="sc-base" class="progress"></div>';$('#modal').classList.add('on');const p=$('#sc-base');
    try{const r=await runJob('/api/job/shotcraft-base',log=>{const x=hfProg(log);showProg(p,{title:'Đang chuẩn bị hình dựng',pct:x?.pct??null,buoc:x?.text||'Kết xuất bản nền Studio…'});},{model:M},null);baseFile=r.file;}
    catch(e){showProg(p,{title:'Chưa chuyển được bản dựng',buoc:e.message});return;}
  }
  if(M!==project){toast('Dự án đang mở đã đổi. Mở Shotcraft lại từ đúng dự án.');return;}
  await postJson('/api/shotcraft/import',{id,model:M,scenes:M.shotcraftScenes||[],baseFile,replace:!!options.replace});
  M.shotcraftId=id;M.shotcraftEnabled=true;save();await flushSave();
  closeModal();let host=document.querySelector('#shotcraft-host');if(host)host.remove();
  host=document.createElement('section');host.id='shotcraft-host';host.style.cssText='position:fixed;inset:0;z-index:180;background:#101014;display:flex;flex-direction:column';
  host.innerHTML='<div style="display:flex;align-items:center;gap:12px;padding:9px 12px;background:#19212d"><b>Shotcraft · Motion Workbench</b><span style="flex:1" class="hint">Timeline lưu riêng theo dự án · giọng đọc là track âm thanh riêng</span><button id="sc-reimport">Chuyển lại timeline Studio</button><button id="sc-native">Dùng bản dựng Studio</button><button id="sc-back">← Trở về Studio</button></div><iframe title="Shotcraft Motion Workbench" style="border:0;width:100%;flex:1;min-height:0"></iframe>';
  const frame=host.querySelector('iframe');frame.src='/shotcraft/?studioProject='+enc(id);document.body.append(host);
  const leave=async(native=false)=>{
    const button=host.querySelector('#sc-back');button.disabled=true;
    let timeout;
    const saved=new Promise((resolve,reject)=>{const handler=e=>{if(e.origin===location.origin&&e.source===frame.contentWindow&&e.data?.type==='studio-shotcraft-saved'){clearTimeout(timeout);window.removeEventListener('message',handler);resolve();}};window.addEventListener('message',handler);timeout=setTimeout(()=>{window.removeEventListener('message',handler);reject(new Error('Chưa nhận được xác nhận lưu. Đợi dòng “Đã lưu trong Studio” rồi thử lại.'));},12000);});
    frame.contentWindow.postMessage({type:'studio-shotcraft-close'},location.origin);
    try{await saved;if(native){M.shotcraftEnabled=false;save();}host.remove();}catch(e){toast(e.message);}finally{button.disabled=false;}
  };
  host.querySelector('#sc-back').onclick=()=>leave();host.querySelector('#sc-native').onclick=()=>leave(true);
  host.querySelector('#sc-reimport').onclick=async()=>{if(!confirm('Chuyển lại từ timeline Studio? Bản Shotcraft hiện tại được cất thành bản sao trước khi thay.'))return;await leave();if(!host.isConnected)await openShotcraft({replace:true});};
}
