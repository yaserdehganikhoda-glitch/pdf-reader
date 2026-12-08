/* tools/p17-vs-test.js [index.html] — r268/r269 (pvs-v2): پرش ساختگی hidden↔visible نبض قفل‌صفحه
   ۱) __vs: بازگشت واقعی / پرش / gate / min=0 (رفتار پیشین)
   ۲) مدل واقعی watchdog (wdTick + شنوندهٔ visibilitychange استخراج‌شده از index.html) با ساعت ساختگی:
      در رژیم نبض ۱٫۵ث و پیشرفتِ کهنه، wdRecover باید اجرا شود (روی r267 هرگز اجرا نمی‌شد)
   ۳) r269 (C01): الگوی واقعی لاگ (پایهٔ hidden؛ visible همزمان با هر نبض) + بازگشت واقعی ۰٫۴ث پس از آخرین hidden ⇒ پرش دیده می‌شود، سپس focus یک visible «واقعی» صادر می‌کند؛ بدون focus/hasFocus (نبض) یا پس از آن، هیچ صدور تازه‌ای نیست
   ۴) نشانه‌های ایستا: شنوندگان سنگین گارد دارند، rdLog ادغام می‌کند، نسخه ارتقا یافته */
const fs = require('fs'), vm = require('vm');
const F = process.argv[2] || 'index.html';
const h = fs.readFileSync(F, 'utf8');
let bad = 0, ok = 0;
function t(name, cond, info) { if (cond) ok++; else { bad++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } }

/* ---------- ساعت و سند ساختگی ---------- */
let T = 1e9;
function mkCtx() {
  const L = [], WL = {}, DL = {};
  const doc = { hidden: false, visibilityState: 'visible', hf: false, hasFocus() { return doc.hf; },
    addEventListener: (e, f) => { if (e === 'visibilitychange') L.push(f); else (DL[e] = DL[e] || []).push(f); },
    dispatchEvent: (ev) => { if (ev && ev.type === 'visibilitychange') L.slice().forEach(f => f()); return true; }, removeEventListener() {} };
  const ctx = {
    document: doc, window: null, Date: { now: () => T }, Event: function (t) { this.type = t; }, Math, JSON, String, Object, Array, Number, parseInt, parseFloat, isFinite,
    setInterval: () => 0, setTimeout: () => 0, clearTimeout() {}, clearInterval() {},
    console: { log() {} }, $: () => ({ value: '1' }), curC: null, pSpeed: 1, kaRdOn: () => false, kaSync() {}, kaAu: null, audio: { ended: false, paused: false },
    token: 1, idx: 0, bgmDuckPhase() {}, HS: { rec: 0 }, cancelAll() {}, ui() {}, status() {}, start() {}, clearCache() {}, LN: [], npOK: true, pSpeedDummy: 0,
  };
  ctx.window = ctx; ctx.addEventListener = (e, f) => { (WL[e] = WL[e] || []).push(f); };
  const fire = (hid) => { doc.hidden = hid; doc.visibilityState = hid ? 'hidden' : 'visible'; L.slice().forEach(f => f()); };
  const focus = () => { doc.hf = true; (WL.focus || []).slice().forEach(f => f()); };
  const resume = () => { (DL.resume || []).slice().forEach(f => f()); };
  return { ctx: vm.createContext(ctx), doc, fire, focus, resume };
}

/* ---------- ۱) __vs ---------- */
const i0 = h.indexOf('/* r268/r269 (pvs-v2');
t('نگهبان __vs در فایل هست', i0 > 0);
const vsSrc = i0 > 0 ? h.slice(i0, h.indexOf('})();', i0) + 5) : '';
let E;
if (i0 > 0) {
  E = mkCtx(); vm.runInContext(vsSrc, E.ctx); const V = E.ctx.__vs;
  t('__vs ساخته شد', !!V && typeof V.real === 'function');
  T = 1e9; E.fire(true); T += 60000; E.fire(false);
  t('بازگشت پس از ۶۰ث پنهان = واقعی', V.real() === true);
  T += 10000;   /* رژیم نبض پس از یک دورهٔ آرام آغاز می‌شود */
  for (let k = 0; k < 6; k++) { T += 1500; E.fire(true); T += 5; E.fire(false); if (k === 0) t('نخستین visible رژیم واقعی است', V.real() === true); else t('visible پرش ساختگی (k=' + k + ')', V.real() === false && V.flap() === true); }
  t('شمارندهٔ پرش', V.n === 5, V.n);
  T += 30000; E.fire(true); T += 30000; E.fire(false);
  t('بازگشت واقعی پس از رژیم', V.real() === true && V.flap() === false);
  T = 5e9; t('gate نخست', V.gate('a') === true); t('gate تکراری', V.gate('a') === false); t('gate کلید دیگر مستقل', V.gate('b') === true);
  T += 2100; t('gate پس از min', V.gate('a') === true);
  E = mkCtx(); vm.runInContext(vsSrc, E.ctx); const W = E.ctx.__vs; W.min = 0; T = 1e9;
  let allReal = true; for (let k = 0; k < 5; k++) { T += 1500; E.fire(true); T += 5; E.fire(false); if (!W.real()) allReal = false; }
  t('min=0 رفتار پیشین (همه واقعی)', allReal && W.flap() === false && W.gate('z') === true && W.gate('z') === true);
}

/* ---------- ۲) مدل watchdog (روی r267 هم اجرا می‌شود تا شکست پیشین دیده شود) ---------- */
{
  const a = h.indexOf("var wdPhase = 'idle'"), b = h.indexOf('  function advance(my){', a);
  t('بلوک watchdog پیدا شد', a > 0 && b > a);
  if (a > 0 && b > a) {
    const wdSrc = h.slice(a, b);
    for (const mode of ['pulse', 'normal']) {
      T = 2e9; E = mkCtx(); if (vsSrc) vm.runInContext(vsSrc, E.ctx); vm.runInContext(wdSrc, E.ctx);
      let rec = 0; E.ctx.wdRecover = function () { rec++; E.ctx.wdProg = T; E.ctx.wdGrace = 0; };
      Object.assign(E.ctx, { playing: true, wdPhase: 'play', wdNat: true, wdPosN: 2, wdAt: T, wdProg: T, wdGrace: 0 });
      let firstRec = -1;
      for (let s = 0; s < 70000; s += 1500) {
        T += 1500;
        if (mode === 'pulse') { E.fire(true); T += 5; E.fire(false); }
        const before = rec; E.ctx.wdTick(); if (rec > before && firstRec < 0) firstRec = s;
      }
      if (mode === 'pulse') t('نبض ۱٫۵ث: پخش بومی بی‌حرکت بازیابی می‌شود', rec >= 1 && firstRec <= 40000, { rec, firstRec });
      else t('بدون نبض: پخش بومی بی‌حرکت بازیابی می‌شود (۸ث)', rec >= 1 && firstRec <= 12000, { rec, firstRec });
    }
    /* بازگشت واقعی پس از قفل طولانی هنوز مهلت می‌دهد */
    T = 3e9; E = mkCtx(); if (vsSrc) vm.runInContext(vsSrc, E.ctx); vm.runInContext(wdSrc, E.ctx);
    Object.assign(E.ctx, { playing: true, wdPhase: 'play', wdNat: true, wdPosN: 2, wdGrace: 0 });
    E.fire(true); T += 60000; E.fire(false);
    t('بازگشت واقعی ⇒ grace تازه', E.ctx.wdGrace > T, { g: E.ctx.wdGrace - T });
  }
}

/* ---------- ۳) r269 (C01): بازگشت واقعی پس از رژیم نبض ---------- */
if (vsSrc) {
  T = 7e9; E = mkCtx(); vm.runInContext(vsSrc, E.ctx); const V = E.ctx.__vs; let vis = 0, realVis = 0;
  E.doc.addEventListener('visibilitychange', () => { if (!E.doc.hidden) { vis++; if (V.real()) realVis++; } });
  E.fire(true);
  for (let k = 0; k < 6; k++) { T += 700; E.fire(false); T += 800; E.fire(true); }   /* الگوی لاگ: پایهٔ hidden، visible همزمان با نبض */
  const v0 = vis, r0 = realVis;
  E.resume(); t('resume بدون فوکوس (نبض) ⇒ صدور تازه ندارد', vis === v0);
  T += 400; E.fire(false);
  t('بازگشت واقعی همین لحظه پرش دیده می‌شود', V.real() === false && V.flap() === true);
  const v1 = vis;
  E.focus();
  t('focus ⇒ یک visible واقعی صادر می‌شود', vis === v1 + 1 && realVis === r0 + 1 && V.real() === true, { vis, v1, realVis, r0 });
  t('پس از آن flap پاک است', V.flap() === false);
  E.focus(); E.resume(); t('focus/resume تکراری ⇒ صدور تازه ندارد', vis === v1 + 1);
  /* focus معمولی (بدون رژیم پرش) ⇒ هیچ صدوری */
  T += 60000; const v2 = vis; E.focus(); t('focus بدون رژیم پرش ⇒ صدور ندارد', vis === v2);
  /* نبض بعدی دوباره پرش است و force گیر نمی‌کند */
  T += 5000; E.fire(true); T += 700; E.fire(false); T += 800; E.fire(true); T += 700; E.fire(false);
  t('پس از آن نبض‌ها باز پرش‌اند', V.real() === false && V.force === 0);
}

/* ---------- ۴) نشانه‌های ایستا ---------- */
const need = [
  ['3402 vfRefresh', /!document\.hidden && window\.PiperTTS && \(!window\.__vs \|\| window\.__vs\.real\(\)\)/],
  ['6450 ocrFlush', /document\.hidden && \(!window\.__vs \|\| window\.__vs\.gate\('ocr'\)\)/],
  ['13262 musicSync', /window\.__vs\.gate\('bgm'\) : window\.__vs\.real\(\)/],
  ['15479 hScanRun', /!document\.hidden && \(!window\.__vs \|\| window\.__vs\.real\(\)\) && \(!document\.body\.classList\.contains\('has-doc'\)/],
  ['16169 posFlush', /document\.hidden && \(!window\.__vs \|\| window\.__vs\.gate\('pos'\)\)\) posFlush\(\)/],
  ['wd grace', /if \(window\.__vs && !window\.__vs\.real\(\)\) return;/],
  ['wd tolerance', /document\.hidden \|\| \(window\.__vs && window\.__vs\.flap\(\)\)\) lim \*= 3/],
  ['rdLog flap', /lock:flap×/],
];
need.forEach(([n, re]) => t('گارد ' + n, re.test(h)));
const mv = /html-r(\d+) · \d{4}-\d{2}-\d{2}/.exec(h);   /* r271: نسخه دیگر ثابت نیست؛ r269 یا جدیدتر کافی است */
t('نسخه html-r≥269 + pvs-v2', !!mv && +mv[1] >= 269 && /pvs-v2/.test(h), mv && mv[0]);
t('شاخهٔ force و rv', /if \(V\.force\) \{ V\.force = 0; V\.isf = 0; V\.pv = n; return; \}/.test(h) && /window\.addEventListener\('focus', rv\); document\.addEventListener\('resume', rv\);/.test(h));
console.log(bad ? 'p17-vs: FAIL ' + bad + ' (OK ' + ok + ')' : 'p17-vs: OK ' + ok + ' بررسی');
process.exit(bad ? 1 : 0);
