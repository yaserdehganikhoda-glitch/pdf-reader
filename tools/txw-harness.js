/* tools/txw-harness.js — اجرای Worker متن (TXW) در Node بدون DOM؛ مشابه ساخت واقعی Worker در index.html */
const fs = require('fs'), vm = require('vm');
function mainScript(h){ const re = /<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g; let m, last = ''; while ((m = re.exec(h))) last = m[1]; return last; }
function fnSrc(lines, name){
  const a = lines.findIndex(l => l.startsWith('  function ' + name + '('));
  if (a < 0) throw new Error('fn not found: ' + name);
  let b = a; while (lines[b] !== '  }') b++;
  return lines.slice(a, b + 1).join('\n');
}
function constStr(lines, name){
  const l = lines.find(x => x.trim().startsWith('var ' + name + ' = '));
  if (!l) throw new Error('const not found: ' + name);
  const sb = {}; vm.runInNewContext(l.trim(), sb); return sb[name];
}
function load(path, globals){
  const h = fs.readFileSync(path, 'utf8'), s = mainScript(h), lines = s.split('\n');
  const MK = ['/*@@' + 'TXW:A*/', '/*@@' + 'TXW:/A*/', '/*@@' + 'TXW:B*/', '/*@@' + 'TXW:/B*/', '/*@@' + 'TXW:C*/', '/*@@' + 'TXW:/C*/'];
  const a0 = s.indexOf(MK[0]), a1 = s.indexOf(MK[1]), b0 = s.indexOf(MK[2]), b1 = s.indexOf(MK[3]), c0 = s.indexOf(MK[4]), c1 = s.indexOf(MK[5]);
  const src = s.slice(a0 + MK[0].length, a1) + '\n' + s.slice(b0 + MK[2].length, b1) + (c0 >= 0 && c1 > c0 ? '\n' + s.slice(c0 + MK[4].length, c1) : '');
  const code = 'var H = {};' + constStr(lines, 'TXW_PRE') + src + '\n' + constStr(lines, 'TXW_OVR') + ';(' + fnSrc(lines, 'txwGlue') + ')();(' + fnSrc(lines, 'wkBoot') + ')();';
  const ctx = vm.createContext({ navigator: {}, console, setTimeout, clearTimeout, Promise, performance: { now: () => Date.now() }, URL, TextEncoder, TextDecoder });
  ctx.self = ctx; ctx.addEventListener = function(){}; Object.assign(ctx, globals || {});
  vm.runInContext(code, ctx, { filename: 'txw.js' });
  const pend = {}; let id = 0;
  const port = { onmessage: null, postMessage(m){ if (m.id && pend[m.id] && m.pr === undefined) { const p = pend[m.id]; delete pend[m.id]; m.err ? p.rej(new Error(m.err)) : p.res(m.r); } } };
  ctx.onmessage({ data: { port } });
  return { ctx, call(t, d){ return new Promise((res, rej) => { const i = ++id; pend[i] = { res, rej }; port.onmessage({ data: { id: i, t, d } }); }); }, html: h };
}
module.exports = { load, mainScript, fnSrc };
