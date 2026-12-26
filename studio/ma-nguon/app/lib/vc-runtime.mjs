/* Bộ thư viện Visual C++ của Microsoft cho các công cụ đi kèm (chỉ Windows).
   whisper-cli.exe (nghe giọng nói), piper.exe (giọng đọc nhẹ) và vài gói Python (onnxruntime của giọng đọc hay) cần msvcp140.dll,
   vcruntime140.dll, vcruntime140_1.dll, vcomp140.dll... Windows không có sẵn các file này: máy chưa từng cài phần mềm nào mang theo bộ
   "Visual C++ Redistributable" thì công cụ không khởi động được, mã thoát 3221225781 (0xC0000135 = thiếu DLL), không in ra dòng lỗi nào.
   Khách báo 17/11/2026: "AI edit lỗi: whisper-cli lỗi (3221225781)".
   Bộ cài ATD chạy không cần quyền admin nên không cài được bộ của Microsoft; app mang sẵn các file gốc (app/vc-runtime, còn nguyên
   chữ ký Microsoft) và chép vào cạnh từng công cụ khi máy thiếu. Máy đã có đủ bộ trong System32 thì không chép gì. */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOOLS = path.resolve(APP, '..', 'tools');
const NGUON = path.join(APP, 'vc-runtime');
const HE_THONG = path.join(process.env.SystemRoot || process.env.windir || 'C:\\Windows', 'System32');
// 0xC0000135 = thiếu DLL; 0xC0000139 = có DLL nhưng bản quá cũ, thiếu hàm (máy chỉ có bộ Visual C++ đời 2015-2017)
const MA_THIEU_DLL = [0xC0000135, 0xC0000139];
export const laLoiThieuDll = ma => MA_THIEU_DLL.includes(ma >>> 0);

// thư mục chứa file .exe của từng công cụ: Windows tìm DLL cạnh file .exe trước, rồi mới tới System32
function thuMucCongCu() {
  const w = path.join(TOOLS, 'whisper', 'whisper.cpp');
  return [w, path.join(w, 'Release'), path.join(TOOLS, 'piper', 'piper'), path.join(TOOLS, 'python')]
    .filter(d => ['whisper-cli.exe', 'piper.exe', 'python.exe'].some(f => fs.existsSync(path.join(d, f))));
}

/* Chép các file còn thiếu vào cạnh công cụ. Trả danh sách file vừa chép (rỗng = không cần / không chép được). Không ném lỗi.
   epBuoc: chép cả khi System32 đã có file cùng tên (dùng ngay sau khi công cụ báo thiếu DLL / DLL quá cũ).
   File đã nằm cạnh công cụ thì giữ nguyên (Python mang sẵn vcruntime140.dll của nó). */
export function damBaoVC({ epBuoc = false, thuMuc = thuMucCongCu(), nguon = NGUON, heThong = HE_THONG } = {}) {
  const ra = [];
  if (process.platform !== 'win32') return ra;
  let ds = [];
  try { ds = fs.readdirSync(nguon).filter(f => /\.dll$/i.test(f)); } catch { return ra; }
  const co = (d, f) => fs.existsSync(path.join(d, f));
  // System32 thiếu 1 trong 3 file chính = máy chưa có bộ Visual C++ 2019 trở lên: chép đủ bộ để các file cùng 1 đời với nhau
  const chepDu = epBuoc || !['msvcp140.dll', 'vcruntime140.dll', 'vcruntime140_1.dll'].every(f => co(heThong, f));
  for (const d of thuMuc) for (const f of ds) {
    if (co(d, f) || !(chepDu || !co(heThong, f))) continue;
    try { fs.copyFileSync(path.join(nguon, f), path.join(d, f)); ra.push(path.join(d, f)); } catch {}
  }
  return ra;
}

/* Lời báo khi công cụ vẫn không khởi động được vì thiếu DLL. ten: tên dễ hiểu của công cụ; tep: đường dẫn file .exe;
   can: các DLL của chính công cụ phải nằm cạnh nó (thiếu = bộ cài chép chưa trọn / phần mềm diệt virus giữ lại). */
export function loiThieuDll(ten, tep, can = []) {
  const thieu = can.filter(f => !fs.existsSync(path.join(path.dirname(tep), f)));
  const e = new Error(thieu.length
    ? `${ten} cài chưa trọn vẹn (thiếu ${thieu.join(', ')}). Nhắn ATD để được hỗ trợ cài lại`
    : `${ten} chưa chạy được vì máy thiếu bộ thư viện Visual C++ của Microsoft. Tải và cài bộ này (miễn phí) tại https://aka.ms/vs/17/release/vc_redist.x64.exe rồi mở lại Dinh Hung Luu`);
  e.loai = 'thieu-dll';
  return e;
}
