// Quản trị xem chung ở trang quản trị LDH. Mất mạng thì để hàng chờ, có mạng gửi tiếp.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DU_LIEU, banCfg, docJson, ghiJson } from './config.mjs';

const MAY_CHU = () => process.env.LDH_FEEDBACK_URL || banCfg().feedback_url || '';
const HANG = path.join(DU_LIEU, 'gop-y-cho.json');
const ANH_TOI_DA = 2_000_000;
const LOAI = ['loi', 'y_tuong', 'khen', 'khac'];

async function guiMot(item, cho = 15000) {
  if (!MAY_CHU()) return { ok: true, local: true };
  const r = await fetch(MAY_CHU(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(item),
    signal: AbortSignal.timeout(cho),
  });
  const j = await r.json().catch(() => null);
  if (!j) throw new Error('mang');
  return j;
}

export async function gopY({ loai, noi_dung: nd, lien_he: lh, anh, kem = '' }) {
  nd = String(nd || '').trim();
  if (nd.length < 3) throw new Error('Viết vài chữ mô tả giúp LDH nhé');
  anh = typeof anh === 'string' ? anh.trim() : '';
  if (
    anh &&
    (anh.length > ANH_TOI_DA || !/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(anh))
  )
    throw new Error('Ảnh quá nặng hoặc không đúng dạng (chỉ JPG / PNG)');
  const dau = `[LUU DINH HUNG] ${os.hostname()} · Windows ${os.release()}`;
  const item = {
    action: 'gop_y',
    loai: LOAI.includes(loai) ? loai : 'khac',
    noi_dung: (dau + '\n\n' + nd + (kem ? '\n\n--- Tự đính kèm ---\n' + kem : '')).slice(0, 4000),
    lien_he: String(lh || '').slice(0, 120),
  };
  if (anh) item.anh = anh;
  try {
    const j = await guiMot(item, anh ? 60000 : 15000);
    if (j.local) {
      const ds = docJson(HANG, []);
      ds.push(item);
      ghiJson(HANG, ds.slice(-100));
      return { ok: true, local: true };
    }
    if (!j.ok)
      throw Object.assign(
        new Error(
          j.ly_do === 'GUI_NHIEU'
            ? 'Gửi nhiều quá, thử lại sau 1 giờ'
            : 'Máy chủ LDH từ chối (' + j.ly_do + ')',
        ),
        { tuChoi: true },
      );
    guiHangCho().catch(() => {});
    return { ok: true };
  } catch (e) {
    if (e.tuChoi) throw e;
    const ds = docJson(HANG, []);
    ds.push(item);
    while (ds.length > 30) ds.shift();
    let n = 0;
    for (let i = ds.length - 1; i >= 0; i--) if (ds[i].anh && ++n > 5) delete ds[i].anh;
    ghiJson(HANG, ds);
    return { ok: true, cho: true };
  }
}

export async function guiHangCho() {
  if (!MAY_CHU()) return;
  const ds = docJson(HANG, []);
  if (!ds.length) return;
  const con = [];
  for (const it of ds) {
    try {
      await guiMot(it, it.anh ? 60000 : 15000);
    } catch {
      con.push(it);
    }
  }
  ghiJson(HANG, con);
}
setInterval(() => guiHangCho().catch(() => {}), 30 * 60e3).unref();
if (fs.existsSync(HANG)) setTimeout(() => guiHangCho().catch(() => {}), 60e3).unref();
