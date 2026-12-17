/* tools/ketab-ab-test.js <index.html> [mock.onnx] — آزمون سیم‌کشی Ketab در index.html بدون مدل واقعی:
   ۱) کپی bidi داخل index.html با tools/ketab-bidi.js یکی است؛ ۲) kbInit/kbRun با مدل ساختگیِ هم‌قرارداد (نیاز: onnxruntime-node)؛
   ورودی image جوهر=۱ با پدینگ کاغذ و widths درست، خروجی احتمال (جمع سطرها ۱) و lens. دقت مدل واقعی را نمی‌سنجد. */
const fs = require('fs'), vm = require('vm'), path = require('path');
const HTML = process.argv[2], MOCK = process.argv[3] || '/tmp/mock.onnx';
const ort = require(process.env.ORT_NODE || 'onnxruntime-node');
const h = fs.readFileSync(HTML, 'utf8'), main = h.split(/<script(?![^>]*src=)[^>]*>/).pop().split('</script>')[0], lines = main.split('\n');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
/* 1) bidi یکسان */
const bd = fs.readFileSync(path.join(__dirname, 'ketab-bidi.js'), 'utf8'), blk = bd.slice(bd.indexOf('(function (G)')).trim();
ok(main.includes(blk.split('\n').map(l => '    ' + l).join('\n')), 'کپی bidi در index.html با tools/ketab-bidi.js یکی نیست');
/* 2) kbInit / kbRun */
function fn(name, ind) { const a = lines.findIndex(l => l.startsWith(ind + 'async function ' + name + '(')); if (a < 0) throw new Error('not found ' + name); let b = a; while (lines[b] !== ind + '}') b++; return lines.slice(a, b + 1).join('\n'); }
(async () => {
  const real = ort.InferenceSession, cap = [];
  const fakeOrt = { Tensor: ort.Tensor, InferenceSession: { create: (b, o) => { ok(o.executionProviders[0] === 'wasm', 'Ketab باید WASM باشد'); return real.create(b, { executionProviders: ['cpu'] }); } } };
  const alpha = JSON.parse(require('child_process').execSync('python3 -c "import onnx,json;m=onnx.load(\'' + MOCK + '\');print({p.key:p.value for p in m.metadata_props}[\'alphabet\'])"').toString());
  const P = { rh: 48 }, ctx = { P, self: { ort: fakeOrt }, getBuf: async () => fs.readFileSync(MOCK), getTxt: async () => JSON.stringify(alpha.concat(new Array(Math.max(0, 60 - alpha.length)).fill('x'))), Math, Float32Array, BigInt64Array, BigInt, Number, Array, Uint8Array, JSON, Error };
  vm.createContext(ctx); vm.runInContext(fn('kbInit', '    ') + '\n' + fn('kbRun', '    '), ctx);
  /* الفبای کوتاه‌تر از ۵۰ باید خطا بدهد؛ الفبای معتبر باید جلسه را بسازد */
  const padded = alpha.concat(new Array(Math.max(0, 60 - alpha.length)).fill('x'));
  let thrown = false; ctx.getTxt = async () => JSON.stringify(alpha); try { await ctx.kbInit({ kbU: 'u', kbA: 'a' }); } catch (e) { thrown = true; }
  ok(thrown && !P.kbOn, 'الفبای کوتاه باید رد شود');
  ctx.getTxt = async () => JSON.stringify(padded); await ctx.kbInit({ kbU: 'u', kbA: 'a' });
  ok(P.kbOn === true && P.lx === false && P.kch.length === padded.length + 1 && P.kch[0] === '', 'وضعیت پس از kbInit');
  const origRun = P.ks.run.bind(P.ks); P.ks.run = async (f) => { cap.push({ dims: f.image.dims.slice(), im: Float32Array.from(f.image.data), wd: Array.from(f.widths.data, Number) }); return origRun(f); };
  const B = 2, TW = 128, th = 48, plane = th * TW, T = new Float32Array(B * 3 * plane).fill(0), tws = [100, 60], ord = [0, 1];
  for (let b = 0; b < B; b++) for (let y = 0; y < th; y++) for (let x = 0; x < tws[b]; x++) T[b * 3 * plane + y * TW + x] = (x % 2 ? 1 : -1);   /* ۱ = سفید، −۱ = سیاه */
  const o = await ctx.kbRun(T, B, plane, TW, th, tws, ord, 0), f = cap[0];
  ok(f.dims.join() === [B, 1, th, TW + 16].join(), 'شکل image ' + f.dims);
  ok(f.wd.join() === '100,60', 'widths ' + f.wd);
  const im = f.im, KW = TW + 16;
  ok(im[0] === 1 && im[1] === 0, 'جوهر: پیکسل سیاه ← ۱، سفید ← ۰'), ok(im[(0 * th + 5) * KW + 100] === 0 && im[(1 * th + 5) * KW + 60] === 0 && im[(1 * th + 47) * KW + KW - 1] === 0, 'پدینگ باید کاغذ (۰) باشد');
  ok(o.dims[0] === B && o.dims[1] === KW / 4 && o.dims[2] === 40, 'dims ' + o.dims);
  ok(o.lens.join() === [25, 15].join(), 'lens ' + o.lens);
  let worst = 0; for (let r = 0; r < o.dims[0] * o.dims[1]; r++) { let s = 0; for (let c = 0; c < o.dims[2]; c++) s += o.data[r * o.dims[2] + c]; worst = Math.max(worst, Math.abs(s - 1)); }
  ok(worst < 1e-3, 'جمع احتمال هر سطر ≈ ۱ (بیشینه انحراف ' + worst + ')');

  /* kbPlan / kbStretch (برش شبیه آموزش) روی تصویر ساختگی */
  { const fn2 = n => { const a = lines.findIndex(l => l.startsWith('    function ' + n + '(')); let b = a; while (lines[b] !== '    }') b++; return lines.slice(a, b + 1).join('\n'); };
    const c2 = {}; vm.runInNewContext(fn2('kbPlan') + '\n' + fn2('kbStretch') + '\nthis.kbPlan=kbPlan;this.kbStretch=kbStretch;', Object.assign(c2, { Math, Int32Array, Float32Array }));
    const w = 400, h = 100, g = new Uint8Array(w * h).fill(230);
    for (let y = 30; y < 51; y++) for (let x = 40; x < 301; x++) g[y * w + x] = 40;        /* باند جوهر: ردیف‌های ۳۰..۵۰، ستون‌های ۴۰..۳۰۰ */
    const S = [{ b: [30, 20, 311, 61] }, { b: [0, 0, 5, 5] }, { b: [10, 70, 390, 98] }];   /* جعبهٔ شل، جعبهٔ ریز (رد)، جعبهٔ بدون جوهر (رد) */
    c2.kbPlan(g, w, h, S);
    const k = S[0].kbx; ok(!!k, 'kbx ساخته شد');
    if (k) { const th = 21, pv = Math.max(2, Math.round(0.2 * th)), ph = Math.max(2, Math.round(0.4 * th));
      ok(k[0] === 40 - ph && k[2] === 301 + ph && k[1] === 30 - pv && k[3] === 51 + pv, 'مرز kbx ' + k + ' انتظار ' + [40 - ph, 30 - pv, 301 + ph, 51 + pv]);
      ok(S[0].kbw === Math.round(48 * (k[2] - k[0]) / (k[3] - k[1])), 'kbw ' + S[0].kbw); }
    ok(!S[1].kbx && !S[2].kbx, 'جعبهٔ ریز/بدون جوهر نباید kbx بگیرد');
    const T = new Float32Array(16 * 20), tw = 12, TW = 20, th2 = 16;                       /* کنتراست کم: کاغذ ۲۰۰، جوهر ۱۲۰ (در مقیاس ۰..۲۵۵) */
    for (let y = 0; y < th2; y++) for (let x = 0; x < TW; x++) T[y * TW + x] = ((x < 4 ? 120 : 200) / 127.5) - 1;
    c2.kbStretch(T, 0, th2, TW, tw);
    ok(Math.abs(T[0] + 1) < 0.03 && Math.abs(T[8] - 1) < 1e-6 && Math.abs(T[tw] - (200 / 127.5 - 1)) < 1e-6, 'کشش کنتراست: جوهر ≈−۱، کاغذ +۱، خارج از عرض دست‌نخورده ' + [T[0], T[8], T[tw]]);
    const T2 = new Float32Array(16 * 20).fill(0.5), cp = Float32Array.from(T2); c2.kbStretch(T2, 0, th2, TW, tw); ok(T2.every((v, i) => v === cp[i]), 'تصویر بدون کنتراست نباید تغییر کند');
  }
  let t2 = false; try { await ctx.kbRun(T, B, plane, TW, 40, tws, ord, 0); } catch (e) { t2 = true; } ok(t2, 'ارتفاع ≠ ۴۸ باید خطا دهد');
  console.log((bad ? 'FAIL' : 'OK') + ' سیم‌کشی Ketab (مدل ساختگی): ' + bad + ' خطا');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL استثنا', e && e.stack || e); process.exit(1); });
