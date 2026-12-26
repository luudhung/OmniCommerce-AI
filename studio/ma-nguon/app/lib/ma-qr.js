/* Mã QR tự tạo ngay trong máy (không gọi dịch vụ ngoài): chế độ byte UTF-8, mức sửa lỗi M, phiên bản 1-6 (tối đa 106 byte).
   maQR(chu) -> {n, o}: o[y][x] = true là ô tối.  maQRsvg(chu, {co, le}) -> chuỗi <svg> nền trắng.
   Dùng cho mã QR Zalo trong bảng 🔑 Bản quyền. */
(function (g) {
  'use strict';
  const EC_KHOI = [0, 10, 16, 26, 18, 24, 16];   // số mã sửa lỗi mỗi khối, mức M, phiên bản 1..6
  const SO_KHOI = [0, 1, 1, 1, 2, 2, 4];
  const nhan = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
  function chiaRS(bac) {   // đa thức sinh Reed-Solomon (bỏ hệ số đầu = 1)
    const r = new Array(bac).fill(0); r[bac - 1] = 1; let goc = 1;
    for (let i = 0; i < bac; i++) {
      for (let j = 0; j < bac; j++) { r[j] = nhan(r[j], goc); if (j + 1 < bac) r[j] ^= r[j + 1]; }
      goc = nhan(goc, 2);
    }
    return r;
  }
  function duRS(dl, chia) {
    const r = chia.map(() => 0);
    for (const b of dl) { const f = b ^ r.shift(); r.push(0); chia.forEach((c, i) => { r[i] ^= nhan(c, f); }); }
    return r;
  }
  const soModuleTho = v => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const a = Math.floor(v / 7) + 2; r -= (25 * a - 10) * a - 55; } return r; };

  function maQR(chu) {
    const byte = Array.from(new TextEncoder().encode(String(chu)));
    let v = 1;
    for (; v <= 6; v++) if (byte.length * 8 + 12 <= (Math.floor(soModuleTho(v) / 8) - EC_KHOI[v] * SO_KHOI[v]) * 8) break;
    if (v > 6) throw new Error('Chuỗi quá dài cho mã QR');
    const tho = Math.floor(soModuleTho(v) / 8), soDL = tho - EC_KHOI[v] * SO_KHOI[v];
    // bit dữ liệu: 0100 (byte) + độ dài 8 bit + từng byte + kết thúc + đệm 0xEC 0x11
    const bit = [], day = (x, n) => { for (let i = n - 1; i >= 0; i--) bit.push((x >>> i) & 1); };
    day(4, 4); day(byte.length, 8); byte.forEach(b => day(b, 8));
    day(0, Math.min(4, soDL * 8 - bit.length)); while (bit.length % 8) bit.push(0);
    const dl = []; for (let i = 0; i < bit.length; i += 8) dl.push(bit.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0));
    for (let p = 0xec; dl.length < soDL; p ^= 0xec ^ 0x11) dl.push(p);
    // chia khối, thêm mã sửa lỗi, xen kẽ các khối
    const nk = SO_KHOI[v], ec = EC_KHOI[v], ngan = nk - tho % nk, dKhoi = Math.floor(tho / nk), chia = chiaRS(ec), khoi = [];
    for (let i = 0, k = 0; i < nk; i++) {
      const d = dl.slice(k, k + dKhoi - ec + (i < ngan ? 0 : 1)); k += d.length;
      const e = duRS(d, chia); if (i < ngan) d.push(0); khoi.push(d.concat(e));
    }
    const tu = [];
    for (let i = 0; i < khoi[0].length; i++) khoi.forEach((b, j) => { if (i !== dKhoi - ec || j >= ngan) tu.push(b[i]); });

    // ma trận: o = tối / sáng, cn = ô chức năng (không đặt dữ liệu, không phủ mặt nạ)
    const n = 17 + 4 * v, o = [], cn = [];
    for (let y = 0; y < n; y++) { o.push(new Array(n).fill(false)); cn.push(new Array(n).fill(false)); }
    const dat = (x, y, t) => { o[y][x] = t; cn[y][x] = true; };
    for (let i = 0; i < n; i++) { dat(6, i, i % 2 === 0); dat(i, 6, i % 2 === 0); }
    const dinhVi = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < n && y >= 0 && y < n) dat(x, y, d !== 2 && d !== 4);
      }
    };
    dinhVi(3, 3); dinhVi(n - 4, 3); dinhVi(3, n - 4);
    if (v >= 2) { const p = n - 7; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) dat(p + dx, p + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }
    const dinhDang = m => {   // 15 bit định dạng: mức M (00) + mặt nạ, BCH, XOR 0x5412, đặt 2 bản
      let r = m; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const b = ((m << 10) | r) ^ 0x5412, bt = i => ((b >>> i) & 1) === 1;
      for (let i = 0; i <= 5; i++) dat(8, i, bt(i));
      dat(8, 7, bt(6)); dat(8, 8, bt(7)); dat(7, 8, bt(8));
      for (let i = 9; i < 15; i++) dat(14 - i, 8, bt(i));
      for (let i = 0; i < 8; i++) dat(n - 1 - i, 8, bt(i));
      for (let i = 8; i < 15; i++) dat(8, n - 15 + i, bt(i));
      dat(8, n - 8, true);
    };
    dinhDang(0);   // giữ chỗ trước khi đặt dữ liệu
    // đặt dữ liệu theo đường zic-zắc từng cặp cột, bắt đầu từ góc dưới phải
    let i = 0;
    for (let phai = n - 1; phai >= 1; phai -= 2) {
      if (phai === 6) phai = 5;
      for (let d = 0; d < n; d++) for (let j = 0; j < 2; j++) {
        const x = phai - j, len = ((phai + 1) & 2) === 0, y = len ? n - 1 - d : d;
        if (!cn[y][x] && i < tu.length * 8) { o[y][x] = ((tu[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; }
      }
    }
    // chọn mặt nạ ít điểm phạt nhất
    const MN = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
      (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
    const phu = m => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!cn[y][x] && MN[m](x, y)) o[y][x] = !o[y][x]; };
    const phat = () => {
      let p = 0, toi = 0;
      const quet = lay => {   // lay(a, k): ô thứ k của hàng / cột a
        for (let a = 0; a < n; a++) {
          for (let k = 1, chay = 1; k <= n; k++) {
            if (k < n && lay(a, k) === lay(a, k - 1)) chay++;
            else { if (chay >= 5) p += chay - 2; chay = 1; }
          }
          for (let k = 0; k + 11 <= n; k++) {   // mẫu giống ô định vị (1:1:3:1:1 + 4 ô sáng)
            let s = ''; for (let t = 0; t < 11; t++) s += lay(a, k + t) ? '1' : '0';
            if (s === '10111010000' || s === '00001011101') p += 40;
          }
        }
      };
      quet((a, k) => o[a][k]); quet((a, k) => o[k][a]);
      for (let y = 0; y + 1 < n; y++) for (let x = 0; x + 1 < n; x++) { const c = o[y][x]; if (c === o[y][x + 1] && c === o[y + 1][x] && c === o[y + 1][x + 1]) p += 3; }
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (o[y][x]) toi++;
      return p + Math.floor(Math.abs(toi * 100 / (n * n) - 50) / 5) * 10;
    };
    let tot = 0, it = Infinity;
    for (let m = 0; m < 8; m++) { phu(m); dinhDang(m); const p = phat(); if (p < it) { it = p; tot = m; } phu(m); }
    phu(tot); dinhDang(tot);
    return { n, o };
  }

  function maQRsvg(chu, tuy) {
    tuy = tuy || {};
    const q = maQR(chu), le = tuy.le == null ? 4 : tuy.le, co = tuy.co || 160, N = q.n + le * 2;
    let d = '';
    for (let y = 0; y < q.n; y++) for (let x = 0; x < q.n; x++) if (q.o[y][x]) d += 'M' + (x + le) + ' ' + (y + le) + 'h1v1h-1z';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + N + ' ' + N + '" width="' + co + '" height="' + co + '" shape-rendering="crispEdges">' +
      '<rect width="' + N + '" height="' + N + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  }

  g.maQR = maQR; g.maQRsvg = maQRsvg;
  if (typeof module !== 'undefined' && module.exports) module.exports = { maQR, maQRsvg };
})(typeof window !== 'undefined' ? window : globalThis);
