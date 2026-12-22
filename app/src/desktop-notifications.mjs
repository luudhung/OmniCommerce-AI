// Thông báo góc màn hình Windows (không cần cài gì): biểu tượng khay hiện bong bóng rồi tự tắt
import { spawn } from 'node:child_process';

export function thongBaoMay(tieuDe, chu) {
  if (process.platform !== 'win32') return;
  const s = (x) =>
    String(x || '')
      .replace(/'/g, "''")
      .slice(0, 240);
  const ps = `Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$n = New-Object System.Windows.Forms.NotifyIcon
$n.Icon = [System.Drawing.SystemIcons]::Information
$n.Visible = $true
$n.BalloonTipTitle = '${s(tieuDe)}'
$n.BalloonTipText = '${s(chu)}'
$n.ShowBalloonTip(8000)
Start-Sleep -Seconds 9
$n.Dispose()`;
  try {
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-Command', ps], {
      stdio: 'ignore',
      windowsHide: true,
    });
    p.on('error', () => {});
    p.unref();
  } catch {
    /* bỏ qua */
  }
}
