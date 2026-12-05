// g2p-recon.js (بازسازی‌شده؛ جایگزین g2p.js اصلی نیست) — Golden: hom / num / txt روی ttsText اپ؛ خط اول خروجی = JSON با acc هر بخش
const fs = require('fs'), path = require('path'), mk = require('./gj-common.js');
const file = process.argv[2] || 'index.html';
const g = JSON.parse(fs.readFileSync(path.join(__dirname, 'golden-fa.json'), 'utf8'));
const L = mk(file, { poBase: '1' }, true);
const t0 = process.hrtime.bigint();
let nS = 0, fails = [];
const ev = (arr, ok) => { let n = 0, p = 0; for (const it of arr || []) { n++; nS++; let out = ''; try { out = L.tts(it.s); } catch (e) { out = 'ERR ' + e.message; } if (ok(it, out)) p++; else fails.push([it.s, out, it.e]); } return { n, acc: n ? +(p / n).toFixed(4) : 1 }; };
const r = {
  hom: ev(g.hom, (it, o) => o.includes(it.e)),
  num: ev(g.num, (it, o) => o.includes(it.e)),
  txt: ev(g.txt, (it, o) => o.includes(it.e) && !(it.x && o.includes(it.x))),
};
r.msPerSentence_node = +(Number(process.hrtime.bigint() - t0) / 1e6 / Math.max(1, nS)).toFixed(3);
console.log(JSON.stringify(r));
for (const f of fails.slice(0, 12)) console.log('  MISS', JSON.stringify(f));
