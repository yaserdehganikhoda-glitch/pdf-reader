#!/usr/bin/env python3
"""tools/inspect_ocr_candidate.py — بررسی و سنجش مدل نامزد خط‌خوان (Ketab OCR)؛ فقط گزارش.

هیچ‌چیز در برنامه/APK تغییر نمی‌کند. خروجی: <out>.json و <out>.md
قرارداد مدل (طبق سورس ketab-ocr): ورودی image [B,1,H,W] (جوهر=۱، کاغذ=۰) و widths [B]؛ خروجی logprobs [B,T,C] (log-softmax) و lengths [B]؛
کلاس ۰ = blank؛ الفبا در metadata «alphabet» و ارتفاع در «line_height»؛ خروجی ترتیب بصری (چپ‌به‌راست) است.
"""
import argparse, hashlib, json, os, re, statistics, sys, time
import numpy as np
import onnxruntime as ort


def sha256(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def cat(ch):
    o = ord(ch)
    if ch == ' ': return 'space'
    if o == 0x200C: return 'zwnj'
    if 0x06F0 <= o <= 0x06F9: return 'digit_fa'
    if 0x0660 <= o <= 0x0669: return 'digit_ar'
    if ch.isdigit() and o < 128: return 'digit_latin'
    if 0x064B <= o <= 0x0652 or o == 0x0670: return 'harakat'
    if 0x0600 <= o <= 0x06FF or 0xFB50 <= o <= 0xFEFF: return 'arabic_script'
    if ch.isalpha() and o < 128: return 'latin'
    return 'other'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--version', default='v10', help='نسخهٔ مدل روی Hub (مثل v10)')
    ap.add_argument('--model', help='مسیر ONNX محلی (به‌جای دانلود از Hub)')
    ap.add_argument('--out', default='ocr-candidate-report')
    ap.add_argument('--threads', type=int, default=2)
    a = ap.parse_args()
    if not re.fullmatch(r'v\d{1,3}', a.version):
        sys.exit('نسخهٔ نامعتبر')
    path = a.model
    if not path:
        from huggingface_hub import hf_hub_download
        path = hf_hub_download('iw4p/ketab-ocr', f'models/{a.version}.onnx')
    rep = {'version': a.version, 'file': {'bytes': os.path.getsize(path), 'sha256': sha256(path)}, 'ort': ort.__version__, 'warn': []}
    try:
        import onnx
        m = onnx.load(path)
        ops = {}
        for n in m.graph.node: ops[n.op_type] = ops.get(n.op_type, 0) + 1
        params = 0
        for t in m.graph.initializer: params += int(np.prod(t.dims)) if len(t.dims) else 1
        rep['graph'] = {'ir': m.ir_version, 'opset': [o.version for o in m.opset_import if o.domain in ('', 'ai.onnx')], 'ops': dict(sorted(ops.items())), 'params': params, 'nodes': len(m.graph.node)}
    except Exception as e:
        rep['graph'] = {'error': str(e)[:200]}
    so = ort.SessionOptions(); so.log_severity_level = 3; so.intra_op_num_threads = a.threads
    s = ort.InferenceSession(path, so, providers=['CPUExecutionProvider'])
    rep['inputs'] = [{'name': i.name, 'shape': i.shape, 'type': i.type} for i in s.get_inputs()]
    rep['outputs'] = [{'name': o.name, 'shape': o.shape, 'type': o.type} for o in s.get_outputs()]
    meta = s.get_modelmeta().custom_metadata_map
    rep['meta_keys'] = sorted(meta.keys())
    H = int(meta.get('line_height', 48))
    alpha = json.loads(meta['alphabet']) if 'alphabet' in meta else []
    cnt = {}
    for ch in alpha: cnt[cat(ch)] = cnt.get(cat(ch), 0) + 1
    rep['meta'] = {'version': meta.get('version'), 'line_height': H, 'alphabet_size': len(alpha), 'classes': len(alpha) + 1, 'alphabet_categories': cnt,
                   'alphabet_codepoints_head': [hex(ord(c)) for c in alpha[:20]]}
    names_in = {i['name'] for i in rep['inputs']}
    if names_in != {'image', 'widths'}: rep['warn'].append('نام ورودی‌ها با قرارداد (image, widths) فرق دارد: ' + ','.join(sorted(names_in)))
    if not alpha: rep['warn'].append('metadata «alphabet» نیست')

    def run(b, w):
        x = np.zeros((b, 1, H, w), np.float32)
        x[:, :, H // 3:H // 3 + 4, 8:w - 24] = 1.0     # یک نوار «جوهر» ساختگی
        return s.run(None, {'image': x, 'widths': np.full((b,), w - 16, np.int64)}), x

    (lp, ln), x = run(2, 256)
    ex = np.exp(lp.astype(np.float64)).sum(-1)
    rep['smoke'] = {'logprobs_shape': list(lp.shape), 'lengths': [int(v) for v in ln], 'T_per_px': round(lp.shape[1] / 256, 4),
                    'rows_sum_to_1': bool(np.allclose(ex, 1.0, atol=1e-2)), 'max_logprob': float(lp.max()), 'min_logprob': float(lp.min()),
                    'blank_argmax_share': float((lp.argmax(-1) == 0).mean())}
    if lp.shape[2] != len(alpha) + 1: rep['warn'].append('تعداد کلاس‌ها (%d) با الفبا+blank (%d) نمی‌خواند' % (lp.shape[2], len(alpha) + 1))
    bench = []
    for b in (1, 4):
        for w in (256, 512, 768, 1024):
            run(b, w)
            ts = []
            for _ in range(15):
                t0 = time.perf_counter(); run(b, w); ts.append((time.perf_counter() - t0) * 1000)
            ms = statistics.median(ts)
            bench.append({'b': b, 'w': w, 'ms': round(ms, 1), 'pxs': round(b * w * 1000 / ms), 'pxs_h48_equiv': round(b * w * 1000 / ms * H / 48)})
    rep['bench_cpu_%dt' % a.threads] = bench
    rep['note'] = 'زمان‌ها روی CPU x86 رانر گیت‌هاب است؛ فقط برای مقایسهٔ نسبی با هم، نه با گوشی.'
    json.dump(rep, open(a.out + '.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    L = ['# گزارش نامزد خط‌خوان — ' + a.version, '', '- فایل: %d بایت، sha256 `%s`' % (rep['file']['bytes'], rep['file']['sha256'][:16]), '- ORT رانر: %s' % rep['ort']]
    g = rep['graph']
    if 'ops' in g: L.append('- گراف: IR %s، opset %s، %d گره، %.2fM پارامتر' % (g['ir'], g['opset'], g['nodes'], g['params'] / 1e6)); L.append('- عملگرها: ' + '، '.join('%s×%d' % kv for kv in g['ops'].items()))
    L += ['- ورودی‌ها: ' + '؛ '.join('%s %s %s' % (i['name'], i['shape'], i['type']) for i in rep['inputs']), '- خروجی‌ها: ' + '؛ '.join('%s %s %s' % (o['name'], o['shape'], o['type']) for o in rep['outputs']),
          '- metadata: ' + json.dumps(rep['meta'], ensure_ascii=False), '- smoke: ' + json.dumps(rep['smoke'], ensure_ascii=False), '', '| b | w | ms | px/s | px/s (معادل H=48) |', '|---|---|---|---|---|']
    L += ['| %d | %d | %s | %d | %d |' % (r['b'], r['w'], r['ms'], r['pxs'], r['pxs_h48_equiv']) for r in bench]
    L += [''] + (['**هشدار:** ' + w for w in rep['warn']] if rep['warn'] else ['بدون هشدار قرارداد.']) + ['', rep['note']]
    open(a.out + '.md', 'w', encoding='utf-8').write('\n'.join(L) + '\n')
    print('\n'.join(L))


if __name__ == '__main__':
    main()
