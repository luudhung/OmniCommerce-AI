# Che thông tin riêng tư trong clip theo yêu cầu khách: biển số xe, căn cước, mã QR, số điện thoại, mặt người...
#   python che.py to <ffmpeg> <file> <a> <b> <buoc> <thu_muc_ra>
#       Lấy khung hình mỗi <buoc> giây trong [a, b], ghép thành tờ 8 ô có nhãn "#số  giây" để Claude khoanh vùng.
#       In JSON {w, h, anh, to:[{file, w, h, o:[{o, t, x, y, w, h}]}]}  (x,y,w,h = chỗ ô ảnh nằm trên tờ)
#   python che.py theo <ffmpeg> <vao.json> <ra.json>
#       Bám theo từng vật giữa các khung Claude đã khoanh (dòng quang học), dò thêm mã QR bằng OpenCV.
#       vào: {file, a, b, buoc, fps, qr, qr_kieu, keys:[{t, id, muc, kieu, box:[x1,y1,x2,y2] 0..1}]}
#       ra:  {w, h, tracks:[{id, muc, kieu, nguon, s:[[t, x1, y1, x2, y2] 0..1, ...]}]}
#   python che.py anh <vao> <ra> <vung.json>
#       Ảnh: che các vùng [{box:[0..1], kieu}] (+ tự dò mã QR khi {qr:true}), ghi ra ảnh mới.
# Khung hình đọc bằng ffmpeg (đã xoay đúng chiều như khi xuất video).
import sys, os, json, math, bisect, subprocess, collections
import numpy as np
import cv2

NO_WIN = 0x08000000 if os.name == 'nt' else 0
ANH = ('.jpg', '.jpeg', '.png', '.webp', '.bmp')


def ffprobe_cua(ffmpeg):
    d, f = os.path.split(ffmpeg)
    return os.path.join(d, f.replace('ffmpeg', 'ffprobe'))


def kich_thuoc(ffmpeg, src):
    """Kích thước khung hình khi hiển thị (đã tính xoay)."""
    r = subprocess.run([ffprobe_cua(ffmpeg), '-v', 'error', '-select_streams', 'v:0', '-show_entries',
                        'stream=width,height:stream_side_data=rotation', '-of', 'json', src],
                       capture_output=True, text=True, creationflags=NO_WIN)
    s = (json.loads(r.stdout or '{}').get('streams') or [{}])[0]
    w, h = int(s.get('width') or 0), int(s.get('height') or 0)
    rot = 0
    for sd in s.get('side_data_list') or []:
        if 'rotation' in sd:
            rot = int(float(sd['rotation']))
    if abs(rot) % 180 == 90:
        w, h = h, w
    return w, h


def vua(w, h, dai):
    """Thu nhỏ để cạnh dài = dai (số chẵn), giữ tỉ lệ."""
    k = min(1.0, dai / max(w, h))
    return max(2, int(round(w * k / 2)) * 2), max(2, int(round(h * k / 2)) * 2)


def doc_khung(ffmpeg, src, a, b, fps, w, h, gray=False):
    """Khung hình tại a + i/fps (i = 0, 1, ...) cho tới b."""
    args = [ffmpeg, '-v', 'error', '-ss', '%.3f' % a, '-i', src, '-t', '%.3f' % max(0.05, b - a),
            '-vf', 'fps=%.6f,scale=%d:%d' % (fps, w, h), '-f', 'rawvideo', '-pix_fmt', 'gray' if gray else 'bgr24', '-']
    p = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, creationflags=NO_WIN)
    n = w * h * (1 if gray else 3)
    i = 0
    try:
        while True:
            buf = p.stdout.read(n)
            if len(buf) < n:
                break
            yield a + i / fps, np.frombuffer(buf, np.uint8).reshape((h, w) if gray else (h, w, 3))
            i += 1
    finally:
        p.stdout.close()
        p.wait()


# ---------- tờ khung hình cho Claude ----------
def lenh_to(ffmpeg, src, a, b, buoc, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    anh = src.lower().endswith(ANH)
    if anh:
        img = cv2.imread(src, cv2.IMREAD_COLOR)   # đã xoay theo EXIF như trình duyệt
        if img is None:
            raise SystemExit('Không đọc được ảnh')
        h, w = img.shape[:2]
        tw, th = vua(w, h, 1024)
        frames, cols, rows = [(0.0, img)], 1, 1
    else:
        w, h = kich_thuoc(ffmpeg, src)
        if not w or not h:
            raise SystemExit('Không đọc được video')
        doc, ngang = h > w * 1.2, w > h * 1.2
        cols, rows = (4, 2) if doc else ((2, 4) if ngang else (3, 3))
        tw, th = vua(w, h, 512 if (doc or ngang) else 448)
        frames = list(doc_khung(ffmpeg, src, a, b, 1.0 / buoc, tw, th))
    LAB, GAP, per = 24, 6, cols * rows
    sheets = []
    for si in range(0, len(frames), per):
        chunk = frames[si:si + per]
        c = min(cols, len(chunk))
        r = math.ceil(len(chunk) / c)
        SW, SH = c * tw + (c + 1) * GAP, r * (th + LAB) + (r + 1) * GAP
        sheet = np.full((SH, SW, 3), 48, np.uint8)
        tiles = []
        for k, (t, fr) in enumerate(chunk):
            o = si + k + 1
            x, y = GAP + (k % c) * (tw + GAP), GAP + (k // c) * (th + LAB + GAP)
            cv2.rectangle(sheet, (x, y), (x + tw - 1, y + LAB - 1), (16, 16, 16), -1)
            cv2.putText(sheet, '#%d  %.1fs' % (o, t), (x + 6, y + 17), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 1, cv2.LINE_AA)
            if fr.shape[1] != tw or fr.shape[0] != th:
                fr = cv2.resize(fr, (tw, th), interpolation=cv2.INTER_AREA)
            sheet[y + LAB:y + LAB + th, x:x + tw] = fr
            tiles.append({'o': o, 't': round(t, 3), 'x': x, 'y': y + LAB, 'w': tw, 'h': th})
        f = os.path.join(out_dir, 'to-%02d.jpg' % (len(sheets) + 1))
        cv2.imwrite(f, sheet, [cv2.IMWRITE_JPEG_QUALITY, 90])
        sheets.append({'file': f, 'w': SW, 'h': SH, 'o': tiles})
    print(json.dumps({'w': w, 'h': h, 'anh': anh, 'to': sheets}))


# ---------- bám theo vật ----------
def klt(g0, g1, box, W, H):
    """Dời khung box từ ảnh xám g0 sang g1 theo các điểm góc trên vật (Lucas-Kanade + kiểm tra 2 chiều)."""
    x1, y1, x2, y2 = box
    bw, bh = x2 - x1, y2 - y1
    if bw < 2 or bh < 2:
        return None
    ex, ey = bw * 0.3 + 4, bh * 0.3 + 4
    rx1, ry1, rx2, ry2 = int(max(0, x1 - ex)), int(max(0, y1 - ey)), int(min(W, x2 + ex)), int(min(H, y2 + ey))
    if rx2 - rx1 < 6 or ry2 - ry1 < 6:
        return None
    mask = np.zeros_like(g0)
    mask[ry1:ry2, rx1:rx2] = 255
    p0 = cv2.goodFeaturesToTrack(g0, maxCorners=80, qualityLevel=0.01, minDistance=3, mask=mask, blockSize=5)
    if p0 is None or len(p0) < 5:
        return None
    lk = dict(winSize=(21, 21), maxLevel=3, criteria=(cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 20, 0.03))
    p1, st, _ = cv2.calcOpticalFlowPyrLK(g0, g1, p0, None, **lk)
    if p1 is None:
        return None
    st = st.reshape(-1).astype(bool)
    if st.sum() < 5:
        return None
    p0g, p1g = p0[st], p1[st]
    pb, st2, _ = cv2.calcOpticalFlowPyrLK(g1, g0, p1g, None, **lk)
    if pb is None:
        return None
    fb = np.linalg.norm((p0g - pb).reshape(-1, 2), axis=1)
    ok = (st2.reshape(-1) == 1) & (fb < 1.0)
    if ok.sum() < 5:
        return None
    M, _ = cv2.estimateAffinePartial2D(p0g[ok], p1g[ok], method=cv2.RANSAC, ransacReprojThreshold=2.0)
    if M is None:
        return None
    s = math.hypot(M[0, 0], M[1, 0])
    if not 0.8 < s < 1.25:
        return None
    cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
    nx, ny = M[0, 0] * cx + M[0, 1] * cy + M[0, 2], M[1, 0] * cx + M[1, 1] * cy + M[1, 2]
    nb = [nx - bw * s / 2, ny - bh * s / 2, nx + bw * s / 2, ny + bh * s / 2]
    if nb[2] < 0 or nb[0] > W or nb[3] < 0 or nb[1] > H:
        return None
    return nb


def lerp(b0, b1, al):
    return [b0[i] + (b1[i] - b0[i]) * al for i in range(4)]


def mau(g, box, size=None):
    """Mảnh ảnh xám trong khung box (cạnh dài 48 px, hoặc đúng size)."""
    H, W = g.shape
    x1, y1, x2, y2 = int(round(box[0])), int(round(box[1])), int(round(box[2])), int(round(box[3]))
    if x1 < 0 or y1 < 0 or x2 > W or y2 > H or x2 - x1 < 4 or y2 - y1 < 4:
        return None
    if size is None:
        k = 48 / max(x2 - x1, y2 - y1)
        size = (max(8, int(round((x2 - x1) * k))), max(8, int(round((y2 - y1) * k))))
    return cv2.resize(g[y1:y2, x1:x2], size, interpolation=cv2.INTER_AREA)


def con_vat(tpl, g, box):
    """Vật còn nằm trong khung không: so mảnh ảnh với mảnh ở khung Claude đã khoanh (tương quan chuẩn hóa).
    Vật ra mép khung / vật trơn không có nét thì coi như còn (thà che dư)."""
    if tpl is None:
        return True
    p = mau(g, box, (tpl.shape[1], tpl.shape[0]))
    if p is None:
        return True
    a = tpl.astype(np.float32) - tpl.mean()
    b = p.astype(np.float32) - p.mean()
    d = math.sqrt(float((a * a).sum()) * float((b * b).sum()))
    return d < 1e-3 or float((a * b).sum()) / d > 0.4


def xa_pend(tr, ext):
    """Đoạn kết thúc: giữ phần bám tiếp sau khung khoanh cuối (tối đa ext khung)."""
    if tr['from'] is not None:
        for fj, bj in tr['pend']:
            if fj - tr['from'] <= ext:
                tr['out'].setdefault(fj, bj)
    tr['pend'] = []


def khoa_ke(tr, fi):
    i = bisect.bisect_right(tr['keys'], fi)
    return tr['keys'][i] if i < len(tr['keys']) else None


def gap_khoa(tr, fi, kb, ring, g, ext, gap_max, W, H):
    """Tới khung Claude đã khoanh: chốt đoạn trước (sửa trôi cho khớp) hoặc mở đoạn mới (bám ngược về trước)."""
    out = tr['out']
    f0 = tr['from']
    if f0 is not None and fi - f0 <= gap_max:
        b0 = tr['kb'][f0]
        pred = None
        if not tr['lost'] and tr['cur'] is not None and ring:
            pred = klt(ring[-1][1], g, tr['cur'], W, H)
        if pred is None:
            for fj in range(f0 + 1, fi):
                out[fj] = lerp(b0, kb, (fj - f0) / (fi - f0))
        else:
            err = [kb[i] - pred[i] for i in range(4)]
            for fj, bj in tr['pend']:
                al = (fj - f0) / (fi - f0)
                out[fj] = [bj[i] + err[i] * al for i in range(4)]
    else:
        xa_pend(tr, ext)
        tpl, cur, nxt, truot = mau(g, kb), kb, g, 0
        for fj, gj in reversed(ring):
            if fi - fj > ext or fj in out:
                break
            nb = klt(nxt, gj, cur, W, H)
            if nb is None:
                break
            truot = 0 if con_vat(tpl, gj, nb) else truot + 1
            if truot >= 2:          # 2 khung liền không còn thấy vật: vật chưa xuất hiện
                out.pop(fj + 1, None)
                break
            out[fj] = nb
            cur, nxt = nb, gj
    out[fi] = kb
    tr.update(cur=kb, pend=[], lost=False, tpl=mau(g, kb), truot=0)
    tr['from'] = fi


def tien(tr, fi, prev, g, ext, gap_max, W, H):
    f0 = tr['from']
    nk = khoa_ke(tr, f0)
    con = nk is not None and nk - f0 <= gap_max    # còn khung khoanh phía trước trong cùng đoạn
    if not con and fi - f0 > ext:
        xa_pend(tr, ext)
        tr['cur'] = None
        return
    if tr['lost']:
        return
    nb = klt(prev, g, tr['cur'], W, H)
    if nb is None:
        if con:
            tr['lost'] = True        # tới khung kế sẽ nội suy thẳng
        else:
            xa_pend(tr, ext)
            tr['cur'] = None
        return
    if not con:
        # bám thêm sau khung khoanh cuối: 2 khung liền không còn thấy vật = vật đã ra khỏi hình
        tr['truot'] = 0 if con_vat(tr.get('tpl'), g, nb) else tr.get('truot', 0) + 1
        if tr['truot'] >= 2:
            if tr['pend']:
                tr['pend'].pop()
            xa_pend(tr, ext)
            tr['cur'] = None
            return
    tr['cur'] = nb
    tr['pend'].append((fi, nb))


def tim_qr(det, g):
    try:
        ok, pts = det.detectMulti(g)
    except cv2.error:
        return []
    if not ok or pts is None:
        return []
    out = []
    for p in pts:
        p = np.asarray(p, np.float32).reshape(-1, 2)
        x1, y1 = p.min(0)
        x2, y2 = p.max(0)
        if x2 - x1 > 6 and y2 - y1 > 6:
            out.append([float(x1), float(y1), float(x2), float(y2)])
    return out


def noi_qr(hits, fps):
    """Gom các lần dò thấy mã QR thành từng vệt, lấp chỗ hở ngắn, giữ thêm 0.2 giây hai đầu."""
    vet = []
    lien = max(2, int(round(0.6 * fps)))
    for fi, bx in sorted(hits, key=lambda x: x[0]):
        cx, cy = (bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2
        chon = None
        for v in vet:
            lf, lb = v[-1]
            if 0 < fi - lf <= lien and math.hypot(cx - (lb[0] + lb[2]) / 2, cy - (lb[1] + lb[3]) / 2) < max(lb[2] - lb[0], lb[3] - lb[1]):
                chon = v
                break
        if chon is None:
            vet.append([(fi, bx)])
        else:
            chon.append((fi, bx))
    hold = max(1, int(round(0.2 * fps)))
    ra = []
    for v in vet:
        out = {}
        for (f0, b0), (f1, b1) in zip(v, v[1:]):
            for fj in range(f0, f1):
                out[fj] = lerp(b0, b1, (fj - f0) / (f1 - f0))
        out[v[-1][0]] = v[-1][1]
        for d in range(1, hold + 1):
            out.setdefault(v[0][0] - d, v[0][1])
            out.setdefault(v[-1][0] + d, v[-1][1])
        ra.append(out)
    return ra


def lenh_theo(ffmpeg, vao, ra):
    with open(vao, encoding='utf-8') as f:
        q = json.load(f)
    src, a, b = q['file'], float(q['a']), float(q['b'])
    fps, buoc = float(q.get('fps') or 15), float(q.get('buoc') or 1)
    w, h = kich_thuoc(ffmpeg, src)
    W, H = vua(w, h, 960)
    tracks = {}
    for k in q.get('keys') or []:
        fi = int(round((float(k['t']) - a) * fps))
        x1, y1, x2, y2 = k['box']
        tr = tracks.setdefault(k['id'], {'muc': k.get('muc', ''), 'kieu': k.get('kieu') or 'lam_mo', 'kb': {}, 'out': {},
                                         'cur': None, 'from': None, 'pend': [], 'lost': False})
        tr['kb'][fi] = [x1 * W, y1 * H, x2 * W, y2 * H]
    for tr in tracks.values():
        tr['keys'] = sorted(tr['kb'])
    # vật xuất hiện / biến mất ở đâu đó giữa 2 khung lấy mẫu: bám thêm tới 1 bước trước khung khoanh đầu / sau khung cuối
    ext = int(round(min(buoc, 3.0) * fps)) + 1
    gap_max = int(round(2.6 * buoc * fps))                  # 2 khung khoanh xa hơn = vật đã ra khỏi hình rồi quay lại
    ring = collections.deque(maxlen=ext + 1)
    det = cv2.QRCodeDetectorAruco() if q.get('qr') else None
    hits, prev, n = [], None, 0
    for fi, (t, g) in enumerate(doc_khung(ffmpeg, src, a, b, fps, W, H, gray=True)):
        n = fi + 1
        for tr in tracks.values():
            kb = tr['kb'].get(fi)
            if kb is not None:
                gap_khoa(tr, fi, kb, ring, g, ext, gap_max, W, H)
            elif tr['cur'] is not None and prev is not None:
                tien(tr, fi, prev, g, ext, gap_max, W, H)
        if det is not None and fi % 2 == 0:
            hits += [(fi, bx) for bx in tim_qr(det, g)]
        ring.append((fi, g))
        prev = g
    for tr in tracks.values():
        xa_pend(tr, ext)

    def chuan(out):
        s = []
        for fj, bx in sorted(out.items()):
            if 0 <= fj < n:
                s.append([round(a + fj / fps, 3), round(min(1, max(0, bx[0] / W)), 4), round(min(1, max(0, bx[1] / H)), 4),
                          round(min(1, max(0, bx[2] / W)), 4), round(min(1, max(0, bx[3] / H)), 4)])
        return s
    res = [{'id': tid, 'muc': tr['muc'], 'kieu': tr['kieu'], 'nguon': 'claude', 's': chuan(tr['out'])} for tid, tr in tracks.items()]
    for i, out in enumerate(noi_qr(hits, fps)):
        res.append({'id': 'qr_tu_do_%d' % (i + 1), 'muc': 'mã QR', 'kieu': q.get('qr_kieu') or 'lam_mo', 'nguon': 'opencv', 's': chuan(out)})
    with open(ra, 'w', encoding='utf-8') as f:
        json.dump({'w': w, 'h': h, 'tracks': [r for r in res if r['s']]}, f)


# ---------- ảnh ----------
def phu(img, x1, y1, x2, y2, kieu):
    H, W = img.shape[:2]
    x1, y1, x2, y2 = max(0, x1), max(0, y1), min(W, x2), min(H, y2)
    if x2 - x1 < 2 or y2 - y1 < 2:
        return
    roi = img[y1:y2, x1:x2]
    if kieu == 'den':
        roi[:] = 0
    elif kieu == 'o_vuong':
        blk = max(8, min(W, H) // 40)
        small = cv2.resize(roi, (max(1, (x2 - x1) // blk), max(1, (y2 - y1) // blk)), interpolation=cv2.INTER_AREA)
        roi[:] = cv2.resize(small, (x2 - x1, y2 - y1), interpolation=cv2.INTER_NEAREST)
    else:
        f = max(4, min(W, H) // 60)
        small = cv2.resize(roi, (max(1, (x2 - x1) // f), max(1, (y2 - y1) // f)), interpolation=cv2.INTER_AREA)
        small = cv2.GaussianBlur(small, (0, 0), 2)
        roi[:] = cv2.resize(small, (x2 - x1, y2 - y1), interpolation=cv2.INTER_LINEAR)


def lenh_anh(vao, ra, vung_json):
    with open(vung_json, encoding='utf-8') as f:
        q = json.load(f)
    img = cv2.imread(vao, cv2.IMREAD_COLOR)
    if img is None:
        raise SystemExit('Không đọc được ảnh')
    H, W = img.shape[:2]
    vung = list(q.get('vung') or [])
    if q.get('qr'):
        g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        for bx in tim_qr(cv2.QRCodeDetectorAruco(), g):
            vung.append({'box': [bx[0] / W, bx[1] / H, bx[2] / W, bx[3] / H], 'kieu': q.get('qr_kieu') or 'lam_mo'})
    for v in vung:
        x1, y1, x2, y2 = v['box']
        x1, x2, y1, y2 = x1 * W, x2 * W, y1 * H, y2 * H
        px, py = max(8, (x2 - x1) * 0.2), max(8, (y2 - y1) * 0.25)
        phu(img, int(x1 - px), int(y1 - py), int(math.ceil(x2 + px)), int(math.ceil(y2 + py)), v.get('kieu') or 'lam_mo')
    ok = cv2.imwrite(ra, img, [cv2.IMWRITE_JPEG_QUALITY, 95])
    print(json.dumps({'ok': bool(ok), 'vung': len(vung)}))


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'to':
        lenh_to(sys.argv[2], sys.argv[3], float(sys.argv[4]), float(sys.argv[5]), float(sys.argv[6]), sys.argv[7])
    elif cmd == 'theo':
        lenh_theo(sys.argv[2], sys.argv[3], sys.argv[4])
    elif cmd == 'anh':
        lenh_anh(sys.argv[2], sys.argv[3], sys.argv[4])
    else:
        raise SystemExit('Dùng: che.py to|theo|anh ...')
