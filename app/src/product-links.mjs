// Tách mã sản phẩm từ link dán vào ô "Ghim từ link".
// Nhận: link đầy đủ, link rút gọn (vt.tiktok.com, vm.tiktok.com, shp.ee, s.shopee.vn, shope.ee...),
// link affiliate / có tham số theo dõi, hoặc cả đoạn chữ "chia sẻ" có kèm link.
// Link rút gọn: tự mở theo chuyển hướng tới link cuối rồi mới tách mã. Không tách được thì báo rõ lý do.

// Trình duyệt máy tính: s.shopee.vn trả 301 thẳng tới link cuối (trình duyệt điện thoại thì ra trang trung gian)
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const RUT_GON =
  /^https?:\/\/(?:[a-z0-9-]+\.)*(?:vt\.tiktok\.com|vm\.tiktok\.com|tiktok\.com\/t\/|shp\.ee|s\.shopee\.[a-z.]+|shope\.ee|shopee\.page\.link|bit\.ly|tinyurl\.com)/i;

// Lọc link ra khỏi đoạn chữ chia sẻ ("Xem sản phẩm ... tại https://... 🔥")
export function locLink(chu) {
  const s = String(chu || '').trim();
  const ds = s.match(/https?:\/\/[^\s<>"'`，。！？、]+/gi) || [];
  let ra = ds.map((u) => u.replace(/[)\].,;!?…»”’]+$/u, ''));
  if (!ra.length) {
    // Dán thiếu https:// (vd "vt.tiktok.com/ZSabc/")
    const m = s.match(/(?:^|\s)((?:[a-z0-9-]+\.)+(?:com|vn|ee|link|ly)\/[^\s<>"']+)/i);
    if (m) ra = ['https://' + m[1].replace(/[)\].,;!?…]+$/u, '')];
  }
  return ra;
}

// Tách mã từ 1 link đầy đủ. Trả { nt, id, shop } hoặc null
export function maTuUrl(u) {
  let x;
  try {
    x = new URL(u);
  } catch {
    return null;
  }
  const host = x.hostname.toLowerCase();
  const duong = decodeURIComponent(x.pathname);
  const q = x.searchParams;
  let m;
  if (/shopee\./.test(host) || /shp\.ee$/.test(host)) {
    if ((m = duong.match(/-i\.(\d+)\.(\d+)/))) return { nt: 'shopee', shop: m[1], id: m[2] };
    if ((m = duong.match(/\/product\/(\d+)\/(\d+)/))) return { nt: 'shopee', shop: m[1], id: m[2] };
    if ((m = duong.match(/\/(?:universal-link\/)?(?:product|item)[/-](\d+)[/.](\d+)/)))
      return { nt: 'shopee', shop: m[1], id: m[2] };
    // Link affiliate mới: shopee.vn/opaanlp/<shop>/<item>?... (và các dạng /<chữ>/<shop>/<item>)
    if ((m = duong.match(/\/(\d{4,12})\/(\d{6,14})\/?$/)))
      return { nt: 'shopee', shop: m[1], id: m[2] };
    const it = q.get('itemid') || q.get('itemId') || q.get('item_id');
    if (it && /^\d+$/.test(it))
      return {
        nt: 'shopee',
        shop: q.get('shopid') || q.get('shopId') || q.get('shop_id') || '',
        id: it,
      };
    // Link app Shopee lồng link thật trong tham số (redir, deep_and_web, af_dp...)
    for (const [, v] of q) {
      if (/^https?%3A|^https?:/i.test(v)) {
        const con = maTuUrl(decodeURIComponent(v));
        if (con) return con;
      }
    }
    return null;
  }
  if (/tiktok\.com$|tiktokglobalshop|tiktokshop/.test(host)) {
    const pid = q.get('product_id') || q.get('productId') || q.get('item_id');
    if (pid && /^\d{8,}$/.test(pid)) return { nt: 'tiktok', id: pid };
    if ((m = duong.match(/\/(?:view\/)?product\/(?:[^/]*?-)?(\d{8,})/)))
      return { nt: 'tiktok', id: m[1] };
    if ((m = duong.match(/\/pdp\/(?:[^/]*\/)?(\d{8,})/))) return { nt: 'tiktok', id: m[1] };
    for (const [, v] of q) {
      if (/^https?%3A|^https?:/i.test(v)) {
        const con = maTuUrl(decodeURIComponent(v));
        if (con) return con;
      }
    }
    return null;
  }
  return null;
}

// Link gọn, bỏ affiliate / theo dõi: chỉ giữ mã sản phẩm
export function linkSach(r) {
  if (!r) return '';
  if (r.nt === 'shopee') return r.shop ? `https://shopee.vn/product/${r.shop}/${r.id}` : '';
  if (r.nt === 'tiktok') return `https://shop.tiktok.com/view/product/${r.id}`;
  return '';
}

// Mở link rút gọn theo chuyển hướng (tối đa 8 bước), đọc cả trang trung gian (meta refresh, location.href, canonical, og:url)
async function moChuyenHuong(u) {
  const da = [u];
  let hienTai = u;
  for (let i = 0; i < 8; i++) {
    if (maTuUrl(hienTai)?.nt) return { cuoi: hienTai, da };
    let r;
    try {
      r = await fetch(hienTai, {
        redirect: 'manual',
        headers: {
          'User-Agent': UA,
          'Accept-Language': 'vi-VN,vi;q=0.9',
          Accept: 'text/html,*/*',
        },
        signal: AbortSignal.timeout(10000),
      });
    } catch (e) {
      return {
        cuoi: hienTai,
        da,
        loi: 'Không mở được link (' + (e.cause?.code || e.name || 'mạng') + ')',
      };
    }
    const toi = r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && toi) {
      hienTai = new URL(toi, hienTai).href;
      da.push(hienTai);
      continue;
    }
    // Trang trung gian: tìm link thật trong HTML
    let html = '';
    try {
      html = (await r.text()).slice(0, 400000);
    } catch {
      /* bỏ */
    }
    const ung = [];
    const them = (v) => {
      if (v)
        ung.push(
          v
            .replace(/\\u002F/gi, '/')
            .replace(/\\\//g, '/')
            .replace(/&amp;/g, '&'),
        );
    };
    let m;
    if ((m = html.match(/http-equiv=["']?refresh["']?[^>]*content=["'][^"']*url=([^"'>\s]+)/i)))
      them(m[1]);
    for (const re of [
      /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)/i,
      /property=["']og:url["'][^>]+content=["']([^"']+)/i,
      /(?:location\.(?:href|replace)\s*[=(]\s*)["']([^"']+)/i,
    ]) {
      if ((m = html.match(re))) them(m[1]);
    }
    for (const mm of html.matchAll(
      /https?:(?:\/|\\\/|\\u002F){2}(?:[a-z0-9-]+\.)*(?:shopee\.vn|tiktok\.com)(?:\/|\\\/|\\u002F)[^"'<>\s\\]*/gi,
    ))
      them(mm[0]);
    const tot = ung
      .map((v) => {
        try {
          return new URL(v, hienTai).href;
        } catch {
          return '';
        }
      })
      .find((v) => v && maTuUrl(v)?.nt);
    if (tot) {
      da.push(tot);
      return { cuoi: tot, da };
    }
    return { cuoi: hienTai, da, trang: r.status };
  }
  return { cuoi: hienTai, da };
}

// Đầu vào: chữ khách dán. Trả { ok, nt, id, shop, link, link_goc, buoc } hoặc { ok:false, loi }
export async function tachLink(chu, ntMuon = '') {
  const s = String(chu || '')
    .trim()
    .slice(0, 4000);
  if (!s) return { ok: false, loi: 'Dán link sản phẩm vào ô' };
  if (/^\d{6,30}$/.test(s)) return { ok: true, nt: ntMuon, id: s, link: '', buoc: [] };
  const ds = locLink(s);
  if (!ds.length)
    return {
      ok: false,
      loi: 'Không thấy link nào trong đoạn chữ vừa dán. Dán lại link sản phẩm (bắt đầu bằng https://).',
    };
  let loiCuoi = '';
  for (const u of ds.slice(0, 5)) {
    let r = maTuUrl(u);
    let buoc = [u];
    if (!r) {
      const ch = await moChuyenHuong(u);
      buoc = ch.da;
      r = maTuUrl(ch.cuoi);
      if (!r) {
        let host = '';
        let dg = '';
        try {
          const x = new URL(ch.cuoi);
          host = x.hostname;
          dg = x.pathname;
        } catch {
          /* bỏ */
        }
        loiCuoi = ch.loi
          ? ch.loi + '. Kiểm tra mạng rồi thử lại.'
          : /tiktok\.com$/.test(host) && (dg === '/' || dg === '')
            ? 'Link TikTok này đã hết hạn hoặc sản phẩm bị ẩn (mở ra trang chủ TikTok). Vào lại sản phẩm trên điện thoại, bấm Chia sẻ › Sao chép liên kết rồi dán link mới.'
            : /shopee\./.test(host) && /^\/m\//.test(dg)
              ? 'Đây là link trang khuyến mãi / mã giảm giá Shopee, không phải link 1 sản phẩm.'
              : /tiktok\.com$/.test(host) && /\/video\//.test(dg)
                ? 'Đây là link video TikTok, không phải link sản phẩm. Mở giỏ hàng trong video, vào sản phẩm rồi bấm Chia sẻ › Sao chép liên kết.'
                : RUT_GON.test(u)
                  ? `Đã mở link rút gọn nhưng trang cuối (${host || 'không rõ'}) không có mã sản phẩm. Có thể link hết hạn hoặc là link shop / video, không phải link 1 sản phẩm.`
                  : `Link (${host || u.slice(0, 60)}) không phải link 1 sản phẩm TikTok Shop / Shopee.`;
        continue;
      }
    }
    if (ntMuon && r.nt && r.nt !== ntMuon) {
      loiCuoi = `Đây là link sản phẩm ${r.nt === 'shopee' ? 'Shopee' : 'TikTok Shop'}, nhưng kênh đang ghim là ${ntMuon === 'shopee' ? 'Shopee' : 'TikTok'}.`;
      continue;
    }
    return {
      ok: true,
      nt: r.nt,
      id: r.id,
      shop: r.shop || '',
      link: linkSach(r),
      link_goc: u,
      buoc: buoc.map((b) => b.split('?')[0].slice(0, 200)),
    };
  }
  return {
    ok: false,
    loi: loiCuoi || 'Không tách được mã sản phẩm từ link này.',
  };
}
