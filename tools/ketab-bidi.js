/* tools/ketab-bidi.js — پورت JS «bidi.py» از ketab-ocr (Apache-2.0).
   خروجی مدل Ketab ترتیب بصری (چپ‌به‌راست) است؛ kbLogical آن را به ترتیب خوانش/ذخیره برمی‌گرداند. آزمون: node tools/ketab-bidi-test.js */
(function (G) {
  var RUNS = [[0,"BN"],[9,"S"],[10,"B"],[11,"S"],[12,"WS"],[13,"B"],[14,"BN"],[28,"B"],[31,"S"],[32,"WS"],[33,"ON"],[35,"ET"],[38,"ON"],[43,"ES"],[44,"CS"],[45,"ES"],[46,"CS"],[48,"EN"],[58,"CS"],[59,"ON"],[65,"L"],[91,"ON"],[97,"L"],[123,"ON"],[127,"BN"],[133,"B"],[134,"BN"],[160,"CS"],[161,"ON"],[162,"ET"],[166,"ON"],[170,"L"],[171,"ON"],[173,"BN"],[174,"ON"],[176,"ET"],[178,"EN"],[180,"ON"],[181,"L"],[182,"ON"],[185,"EN"],[186,"L"],[187,"ON"],[192,"L"],[215,"ON"],[216,"L"],[247,"ON"],[248,"L"],[592,"?"],[768,"NSM"],[880,"?"],[1424,"ON"],[1425,"NSM"],[1470,"R"],[1471,"NSM"],[1472,"R"],[1473,"NSM"],[1475,"R"],[1476,"NSM"],[1478,"R"],[1479,"NSM"],[1480,"ON"],[1488,"R"],[1515,"ON"],[1519,"R"],[1525,"ON"],[1536,"AN"],[1542,"ON"],[1544,"AL"],[1545,"ET"],[1547,"AL"],[1548,"CS"],[1549,"AL"],[1550,"ON"],[1552,"NSM"],[1563,"AL"],[1611,"NSM"],[1632,"AN"],[1642,"ET"],[1643,"AN"],[1645,"AL"],[1648,"NSM"],[1649,"AL"],[1750,"NSM"],[1757,"AN"],[1758,"ON"],[1759,"NSM"],[1765,"AL"],[1767,"NSM"],[1769,"ON"],[1770,"NSM"],[1774,"AL"],[1776,"EN"],[1786,"AL"],[1806,"ON"],[1807,"AL"],[1809,"NSM"],[1810,"AL"],[1840,"NSM"],[1867,"ON"],[1869,"AL"],[1958,"NSM"],[1969,"AL"],[1970,"ON"],[1984,"R"],[2027,"NSM"],[2036,"R"],[2038,"ON"],[2042,"R"],[2043,"ON"],[2045,"NSM"],[2046,"R"],[2070,"NSM"],[2074,"R"],[2075,"NSM"],[2084,"R"],[2085,"NSM"],[2088,"R"],[2089,"NSM"],[2094,"ON"],[2096,"R"],[2111,"ON"],[2112,"R"],[2137,"NSM"],[2140,"ON"],[2142,"R"],[2143,"ON"],[2144,"AL"],[2155,"ON"],[2160,"AL"],[2191,"ON"],[2192,"AN"],[2194,"ON"],[2200,"NSM"],[2208,"AL"],[2250,"NSM"],[2274,"AN"],[2275,"NSM"],[2304,"?"],[8192,"WS"],[8203,"BN"],[8206,"L"],[8207,"R"],[8208,"ON"],[8232,"WS"],[8233,"B"],[8234,"LRE"],[8235,"RLE"],[8236,"PDF"],[8237,"LRO"],[8238,"RLO"],[8239,"CS"],[8240,"ET"],[8245,"ON"],[8260,"CS"],[8261,"ON"],[8287,"WS"],[8288,"BN"],[8293,"ON"],[8294,"LRI"],[8295,"RLI"],[8296,"FSI"],[8297,"PDI"],[8298,"BN"],[8304,"EN"],[8305,"L"],[8306,"ON"],[8308,"EN"],[8314,"ES"],[8316,"ON"],[8319,"L"],[8320,"EN"],[8330,"ES"],[8332,"ON"],[8336,"L"],[8349,"ON"],[8352,"ET"],[8385,"ON"],[8400,"NSM"],[8433,"ON"],[8450,"L"],[8451,"ON"],[8455,"L"],[8456,"ON"],[8458,"L"],[8468,"ON"],[8469,"L"],[8470,"ON"],[8473,"L"],[8478,"ON"],[8484,"L"],[8485,"ON"],[8486,"L"],[8487,"ON"],[8488,"L"],[8489,"ON"],[8490,"L"],[8494,"ET"],[8495,"L"],[8506,"ON"],[8508,"L"],[8512,"ON"],[8517,"L"],[8522,"ON"],[8526,"L"],[8528,"ON"],[8544,"L"],[8585,"ON"],[8722,"ES"],[8723,"ET"],[8724,"ON"],[9014,"L"],[9083,"ON"],[9109,"L"],[9110,"ON"],[9352,"EN"],[9372,"L"],[9450,"ON"],[9900,"L"],[9901,"ON"],[10240,"L"],[10496,"ON"],[11264,"?"],[12288,"WS"],[12289,"ON"],[12293,"L"],[12296,"ON"],[12321,"L"],[12330,"NSM"],[12334,"L"],[12336,"ON"],[12337,"L"],[12342,"ON"],[12344,"L"],[12349,"ON"],[12352,"?"],[64285,"R"],[64286,"NSM"],[64287,"R"],[64297,"ES"],[64298,"R"],[64311,"ON"],[64312,"R"],[64317,"ON"],[64318,"R"],[64319,"ON"],[64320,"R"],[64322,"ON"],[64323,"R"],[64325,"ON"],[64326,"R"],[64336,"AL"],[64451,"ON"],[64467,"AL"],[64830,"ON"],[64848,"AL"],[64912,"ON"],[64914,"AL"],[64968,"ON"],[65008,"AL"],[65021,"ON"],[65024,"?"],[65136,"AL"],[65141,"ON"],[65142,"AL"],[65277,"ON"],[65279,"BN"],[65280,"?"],[65280,"ON"],[65283,"ET"],[65286,"ON"],[65291,"ES"],[65292,"CS"],[65293,"ES"],[65294,"CS"],[65296,"EN"],[65306,"CS"],[65307,"ON"],[65313,"L"],[65339,"ON"],[65345,"L"],[65371,"ON"],[65382,"L"],[65471,"ON"],[65474,"L"],[65480,"ON"],[65482,"L"],[65488,"ON"],[65490,"L"],[65496,"ON"],[65498,"L"],[65501,"ON"],[65504,"ET"],[65506,"ON"],[65509,"ET"],[65511,"ON"],[65520,"?"]];
  var MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '\u00ab': '\u00bb', '\u00bb': '\u00ab', '\u2039': '\u203a', '\u203a': '\u2039' };
  var BRACKETS = { '(': ')', '[': ']', '{': '}' };
  function bc(cp){   /* رستهٔ bidi؛ بیرون از جدول = L */
    var lo = 0, hi = RUNS.length - 1, mid, c;
    if (cp < RUNS[0][0]) return 'L';
    while (lo < hi) { mid = (lo + hi + 1) >> 1; if (RUNS[mid][0] <= cp) lo = mid; else hi = mid - 1; }
    c = RUNS[lo][1]; return c === '?' ? 'L' : c;
  }
  function cls(ch){ return bc(ch.codePointAt(0)); }
  function runsOf(items, test){ var out = [], st = -1, k; for (k = 0; k < items.length; k++) { if (test(items[k], k)) { if (st < 0) st = k; } else if (st >= 0) { out.push([st, k]); st = -1; } } if (st >= 0) out.push([st, items.length]); return out; }
  function strong(x){ return (x === 'R' || x === 'EN' || x === 'AN') ? 'R' : (x === 'L' ? 'L' : null); }
  function asStrong(x){ return (x === 'R' || x === 'EN' || x === 'AN') ? 'R' : x; }
  function fill(t, a, b, v){ for (var k = a; k < b; k++) t[k] = v; }
  function bracketPairs(chars, t){
    var stack = [], pairs = [], k, d, ch, vals = ')]}';
    for (k = 0; k < chars.length; k++) {
      if (t[k] !== 'ON') continue; ch = chars[k];
      if (BRACKETS[ch] !== undefined) { if (stack.length < 63) stack.push([BRACKETS[ch], k]); }
      else if (vals.indexOf(ch) >= 0 && ch.length === 1) {
        for (d = stack.length - 1; d >= 0; d--) if (stack[d][0] === ch) { pairs.push([stack[d][1], k]); stack.length = d; break; }
      }
    }
    return pairs;
  }
  function levelsOf(chars, base){
    var n = chars.length, types = chars.map(cls), real = [], i, k, x, t, sos, emb, last, ch2, pairs, inside, dir, q, before, after, resolved, levels, rs;
    for (i = 0; i < n; i++) if (types[i] !== 'BN') real.push(i);
    t = real.map(function(r){ return types[r]; });
    sos = base % 2 ? 'R' : 'L'; emb = sos;
    for (k = 0; k < t.length; k++) if (t[k] === 'NSM') t[k] = k ? t[k - 1] : sos;               /* W1 */
    last = sos;
    for (k = 0; k < t.length; k++) { x = t[k]; if (x === 'R' || x === 'L' || x === 'AL') last = x; else if (x === 'EN' && last === 'AL') t[k] = 'AN'; }   /* W2 */
    for (k = 0; k < t.length; k++) if (t[k] === 'AL') t[k] = 'R';                                /* W3 */
    for (k = 1; k < t.length - 1; k++) {                                                          /* W4 */
      if (t[k] === 'ES' && t[k - 1] === 'EN' && t[k + 1] === 'EN') t[k] = 'EN';
      else if (t[k] === 'CS' && t[k - 1] === t[k + 1] && (t[k - 1] === 'EN' || t[k - 1] === 'AN')) t[k] = t[k - 1];
    }
    runsOf(t, function(v){ return v === 'ET'; }).forEach(function(r){                           /* W5 */
      if ((r[0] > 0 && t[r[0] - 1] === 'EN') || (r[1] < t.length && t[r[1]] === 'EN')) fill(t, r[0], r[1], 'EN');
    });
    for (k = 0; k < t.length; k++) if (t[k] === 'ES' || t[k] === 'ET' || t[k] === 'CS') t[k] = 'ON';   /* W6 */
    last = sos;
    for (k = 0; k < t.length; k++) { x = t[k]; if (x === 'R' || x === 'L') last = x; else if (x === 'EN' && last === 'L') t[k] = 'L'; }   /* W7 */
    ch2 = real.map(function(r){ return chars[r]; });                                              /* N0 */
    pairs = bracketPairs(ch2, t).sort(function(a, b){ return a[0] - b[0] || a[1] - b[1]; });
    pairs.forEach(function(p){
      inside = {}; var any = false;
      for (k = p[0] + 1; k < p[1]; k++) { x = strong(t[k]); if (x) { inside[x] = 1; any = true; } }
      if (!any) return;
      if (inside[emb]) dir = emb;
      else { dir = sos; for (q = p[0] - 1; q >= 0; q--) { x = strong(t[q]); if (x) { dir = x; break; } } }
      t[p[0]] = t[p[1]] = dir;
    });
    rs = runsOf(t, function(v){ return v === 'B' || v === 'S' || v === 'WS' || v === 'ON'; });  /* N1, N2 */
    rs.forEach(function(r){
      before = r[0] > 0 ? asStrong(t[r[0] - 1]) : sos; after = r[1] < t.length ? asStrong(t[r[1]]) : sos;
      fill(t, r[0], r[1], before === after ? before : emb);
    });
    resolved = t.map(function(v){ return base % 2 === 0 ? base + (v === 'R' ? 1 : (v === 'AN' || v === 'EN') ? 2 : 0) : base + ((v === 'L' || v === 'EN' || v === 'AN') ? 1 : 0); });   /* I1, I2 */
    levels = []; for (i = 0; i < n; i++) levels.push(base);
    real.forEach(function(r, j){ levels[r] = resolved[j]; });
    for (i = 0; i < n; i++) if (types[i] === 'BN') levels[i] = i ? levels[i - 1] : (i + 1 < n ? levels[i + 1] : base);
    i = n - 1; while (i >= 0 && (types[i] === 'WS' || types[i] === 'BN')) { levels[i] = base; i--; }   /* L1 */
    return levels;
  }
  function visualOrder(levels){   /* L2 */
    var order = [], i, mx = -1, mnOdd = 1e9, lv;
    for (i = 0; i < levels.length; i++) { order.push(i); if (levels[i] > mx) mx = levels[i]; if (levels[i] % 2 && levels[i] < mnOdd) mnOdd = levels[i]; }
    if (mnOdd === 1e9) return order;
    for (lv = mx; lv >= mnOdd; lv--) runsOf(order, function(ix){ return levels[ix] >= lv; }).forEach(function(r){
      var seg = order.slice(r[0], r[1]).reverse(), j; for (j = 0; j < seg.length; j++) order[r[0] + j] = seg[j];
    });
    return order;
  }
  function visualLabel(text, base){
    var chars = Array.from(text), lv = levelsOf(chars, base === undefined ? 1 : base);
    return visualOrder(lv).map(function(i){ return (lv[i] % 2 && MIRROR[chars[i]] !== undefined) ? MIRROR[chars[i]] : chars[i]; }).join('');
  }
  function mir(c){ return MIRROR[c] !== undefined ? MIRROR[c] : c; }
  function openBr(s){ var n = 0, a = Array.from(s), k; for (k = 0; k < a.length; k++) { if (a[k] === '(' || a[k] === '[' || a[k] === '{') n++; else if (a[k] === ')' || a[k] === ']' || a[k] === '}') n--; } return n; }
  function reverseRuns(visual){
    var rev = Array.from(visual).reverse().map(mir), lv = levelsOf(rev, 1), out = [], i = 0, j, k;
    while (i < rev.length) {
      if (lv[i] % 2 === 0) { j = i; while (j < rev.length && lv[j] % 2 === 0) j++; for (k = j - 1; k >= i; k--) out.push(mir(rev[k])); i = j; }
      else { out.push(rev[i]); i++; }
    }
    return out.join('');
  }
  function islands(visual, digitsJoin){
    var v = Array.from(visual), n = v.length, kinds = v.map(function(c){ var b = cls(c); if (b === 'L' || (digitsJoin && (b === 'EN' || b === 'AN'))) return 'ltr'; if (b === 'R' || b === 'AL') return 'rtl'; return (b === 'EN' || b === 'AN') ? 'digit' : 'neutral'; }), tokens = [], i = 0, j, last, k;
    while (i < n) {
      if (kinds[i] === 'ltr' || kinds[i] === 'digit') {
        k = kinds[i]; j = i; last = i;
        while (j < n && kinds[j] !== 'rtl' && !((kinds[j] === 'ltr' || kinds[j] === 'digit') && kinds[j] !== k)) { if (kinds[j] === k) last = j; j++; }
        while (last + 1 < n && (v[last + 1] === ')' || v[last + 1] === ']' || v[last + 1] === '}') && openBr(v.slice(i, last + 1).join('')) > 0) last++;
        tokens.push(v.slice(i, last + 1).join('')); i = last + 1;
      } else { tokens.push(mir(v[i])); i++; }
    }
    return tokens.reverse().join('');
  }
  function hasRtl(s){ var a = Array.from(s), k, b; for (k = 0; k < a.length; k++) { b = cls(a[k]); if (b === 'R' || b === 'AL') return true; } return false; }
  function kbLogical(visual){
    var cands, bi, ci, bases = [1, 0];
    if (!hasRtl(visual)) return visual;
    cands = [islands(visual, true), reverseRuns(visual), islands(visual, false)];
    for (bi = 0; bi < 2; bi++) for (ci = 0; ci < 3; ci++) if (visualLabel(cands[ci], bases[bi]) === visual) return cands[ci];
    return cands[0];
  }
  var API = { kbLogical: kbLogical, visualLabel: visualLabel, levelsOf: levelsOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else { G.kbLogical = kbLogical; G.kbVisualLabel = visualLabel; }
})(typeof self !== 'undefined' ? self : this);
