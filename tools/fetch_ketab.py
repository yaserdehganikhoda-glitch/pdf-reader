#!/usr/bin/env python3
"""tools/fetch_ketab.py — مدل Ketab OCR (v10) را برای APK آماده می‌کند (اختیاری؛ فقط با متغیر مخزن KETAB_MODEL=1).
گام‌ها: دانلود از Hub ← بررسی پیشوند sha256 ← استخراج الفبا از metadata به ketab_alphabet.json ← هم‌ترازی IR با ORT-web/بومی (IR>9 ← 9) ← ketab_v10.onnx.
خروجی: <out>/ketab_v10.onnx ، <out>/ketab_alphabet.json ، <out>/ketab_v10.sha256 (sha256 فایل اصلی)."""
import argparse, hashlib, json, os, shutil, sys


def sha256(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    ap.add_argument('--sha-prefix', required=True, help='پیشوند sha256 فایل اصلی (از گزارش CI)')
    ap.add_argument('--version', default='v10')
    ap.add_argument('--model', help='مسیر محلی (برای آزمون؛ به‌جای دانلود)')
    a = ap.parse_args()
    path = a.model
    if not path:
        from huggingface_hub import hf_hub_download
        path = hf_hub_download('iw4p/ketab-ocr', 'models/%s.onnx' % a.version)
    sha = sha256(path)
    if not sha.startswith(a.sha_prefix.lower()):
        sys.exit('::error::sha256 مدل Ketab با پیشوند انتظار نمی‌خواند (%s…)؛ نسخهٔ Hub عوض شده؟' % sha[:16])
    import onnx
    m = onnx.load(path)
    meta = {p.key: p.value for p in m.metadata_props}
    alpha = json.loads(meta['alphabet'])
    if len(alpha) < 50 or meta.get('line_height', '48') != '48':
        sys.exit('::error::metadata مدل غیرمنتظره: الفبا %d، line_height=%s' % (len(alpha), meta.get('line_height')))
    os.makedirs(a.out, exist_ok=True)
    dst = os.path.join(a.out, 'ketab_v10.onnx')
    note = 'IR %d بدون تغییر' % m.ir_version
    if m.ir_version > 9:
        old = m.ir_version
        m.ir_version = 9
        try:
            onnx.checker.check_model(m)
            onnx.save(m, dst)
            note = 'IR %d ← 9 (سازگاری با ORT قدیمی‌تر)' % old
        except Exception as e:
            shutil.copyfile(path, dst)
            note = 'IR %d بدون تغییر (کاهش IR رد شد: %s)' % (old, str(e)[:80])
    else:
        shutil.copyfile(path, dst)
    json.dump(alpha, open(os.path.join(a.out, 'ketab_alphabet.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    open(os.path.join(a.out, 'ketab_v10.sha256'), 'w').write(sha + '\n')
    print('Ketab %s: %d بایت، sha256 %s…، الفبا %d، %s' % (a.version, os.path.getsize(dst), sha[:16], len(alpha), note))


if __name__ == '__main__':
    main()
