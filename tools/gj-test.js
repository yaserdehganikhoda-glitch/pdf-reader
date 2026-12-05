// gj-test.js — آزمون تغییر r273→r276 (فرهنگ گنجور) روی کد واقعی اپ (بازسازی‌شده، نه ابزار اصلی پروژه)
// استفاده: node gj-test.js NEW.html [OLD.html]
const fs = require('fs'), path = require('path'), mk = require('./gj-common.js');
const nf = process.argv[2], of = process.argv[3];
const g = JSON.parse(fs.readFileSync(path.join(__dirname, 'golden-fa.json'), 'utf8'));
const h = fs.readFileSync(nf, 'utf8');
const m = /var POEM_GJ = ("(?:[^"\\]|\\.)*");/.exec(h);
const GJ = m ? JSON.parse(m[1]).split('\n').map(l => l.split('=')) : [];
let bad = 0; const ok = (c, msg) => { if (!c) { bad++; console.log('FAIL', msg); } return c; };
const mkp = (f, gj, har) => { const L = mk(f, { poBase: '1', poGj: gj ? '1' : '0' }, har); L.run('parseDict()', 'pd'); return L; };
const strip = s => s.replace(/[\u064B-\u0652\u0670]/g, '');
const sents = [].concat(g.hom.map(x => x.s), g.num.map(x => x.s), g.txt.map(x => x.s),
  ['دلِ من در هوای دردی‌کش و خم‌خانه', 'سحرگاهان که مخمور شبانه', 'بُدیم و مردیم و ذرّات خاک', 'که ای ساقی ادرکأساً و ناولها']);
console.log('entries in POEM_GJ:', GJ.length);
ok(GJ.length > 0 && GJ.every(x => x.length === 2 && strip(x[1]) === x[0]), 'ساختار مدخل‌ها');

// A) با poGj خاموش، خروجی نسخهٔ جدید = نسخهٔ قدیم (هم نثر هم شعر)
if (of) {
  const N = mkp(nf, false, true), O = mkp(of, false, true); let d = 0;
  for (const s of sents) for (const po of [false, true]) { const a = N.tts(s, po), b = O.tts(s, po); if (a !== b) { d++; console.log('  DIFF', JSON.stringify(s), po, a, '|', b); } }
  ok(d === 0, 'بدون تیک گنجور رگرسیون صفر (' + sents.length * 2 + ' خروجی مقایسه شد)'); console.log('A) off-vs-old: diffs =', d);
}
// B) با poGj روشن و صدای اعراب‌خوان، مدخل‌ها در مصرع شعر اعمال می‌شوند
const ON = mkp(nf, true, true), OFF = mkp(nf, false, true); let hit = 0, nochg = 0;
for (const [b, f] of GJ) { const o = ON.tts(b, true), q = OFF.tts(b, true); if (o.includes(f)) hit++; else { nochg++; if (nochg <= 5) console.log('  not-applied', b, f, '->', o); } ok(!q.includes(f) || q === o, 'خاموش: ' + b); }
console.log('B) applied in poem mode:', hit + '/' + GJ.length); ok(hit === GJ.length, 'همهٔ مدخل‌ها در شعر اعمال شوند');
// C) در نثر (غیر شعر) اعمال نمی‌شوند (واژه‌نامهٔ شعر فقط برای مصرع)
let leak = 0; for (const [b, f] of GJ) { const o = ON.tts(b, false); if (o.includes(f) && !strip(f).includes(o)) leak++; }
console.log('C) leaked into prose:', leak); ok(leak === 0, 'نشت به نثر');
// D) صدای بدون اعراب‌خوان: اعراب مدخل حذف می‌شود
const NH = mkp(nf, true, false); let strippedOk = 0; for (const [b, f] of GJ) { const o = NH.tts(b, true); if (!/[\u064B-\u0652]/.test(o)) strippedOk++; }
console.log('D) no-harakat voice stripped:', strippedOk + '/' + GJ.length); ok(strippedOk === GJ.length, 'صدای بی‌اعراب نباید اعراب بگیرد');
// E) ظرفیت و اولویت
const cap = ON.run('userDict.length', 'e1'), cap2 = ON.run('poSet ? poSet[0].length : -1', 'e2');
console.log('E) userDict entries (poem set):', cap2, '< DICT_MAX 6144'); ok(cap2 > 0 && cap2 < 6144, 'سقف DICT_MAX');
const offN = OFF.run('poSet ? poSet[0].length : -1', 'e3'); console.log('   poem set without GJ:', offN, ' with GJ:', cap2, ' delta:', cap2 - offN);
console.log(bad ? 'FAIL gj-test (' + bad + ')' : 'OK gj-test'); process.exit(bad ? 1 : 0);
