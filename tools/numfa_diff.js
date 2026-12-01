#!/usr/bin/env node
// NET-07 (ابزار توسعه، فقط آزمون؛ روی گوشی اجرا نمی‌شود): numFa در index.html را با @persian-tools/persian-tools مقایسه می‌کند.
// اجرا: npm i @persian-tools/persian-tools@4.0.4  &&  node numfa_diff.js index.html   (کد خروج 1 = اختلاف واقعی)
// دو قرارداد نوشتاری پیش از مقایسه یکسان می‌شود: (1) صدگان چسبیده (چهارصد، نهصد، ششصد، هفتصد، هشتصد، پانصد، سیصد، دویست)؛
// (2) «هزار» بدون «یک» وقتی کل گروه هزار برابر 1 است (ابتدای عدد یا پس از میلیون/میلیارد/تریلیون).
const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || 'index.html', 'utf8').split('\n');
const a = html.findIndex(l => l.startsWith("  var ON = ['صفر'"));
const b = html.findIndex((l, i) => i > a && l.startsWith('  function numFa(d){'));
const e = html.findIndex((l, i) => i > b && l === '  }');
if (a < 0 || b < 0 || e < 0) { console.error('ساختار numFa تغییر کرده؛ ابزار باید به‌روز شود'); process.exit(2); }
const numFa = new Function(html.slice(a, e + 1).join('\n') + '\nreturn numFa;')();
const pt = require('@persian-tools/persian-tools');
const H = {'چهار صد':'چهارصد','پنج صد':'پانصد','شش صد':'ششصد','هفت صد':'هفتصد','هشت صد':'هشتصد','نه صد':'نهصد','سه صد':'سیصد','دو صد':'دویست'};
const norm = s => { s = s.replace(/(^|(?:میلیون|میلیارد|تریلیون) و )یک هزار/g, '$1هزار'); for (const k in H) s = s.split(k).join(H[k]); return s; };
let tested = 0; const mis = [];
function t(n) { tested++; const mine = numFa(String(n)); let ref; try { ref = norm(pt.numberToWords(n)); } catch (x) { ref = 'ERR:' + x.message; } if (mine !== ref) mis.push([n, mine, ref]); }
for (let n = 0; n <= 300000; n++) t(n);
let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
for (let i = 0; i < 30000; i++) { const d = 1 + Math.floor(rnd() * 14); t(Math.floor(rnd() * Math.pow(10, d))); }
for (const n of [10 ** 12, 10 ** 12 + 1, 999999999999999, 2 * 10 ** 12 + 5]) t(n);
console.log('تست‌شده:', tested, '| اختلاف واقعی:', mis.length);
for (const [n, m, r] of mis.slice(0, 10)) console.log('  ', n, '| پروژه:', m, '| persian-tools:', r);
process.exit(mis.length ? 1 : 0);
