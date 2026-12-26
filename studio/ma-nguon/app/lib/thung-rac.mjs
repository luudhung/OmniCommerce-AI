/* 🗑 Đưa file vào Thùng rác của máy thay vì xoá hẳn: khách lấy lại được; dọn Thùng rác thì máy mới nhả dung lượng (chủ shop 17/11).
   Windows: SHFileOperation (FOF_ALLOWUNDO, không hỏi, không bật bảng lỗi) qua app\bin\LDH-he-thong.exe (C#; trước 24/11/2026 là PowerShell,
   phần mềm diệt virus hay chặn), không cần quyền admin; file đang bị chương trình khác mở thì báo không xoá được.
   Mac / máy khác: chuyển vào ~/.Trash; không được thì vào thư mục dự phòng (duPhong) nếu có.
   veThungRac(files, duPhong) → Promise<boolean[]> đúng thứ tự files (true = đã vào thùng rác). */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const HE_THONG = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'LDH-he-thong.exe');

export function veThungRac(files, duPhong) {
  if (!files.length) return Promise.resolve([]);
  if (process.platform === 'win32') return thungRacWin(files);
  return Promise.resolve(files.map(f => vaoThuMuc(f, path.join(os.homedir(), '.Trash')) || (!!duPhong && vaoThuMuc(f, duPhong))));
}

function vaoThuMuc(f, dir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const ext = path.extname(f), goc = path.basename(f, ext);
    let dich = path.join(dir, goc + ext);
    for (let k = 2; fs.existsSync(dich); k++) dich = path.join(dir, `${goc} ${k}${ext}`);
    fs.renameSync(f, dich); return true;
  } catch { return false; }
}

// danh sách file đi qua biến môi trường (JSON, giữ đúng chữ Việt); kết quả in số thứ tự thay cho tên file (khỏi lỗi mã hoá của cửa sổ lệnh).
// Không có LDH-he-thong.exe / bị chặn: báo không xoá được file nào (nơi gọi tự giữ file lại)
function thungRacWin(files) {
  return new Promise(ok => {
    let out = '';
    const p = spawn(HE_THONG, ['thung-rac'], { env: { ...process.env, ATD_THUNG_RAC: JSON.stringify(files) }, windowsHide: true });
    p.stdout.on('data', d => { out += d; });
    p.on('error', () => ok(files.map(() => false)));
    p.on('close', () => {
      const xong = new Set(out.split(/\r?\n/).filter(l => l.startsWith('OK ')).map(l => +l.slice(3)));
      ok(files.map((f, i) => xong.has(i) && !fs.existsSync(f)));
    });
  });
}
