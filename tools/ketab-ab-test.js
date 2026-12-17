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
  let t2 = false; try { await ctx.kbRun(T, B, plane, TW, 40, tws, ord, 0); } catch (e) { t2 = true; } ok(t2, 'ارتفاع ≠ ۴۸ باید خطا دهد');
  console.log((bad ? 'FAIL' : 'OK') + ' سیم‌کشی Ketab (مدل ساختگی): ' + bad + ' خطا');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL استثنا', e && e.stack || e); process.exit(1); });
