/* tools/ketab-bidi-test.js <مسیر bidi.py از ketab-ocr> — مقایسهٔ پورت JS با مرجع پایتون روی رشته‌های تصادفی فارسی/لاتین/رقم/نشانه */
const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path');
const B = require('./ketab-bidi.js'), REF = process.argv[2] || process.env.KETAB_BIDI_PY;
if (!REF) { console.log('usage: node tools/ketab-bidi-test.js /path/to/ketab_ocr/bidi.py'); process.exit(2); }
const ALPHA = ['ا', 'ب', 'پ', 'ت', 'ج', 'چ', 'ح', 'د', 'ر', 'ز', 'س', 'ش', 'ع', 'ف', 'ک', 'گ', 'ل', 'م', 'ن', 'و', 'ه', 'ی', 'ء', 'ئ', 'آ', 'ﻣ', 'ﻓ', 'ﻼ', ' ', ' ', ' ', '\u200c', 'a', 'b', 'X', 'Y', 'z', '0', '1', '2', '۰', '۱', '۲', '٠', '١', '.', ',', ':', ';', '!', '?', '-', '/', '%', '(', ')', '[', ']', '{', '}', '«', '»', '<', '>', '+', '=', '*', '°', '$', '€', '،', '؛', '؟', '٪', 'ـ', '\u064B', '\u0651', '"', "'", '_', '#', '@', '&', '\u200f', '\u200e'];
let seed = 20261217; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const gen = () => { const n = 1 + Math.floor(rnd() * 26); let s = ''; for (let i = 0; i < n; i++) s += ALPHA[Math.floor(rnd() * ALPHA.length)]; return s; };
const FIXED = ['', 'سلام', 'سلام Ali', 'Ali سلام', 'مبلغ ۱۲۰ تومان (حدود 5%) بود', 'ISBN 978-3-16-148410-0 کتاب', 'ﻣsteel ٣١ دارد', 'ص ۱۲-۱۵ [۳]', 'He said «سلام» to me.', 'a (b) c', 'تاریخ 1403/05/12 است.', 'x=y+2 و z'];
const C = FIXED.concat(Array.from({ length: 8000 }, gen));
const tmp = path.join(os.tmpdir(), 'kb_corpus_' + process.pid + '.json'); fs.writeFileSync(tmp, JSON.stringify(C));
const py = `import importlib.util,json,sys
sp=importlib.util.spec_from_file_location('kbd',sys.argv[1]);m=importlib.util.module_from_spec(sp);sp.loader.exec_module(m)
C=json.load(open(sys.argv[2],encoding='utf-8'))
print(json.dumps([[m.logical_from_visual(s),m.visual_label(s,1),m.visual_label(s,0)] for s in C],ensure_ascii=False))`;
const out = JSON.parse(cp.execFileSync('python3', ['-c', py, REF, tmp], { maxBuffer: 1 << 28, encoding: 'utf8' }));
fs.unlinkSync(tmp);
let bad = 0;
C.forEach((s, i) => {
  const got = [B.kbLogical(s), B.visualLabel(s, 1), B.visualLabel(s, 0)];
  for (let k = 0; k < 3; k++) if (got[k] !== out[i][k]) { if (bad++ < 8) console.log('DIFF', ['logical', 'label1', 'label0'][k], JSON.stringify(s), '\n  js :', JSON.stringify(got[k]), '\n  ref:', JSON.stringify(out[i][k])); }
});
console.log((bad ? 'FAIL' : 'OK') + ' پورت bidi: ' + C.length + ' رشته × ۳ خروجی، ' + bad + ' اختلاف');
process.exit(bad ? 1 : 0);
