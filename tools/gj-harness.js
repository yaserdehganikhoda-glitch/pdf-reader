// harness.js — بارگذاری بلوک‌های TXW:A و TXW:B از index.html در vm (بدون DOM) برای آزمون‌های بازسازی‌شده
const fs = require('fs'), vm = require('vm');
function dummy() {
  const f = function () { return p; };
  const p = new Proxy(f, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : k === 'then' ? undefined : (k === 'value' || k === 'textContent' || k === 'innerHTML' || k === 'className') ? '' : k === 'checked' ? false : p), set: () => true, apply: () => p, construct: () => p });
  return p;
}
module.exports = function load(file, settings) {
  const h = fs.readFileSync(file, 'utf8');
  const cut = (a, b) => h.slice(h.indexOf(a) + a.length, h.indexOf(b));
  const A = cut('/*@@TXW:A*/', '/*@@TXW:/A*/'), B = cut('/*@@TXW:B*/', '/*@@TXW:/B*/');
  const S = Object.assign({}, settings || {});
  const EL = { fixOn: { checked: true, value: '' }, fixHi: { checked: true, value: '' }, fixPro: { checked: true, value: '' } };
  const sb = {
    console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, performance: { now: () => Date.now() }, addEventListener() {}, removeEventListener() {}, matchMedia: () => dummy(), Worker: function () { return dummy(); }, URL: { createObjectURL: () => '', revokeObjectURL() {} }, Blob: function () {}, TextEncoder, TextDecoder, atob: (x) => Buffer.from(x, 'base64').toString('binary'), btoa: (x) => Buffer.from(x, 'binary').toString('base64'), fetch: () => Promise.reject(new Error('no net')), Uint8Array, Float32Array, Int16Array, Uint16Array, Int32Array, ArrayBuffer, Error,  Math, JSON, Date, Map, Set, Promise, RegExp, Array, Object, String, Number, parseInt, parseFloat, isNaN, Intl,
    sget: (k, d) => (k in S ? S[k] : d), sset: (k, v) => { S[k] = v; }, $: (sel) => EL[String(sel).replace(/^#/, '')] || dummy(),
    docName: '', navigator: { userAgent: 'node' }, location: { href: '' }, document: { getElementById: (id) => EL[id] || null, querySelector: () => dummy(), querySelectorAll: () => [], addEventListener() {}, createElement: () => dummy(), body: dummy() },
    window: {}, localStorage: { getItem: () => null, setItem() {} },
  };
  sb.window = sb; sb.self = sb;
  const ctx = vm.createContext(sb);
  // اعلام‌های بیرون از بلوک‌هایی که B از آن‌ها استفاده می‌کند را در صورت نبود می‌سازیم
  const pre = 'var dictS="",dictP="",dictG="",__HAR=false; function engine(){ return "piper"; } function harOn(){ return !!__HAR; }';
  // POEM_BASE / POEM_DS / POEM_GJ اعلام‌شده‌اند در متن اصلی بیرون از بلوک؛ آن‌ها را جدا برمی‌داریم
  const vars = ['POEM_BASE', 'POEM_DS', 'POEM_GJ'].map(n => { const m = new RegExp('var ' + n + ' = ("(?:[^"\\\\]|\\\\.)*");').exec(h); return m ? 'var ' + n + ' = ' + m[1] + ';' : ''; }).join('\n');
  return { ctx, S, EL, A, B, vars, pre, run: (code, name) => vm.runInContext(code, ctx, { filename: name || 'x' }), h };
};
