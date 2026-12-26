# Dò khuôn mặt trong 1 clip/ảnh để Studio đặt chữ không đè lên mặt.
# Dùng: python khuon-mat.py <thư mục khung hình jpg> <fps> [đường dẫn face_detection_yunet_2023mar.onnx]
#   -> in JSON {w,h,samples:[{t, box:[x,y,w,h] (0..1) | null, boxes?}]}
# box = mặt to nhất (người nói chính); boxes (khi thấy từ 2 mặt) = mọi mặt đáng kể, to nhất đứng đầu
# (24/11/2026: video 2 người thì chữ né cả người thứ 2)
# Bản trong app\lib (nâng cấp trong app chỉ chép thư mục app): tao-video.mjs dùng bản này trước, đưa đường dẫn bộ dò YuNet ở tools\models;
# tools\scripts\khuon-mat.py là bản của bộ cài, chỉ dùng khi app\lib chưa có.
# Khung hình do node trích bằng ffmpeg (đã xoay đúng chiều), tên f0001.jpg, f0002.jpg...
import sys, os, json, glob
import cv2

DAY = os.path.dirname(os.path.abspath(__file__))
TEN = 'face_detection_yunet_2023mar.onnx'


def model():
    if len(sys.argv) > 3 and os.path.exists(sys.argv[3]):
        return sys.argv[3]
    for d in (os.path.join(DAY, '..', 'models'), os.path.join(DAY, '..', '..', 'tools', 'models')):
        if os.path.exists(os.path.join(d, TEN)):
            return os.path.join(d, TEN)
    return os.path.join(DAY, '..', 'models', TEN)


def main():
    folder, fps = sys.argv[1], float(sys.argv[2])
    files = sorted(glob.glob(os.path.join(folder, 'f*.jpg')))
    out = {'w': 0, 'h': 0, 'samples': []}
    det = None
    for i, f in enumerate(files):
        img = cv2.imread(f)
        if img is None:
            continue
        h, w = img.shape[:2]
        if det is None:
            det = cv2.FaceDetectorYN.create(model(), '', (w, h), 0.7, 0.3, 50)
            out['w'], out['h'] = w, h
        _, faces = det.detect(img)
        boxes = []
        if faces is not None and len(faces):
            ds = sorted(faces, key=lambda r: r[2] * r[3], reverse=True)
            lon = 0
            for r in ds[:4]:
                # cận cảnh vải / tay cầm sản phẩm hay bị YuNet nhận nhầm thành 1 "mặt" rộng gần hết khung, điểm chỉ 0,73-0,85
                # (đo 24/11: mặt thật kể cả quay cận đều ≥ 0,91): mặt rộng quá 60% khung mà điểm dưới 0,9 thì bỏ
                if r[2] > w * 0.6 and float(r[14]) < 0.9:
                    continue
                # mặt quá nhỏ so với người chính (người đi ngang phía xa) thì bỏ
                if lon and r[2] * r[3] < lon * 0.12:
                    break
                lon = lon or r[2] * r[3]
                x, y, bw, bh = (float(v) for v in r[:4])
                # YuNet ôm sát mặt: nới thêm trán phía trên và cằm phía dưới (tóc, tai Studio nới thêm khi đặt chữ)
                x0, x1 = max(0, x - bw * 0.1), min(w, x + bw * 1.1)
                y0, y1 = max(0, y - bh * 0.1), min(h, y + bh * 1.03)
                boxes.append([round(x0 / w, 4), round(y0 / h, 4), round((x1 - x0) / w, 4), round((y1 - y0) / h, 4)])
        s = {'t': round(i / fps, 2), 'box': boxes[0] if boxes else None}
        if len(boxes) > 1:
            s['boxes'] = boxes
        out['samples'].append(s)
    print(json.dumps(out))


main()
