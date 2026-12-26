import fs from 'fs';
import path from 'path';
import {spawnSync} from 'child_process';
import {WB,status} from './shotcraft.mjs';
export function setup() {
  const run=(args)=>{const r=spawnSync(process.execPath,args,{cwd:WB,stdio:'inherit',windowsHide:true});if(r.status!==0)throw new Error('Chưa cài xong Shotcraft. Kiểm tra kết nối mạng rồi thử lại.');};
  if(!fs.existsSync(path.join(WB,'package-lock.json')))throw new Error('Bản cài thiếu mã nguồn Shotcraft. Cập nhật bộ phần mềm trước.');
  console.log('@@TIEN_DO '+JSON.stringify({pct:5,buoc:'Cài bộ dựng Shotcraft / Remotion'}));
  const candidates=[path.join(path.dirname(process.execPath),'node_modules','npm','bin','npm-cli.js'),path.join(process.env.ProgramFiles||'C:\\Program Files','nodejs','node_modules','npm','bin','npm-cli.js')];
  if(!status().installed){const npm=candidates.find(f=>fs.existsSync(f));if(!npm)throw new Error('Máy chưa có npm để cài Shotcraft');run([npm,'ci','--ignore-scripts','--no-audit','--no-fund']);}
  run(['scripts/gen-index.mjs']);
  console.log('@@TIEN_DO '+JSON.stringify({pct:60,buoc:'Chuẩn bị Motion Workbench'}));
  run(['node_modules/vite/bin/vite.js','build','--config','vite.studio.config.ts']);
  console.log('@@TIEN_DO '+JSON.stringify({pct:80,buoc:'Chuẩn bị trình kết xuất video'}));
  run(['node_modules/@remotion/cli/remotion-cli.js','browser','ensure']);
  console.log('@@TIEN_DO '+JSON.stringify({pct:100,buoc:'Shotcraft đã sẵn sàng'}));return status();
}
