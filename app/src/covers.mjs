// Ảnh bìa có chữ đang chọn của video (dùng chung cho đăng và giao diện, tránh vòng import)
import fs from 'node:fs';
export function biaDangChon(job) {
  const ds = (job?.bia_mau || []).filter((p) => p && fs.existsSync(p));
  return job?.bia_chon === -1 ? '' : ds[job?.bia_chon || 0] || '';
}
