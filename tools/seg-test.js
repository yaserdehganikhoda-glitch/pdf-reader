/* tools/seg-test.js <index.html> — آزمون قطعه‌بندی واژه (segLex، r221) با فرهنگ‌واژهٔ واقعی Worker متن */
const vm = require('vm'), { load } = require('./txw-harness.js');
const HTML = process.argv[2]; if (!HTML) { console.log('usage: node tools/seg-test.js index.html'); process.exit(2); }
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
(async () => {
  const W = load(HTML), ev = c => vm.runInContext(c, W.ctx);
  const known = w => ev('ocrSpell.known(' + JSON.stringify(w) + ')'), seg = t => ev('segLex(' + JSON.stringify(t) + ')');
  const CAND = 'مولانا گفت این چه سؤال شمس الدین پرسید کتاب دانش آموزش برنامه زندگی انسان جهان حقیقت عشق بزرگ نظر نکرد بیشتر مهربان درخت بهار شهر مردم دوست خانه کوچک ساعت زمان سخن شب روز'.split(' ');
  const K = CAND.filter(w => w.length >= 3 && known(w));
  ok(K.length >= 12, 'فرهنگ‌واژهٔ آزمون خالی است؛ شناخته‌شده‌ها ' + K.length);
  /* ۱) ترکیب واژه‌های شناخته‌شده باز می‌شود (جداسازی معتبر؛ ممکن است برش دیگری هزینهٔ کمتر داشته باشد) */
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  let n = 0, same = 0, valid = 0;
  for (let t = 0; t < 600; t++) {
    const k = 2 + Math.floor(rnd() * 3), ws = Array.from({ length: k }, () => K[Math.floor(rnd() * K.length)]), g = ws.join('');
    if (known(g)) continue; n++;
    const r = seg(g), ps = r.split(' ');
    if (r === ws.join(' ')) same++;
    if (r.replace(/ /g, '') === g && ps.length >= 2 && ps.every(p => p.length >= 3 ? known(p) : true)) valid++;
  }
  ok(n > 200 && valid === n, 'هر نتیجه باید چسباندنش همان ورودی و همهٔ تکه‌ها شناخته‌شده باشند ' + valid + '/' + n);
  ok(same / n > 0.85, 'بیشتر موارد باید دقیقاً همان واژه‌های اصلی را برگردانند ' + (same / n).toFixed(2));
  /* ۲) واژهٔ شناخته‌شده و ناشناخته‌ی بی‌تکهٔ معتبر دست‌نخورده می‌مانند؛ ZWNJ و فاصله همان می‌ماند */
  ok(seg(K[0]) === K[0], 'واژهٔ شناخته‌شده نباید بشکند'); ok(seg('ظظظظظظظ') === 'ظظظظظظظ', 'ناشناختهٔ بی‌تکه نباید بشکند');
  ok(seg(K[0] + '\u200c' + K[1]) === K[0] + '\u200c' + K[1], 'ZWNJ باید حفظ شود'); ok(seg(K[0] + ' ' + K[1]) === K[0] + ' ' + K[1], 'فاصله دست‌نخورده');
  ok(seg('و' + K[0] + 'و' + K[1]) === 'و' + K[0] + 'و' + K[1] || seg('و' + K[0] + 'و' + K[1]).split(' ').filter(x => x === 'و').length <= 1, 'بیش از یک «و» نباید جدا شود');
  /* ۳) یکپارچگی در زنجیره: فقط صفحه‌های Ketab (kbp) قطعه‌بندی می‌شوند و مرحلهٔ «sg» در دفتر ثبت می‌شود */
  const it = (s, y) => ({ str: s, transform: [10, 0, 0, 10, 500, y], width: s.length * 5, hasEOL: true });
  const O = { ln: 'auto', dots: true, hdr: true, norm: true, script: true, numdrop: true, latin: true, pos: true, cols: true, fix: true, glue: true, spell: true, spellTL: true, verb: false, verbB: false, smart: true, pre: true, smMn: {}, pause: true, toc: true, from: 0, to: 0, maxl: 260, ocr: 'auto', enc: 'auto', vgA: '', vgAll: '', vgPg: {}, spok: [] };
  const glued = K.slice(0, 5).join('') + ' ' + K.slice(5, 8).join('') + ' ' + K[0];
  const OCR = { 1: glued, 2: glued };
  for (let p = 1; p <= 2; p++) await W.call('items', { p, its: [it(' ', 700)], img: false });
  const run = kbp => W.call('ledger', { O, ocr: OCR, ed: {}, har: {}, kbp, n: 2, dictP: '', dictG: '', p: 1 });
  const a = await run({}), b = await run({ 1: 1 }), c = await run({ 2: 1 });
  ok(!(a.st.sg > 0) && a.fin.split(/\s+/).length === glued.split(/\s+/).length, 'بدون kbp نباید قطعه‌بندی شود');
  ok(b.st.sg > 0 && b.fin.split(/\s+/).length > glued.split(/\s+/).length, 'با kbp باید قطعه‌بندی شود ' + JSON.stringify(b.st));
  ok(!(c.st.sg > 0), 'kbp صفحهٔ دیگر روی این صفحه اثر نگذارد');
  ok(b.it.some(x => x.s === 'sg' && x.t === 'mid'), 'مورد قطعه‌بندی در دفتر با رده «پیشنهادی» ثبت شود');
  const off = await W.call('ledger', { O: { ...O, glue: false }, ocr: OCR, ed: {}, har: {}, kbp: { 1: 1 }, n: 2, dictP: '', dictG: '', p: 1 });
  ok(!(off.st.sg > 0), 'با خاموش‌بودن «چسبیده/جدا» قطعه‌بندی هم اجرا نشود');
  /* ۴) نمونه‌های واقعی خروجی Ketab روی اسکن قدیمی، با یک فرهنگ‌واژهٔ کوچک تزریق‌شده (فرهنگ‌واژهٔ کامل برنامه فقط در بیلد هست) */
  { const W2 = load(HTML, { FA_WORDS: 'مولانا گفت این چه سؤال از چنان همه کس تشنگی در شمس الدین خود را وهمین' }), ev2 = c => vm.runInContext(c, W2.ctx), sg = t => ev2('segLex(' + JSON.stringify(t) + ')');
    const E = [['مولاناگفتاینچهسؤال', 'مولانا گفت این چه سؤال'], ['ازمولانا', 'از مولانا'], ['وچنان', 'و چنان'], ['وهمهکس', 'و همه کس'], ['تشنگیدر', 'تشنگی در'], ['شمسالدین', 'شمس الدین'], ['خودرا', 'خود را']];
    E.forEach(([a, b]) => ok(sg(a) === b, 'نمونهٔ واقعی ' + a + ' ← ' + sg(a) + ' (انتظار ' + b + ')'));
    ok(sg('مولانا') === 'مولانا' && sg('تشنگی') === 'تشنگی', 'واژهٔ شناخته‌شده نباید بشکند');
  }
  console.log((bad ? 'FAIL' : 'OK') + ' قطعه‌بندی واژه: ' + (n) + ' ترکیب تصادفی، ' + bad + ' خطا');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL استثنا', e && e.stack || e); process.exit(1); });
