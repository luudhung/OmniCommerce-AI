"""Giọng riêng (VieNeu-TTS v3, CPU): giọng mẫu + học giọng chính chủ từ một đoạn ghi âm.
  list                                   -> JSON các giọng mẫu
  enroll <ref.wav> <out.npz>             -> học giọng (speaker_emb + style) từ ghi âm có sự đồng ý
  say <text.txt> <voice> <out.wav> [speed] -> đọc; voice = tên giọng mẫu hoặc file .npz đã học
Âm thanh tạo ra mặc định có watermark (dấu hiệu nội dung do AI tạo) của VieNeu."""
import json, sys, time, os
import numpy as np


def load(mode=os.environ.get('VIENEU_MODE', 'v3turbo')):
    from vieneu import Vieneu
    return Vieneu(mode=mode)


def main():
    sys.stdout.reconfigure(encoding='utf-8')  # -I ignores PYTHONIOENCODING
    cmd = sys.argv[1]
    if cmd == 'list':
        tts = load()
        print(json.dumps([{'id': n, 'ten': label} for label, n in tts.list_preset_voices()], ensure_ascii=False))
    elif cmd == 'enroll':
        tts = load()
        spk, style = tts.encode_reference(sys.argv[2])
        np.savez(sys.argv[3], speaker_emb=spk, style=style)
        print(json.dumps({'ok': True, 'file': sys.argv[3]}))
    elif cmd == 'saymany':
        # saymany <in.json {sentences:[], voice, speed}> <out_dir> : load once, one wav per sentence
        q = json.load(open(sys.argv[2], encoding='utf-8'))
        tts = load()
        voice = q['voice']
        if str(voice).endswith('.npz'):
            d = np.load(voice)
            voice = {'speaker_emb': d['speaker_emb'], 'style': d['style'], 'codes': d['style']}
        out = []
        for i, s in enumerate(q['sentences']):
            wav = tts.infer(s, voice=voice, speed=float(q.get('speed', 1.0)))
            p = os.path.join(sys.argv[3], f's{i}.wav')
            tts.save(wav, p)
            out.append(p)
        print(json.dumps({'ok': True, 'files': out}))
    elif cmd == 'say':
        text = open(sys.argv[2], encoding='utf-8').read()
        voice = sys.argv[3]
        speed = float(sys.argv[5]) if len(sys.argv) > 5 else 1.0
        tts = load()
        if voice.endswith('.npz'):
            d = np.load(voice)
            voice = {'speaker_emb': d['speaker_emb'], 'style': d['style'], 'codes': d['style']}
        t = time.time()
        wav = tts.infer(text, voice=voice, speed=speed)
        tts.save(wav, sys.argv[4])
        print(json.dumps({'ok': True, 'seconds': round(time.time() - t, 1), 'duration': round(len(wav) / tts.sample_rate, 2)}))


if __name__ == '__main__':
    main()
