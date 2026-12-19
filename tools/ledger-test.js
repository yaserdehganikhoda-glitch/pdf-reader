/* tools/ledger-test.js [baseline.html] <index.html> — رگرسیون قبل/بعد روی Worker متن + ناوردهای دفتر اصلاحات (node) */
const { load } = require('./txw-harness.js'); const vm_run = (c, sb) => require('vm').runInNewContext(c, sb);
const args = process.argv.slice(2), NEW = args[args.length - 1], BASE = args.length > 1 ? args[0] : null;
if (!NEW) { console.log('usage: node tools/ledger-test.js [baseline.html] index.html   (بدون baseline فقط ناوردها و فازینگ)'); process.exit(2); }
const it = (s, y, x = 500) => ({ str: s, transform: [10, 0, 0, 10, x, y], width: s.length * 5, hasEOL: true });
const PAGES = [
  ['ایــن کتــاب بــرای خوانــدن اســت و می کنم', 'او می خواهد و نمی دانم که چرا باید برویم', 'كتاب هاي ما در ١٣٩٨ چاپ شد و ۱۲۰ نفر آمدند', 'این جمله با خط شکسته شده بود و ادامه آن در', 'سطر بعد قرار دارد. اما او گفت که بنابراین باید برویم', 'دریافت کنندگان باید در یافت کنند ........ ۱۵'],
  ['فصل اول', 'کتابها بسیار مهم هستند و کتابهایم را خواندم', 'آقای احمدی گفت: «من می‌روم» و سپس رفت', 'سلام دوستان عزیز ، حال شما چطور است ؟', 'قیمت ۲۵٪ بیشتر شد و ساعت ۱۴:۳۰ رسید'],
  ['۱۰ ۱۱ ۱۲', 'صفحهٔ سوم هیچ مشکلی ندارد و متن کاملاً درست است.', 'این یک جمله ی ساده است که نیم فاصله ندارد'],
  ['فصل اول', 'تکرار سرصفحه', 'متن چهارم با واژه های چسبیده کتابهایمان', 'پایان صفحه'],
  ['فصل اول', 'تکرار سرصفحه', 'متن پنجم دیگر', '۵']
];
const OCR = { 2: 'كتابها بسيار مهمّ هستند ،و ما مي دانيم كه اين ازمون خوب است\nدر يافت كنندگان بايد بروند ......', 4: 'متن اسکن شده ی صفحه ی چهارم با خطاهای  فراوان و واژه هایی که چسبیده اند' };
const O0 = { ln: 'auto', dots: true, hdr: true, norm: true, script: true, numdrop: true, latin: true, pos: true, cols: true, fix: true, glue: true, spell: true, spellTL: true, verb: true, verbB: false, smart: true, pre: true, smMn: {}, pause: true, toc: true, from: 0, to: 0, maxl: 260, ocr: 'auto', enc: 'auto', vgA: 'safe', vgAll: '', vgPg: {}, spok: [] };
function lnModes(h){ const m = /<select id="lnMode">([\s\S]*?)<\/select>/.exec(h); return m ? [...m[1].matchAll(/value="([^"]*)"/g)].map(x => x[1]) : ['auto']; }
async function feed(W){ await W.call('doc', {}).catch(() => {}); PAGES.forEach((p, i) => { W.call('items', { p: i + 1, its: p.map((s, k) => it(s, 700 - 14 * k)), img: false }); }); }
function cases(h){
  const c = []; const lm = lnModes(h);
  lm.forEach(m => c.push({ n: 'ln=' + m, O: { ...O0, ln: m } }));
  c.push({ n: 'verb=off', O: { ...O0, verb: false } }, { n: 'verbB', O: { ...O0, verbB: true } }, { n: 'spell=off', O: { ...O0, spell: false } }, { n: 'glue=off', O: { ...O0, glue: false } }, { n: 'vg=aggr', O: { ...O0, vgA: 'aggr' } }, { n: 'vg=off', O: { ...O0, vgA: '' } }, { n: 'norm=off', O: { ...O0, norm: false } }, { n: 'ocr+har', O: { ...O0 }, har: { 2: { sm: 1 } } });
  return c;
}
async function run(path, cs){
  const W = load(path); await feed(W); const out = {};
  for (const c of cs) {
    for (const lite of [false, true]) {
      const r = await W.call('process', { O: c.O, ocr: OCR, ed: {}, har: c.har || {}, n: PAGES.length, dictP: '', dictG: '', lite });
      out[c.n + '|lite=' + lite] = JSON.stringify({ need: r.need, dropped: r.dropped, numdrop: r.numdrop, pre: r.pre });
    }
    const sc = await W.call('vgscan', { O: c.O, ocr: OCR, ed: {}, har: c.har || {}, n: PAGES.length, dictP: '', dictG: '', pages: null, mode: 'safe' });
    out[c.n + '|vgscan'] = JSON.stringify(sc);
  }
  return { W, out };
}
(async () => {
  const hb = require('fs').readFileSync(NEW, 'utf8'), cs = cases(hb);
  const A = BASE ? await run(BASE, cs) : null, B = await run(NEW, cs);
  if (A) {
    let bad = 0, n = 0;
    for (const k of Object.keys(A.out)) { n++; if (A.out[k] !== B.out[k]) { bad++; console.log('DIFF', k); } }
    console.log((bad ? 'FAIL' : 'OK') + ' رگرسیون قبل/بعد: ' + (n - bad) + '/' + n + ' سناریو یکسان');
    if (bad) process.exit(1);
  }
  /* ناوردهای دفتر اصلاحات */
  const W = B.W; let tot = 0, hunks = 0, bad2 = 0;
  const tok = t => String(t).split(/\s+/).filter(Boolean);
  for (const c of cs.slice(0, 4).concat(cs.slice(-3))) {
    for (let p = 1; p <= PAGES.length; p++) {
      const r = await W.call('ledger', { O: c.O, ocr: OCR, ed: {}, har: c.har || {}, n: PAGES.length, dictP: '', dictG: '', p });
      tot++;
      if (!r || typeof r.orig !== 'string' || typeof r.fin !== 'string') { bad2++; console.log('FAIL ساختار', c.n, p); continue; }
      const cs2 = r.c.hi + r.c.mid + r.c.lo; if (cs2 + r.more !== Object.values(r.st).reduce((a, b) => a + b, 0)) { bad2++; console.log('FAIL شمارش', c.n, p); }
      hunks += cs2;
      /* هر مورد ثبت‌شده در خروجی نهایی یا مرحلهٔ میانی معنا دارد: f و o هر دو رشته‌اند و f≠o */
      r.it.forEach(x => { if (x.f === x.o || !['hi', 'mid', 'lo'].includes(x.t)) { bad2++; console.log('FAIL مورد', c.n, p, JSON.stringify(x)); } });
    }
  }
  /* ثبات: خروجی نهایی دفتر = خروجی process (پیش از جمله‌بندی/فیلتر) روی صفحهٔ بدون اصلاح */
  const c0 = cs[0], pr = await W.call('process', { O: { ...c0.O, script: false, numdrop: false }, ocr: OCR, ed: {}, har: {}, n: PAGES.length, dictP: '', dictG: '', lite: false });
  for (let p = 1; p <= PAGES.length; p++) {
    const r = await W.call('ledger', { O: { ...c0.O, script: false, numdrop: false }, ocr: OCR, ed: {}, har: {}, n: PAGES.length, dictP: '', dictG: '', p });
    const cl = t => tok(String(t).replace(/[\u001e\u001f]/g, ' ')).join(' '), sp = cl(pr.pre[p - 1].map(par => par.map(x => (x && x.t != null ? x.t : x)).join(' ')).join(' ')), lf = cl(r.fin);
    if (sp !== lf) { bad2++; console.log('FAIL ناهمخوانی دفتر با process صفحهٔ', p, '\n  proc:', sp.slice(0, 160), '\n  led :', lf.slice(0, 160)); }
  }
  /* r220: ledgerFin (متن نهایی چند صفحه) باید با fin دفتر یک‌به‌یک برابر باشد */
  if (hb.includes('H.ledgerFin')) {
    let nf = 0, bf = 0;
    for (const c of cs.slice(0, 4).concat(cs.slice(-3))) {
      const ps = PAGES.map((_, i) => i + 1), fr = await W.call('ledgerFin', { O: c.O, ocr: OCR, ed: {}, har: c.har || {}, n: PAGES.length, dictP: '', dictG: '', ps });
      for (const p of ps) { const r = await W.call('ledger', { O: c.O, ocr: OCR, ed: {}, har: c.har || {}, n: PAGES.length, dictP: '', dictG: '', p }); nf++; if (fr[p] !== r.fin) { bf++; bad2++; console.log('FAIL ledgerFin ≠ ledger.fin', c.n, p); } }
    }
    console.log((bf ? 'FAIL' : 'OK') + ' ledgerFin: ' + nf + ' صفحه، ' + bf + ' اختلاف');
  }
  console.log((bad2 ? 'FAIL' : 'OK') + ' دفتر اصلاحات: ' + tot + ' اجرا، ' + hunks + ' مورد ثبت‌شده، ' + bad2 + ' خطا');


  /* رده‌بندی: فرم‌های نمایشی عربی، ي/ك، کشیده و اعراب «خودکار» می‌مانند؛ تغییر رقم یا بازنویسی نامشابه «پرخطر» */
  { const { mainScript, fnSrc } = require('./txw-harness.js'), lines = mainScript(require('fs').readFileSync(NEW, 'utf8')).split('\n'), sb = {};
    vm_run(lines.find(l => l.trim().startsWith('var LG_BASE =')) + '\n' + ['lgDig', 'lgSim', 'lgCan', 'lgTier'].map(n => fnSrc(lines, n)).join('\n') + '\nthis.lgTier=lgTier;', sb);
    const C = [['sm', 'بينش', 'بینش', 'hi'], ['sm', 'صــﺮﻓا', 'صرفاً', 'hi'], ['sm', 'ﻣسيﺮ', 'مسیر', 'hi'], ['sm', 'طاهﺮی', 'طاهری', 'hi'], ['sm', 'تﻼشـــی', 'تلاشی', 'hi'], ['sm', 'اسﺖ.', 'است.', 'hi'],
      ['sm', '١٣٩٨', '۱۳۹۸', 'hi'], ['sm', '۱۳۹۸', '۱۳۹۹', 'lo'], ['sm', 'سلام', 'خداحافظ', 'lo'], ['gl', 'در یافت', 'دریافت', 'mid'], ['cl', 'جمله‌ی', '', 'mid']];
    let bt = 0; C.forEach(([st, f, o, want]) => { const got = sb.lgTier(st, f ? f.split(' ') : [], o ? o.split(' ') : [], ''); if (got !== want) { bt++; console.log('FAIL رده', st, f, '←', o, 'got', got, 'want', want); } });
    console.log((bt ? 'FAIL' : 'OK') + ' رده‌بندی lgTier: ' + C.length + ' مورد، ' + bt + ' خطا'); if (bt) process.exit(1);
  }
  /* فازینگ lgDiff: بازسازی دقیق b و کمینه‌بودن تعداد ویرایش (در برابر LCS با برنامه‌ریزی پویا) */
  { const { mainScript, fnSrc } = require('./txw-harness.js'), lines = mainScript(require('fs').readFileSync(NEW, 'utf8')).split('\n');
    const sb = {}; vm_run(['lgGreedy', 'lgMyers', 'lgDiff'].map(n => fnSrc(lines, n)).join('\n') + '\nthis.lgDiff=lgDiff;this.lgGreedy=lgGreedy;', sb);
    let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const gen = n => Array.from({ length: n }, () => 'w' + Math.floor(rnd() * 6));
    const lcs = (a, b) => { const d = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0)); for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] + 1 : Math.max(d[i - 1][j], d[i][j - 1]); return d[a.length][b.length]; };
    const rebuild = (a, hs) => { const o = []; let i = 0; hs.forEach(h => { while (i < h.i) o.push(a[i++]); i += h.f.length; h.t.forEach(x => o.push(x)); }); while (i < a.length) o.push(a[i++]); return o; };
    let fb = 0, N = 3000;
    for (let t = 0; t < N; t++) {
      const a = gen(Math.floor(rnd() * 25)), b = rnd() < 0.5 ? gen(Math.floor(rnd() * 25)) : a.map(x => rnd() < 0.2 ? 'w' + Math.floor(rnd() * 6) : x).filter(() => rnd() < 0.95);
      for (const f of [sb.lgDiff, sb.lgGreedy]) { const hs = f(a, b); if (rebuild(a, hs).join(' ') !== b.join(' ')) { fb++; console.log('FAIL بازسازی', f.name, a.join(','), '|', b.join(',')); break; } }
      const hs = sb.lgDiff(a, b), ed = hs.reduce((s, h) => s + h.f.length + h.t.length, 0);
      if (ed !== a.length + b.length - 2 * lcs(a, b)) { fb++; console.log('FAIL کمینه‌بودن', a.join(','), '|', b.join(','), ed); }
    }
    console.log((fb ? 'FAIL' : 'OK') + ' فازینگ lgDiff: ' + N + ' مورد، ' + fb + ' خطا'); if (fb) process.exit(1);
  }
  process.exit(bad2 ? 1 : 0);
})().catch(e => { console.log('FAIL استثنا:', e && e.stack || e); process.exit(1); });
