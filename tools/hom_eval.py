#!/usr/bin/env python3
# NET-04 (ابزار دسکتاپ، فقط آزمون): دقت و پوشش ماژول هم‌نویسهٔ index.html (HOM_SRC/homApply) را روی ردیف‌های «انسانی» HomoRich می‌سنجد.
# چیزی در پروژه تغییر نمی‌کند و روی گوشی اجرا نمی‌شود.
# پیش‌نیاز: python3 + pyarrow، node؛ و سه فایل part_01..03.parquet از github.com/MahtaFetrat/HomoRich-G2P-Persian (مجوز MIT) → DATA_DIR/p01.parquet ...
# اجرا: python3 hom_eval.py index.html DATA_DIR [OUT_DIR] [--aug lines.json]
#   --aug : آرایهٔ JSON از خطوط قالب HOM_SRC برای سنجش پیش از پذیرش (مثلاً قرینه‌های تازهٔ دست‌چین).
import re, json, subprocess, collections, sys, os
import pyarrow.parquet as pq

args = [a for a in sys.argv[1:] if not a.startswith("--")]
aug = sys.argv[sys.argv.index("--aug") + 1] if "--aug" in sys.argv else None
if aug and aug in args: args.remove(aug)
HTML, DATA = args[0], args[1]
OUT = args[2] if len(args) > 2 else "hom_eval_out"
os.makedirs(OUT, exist_ok=True)

h = open(HTML, encoding="utf8").read().splitlines()
a = next(i for i, l in enumerate(h) if l.strip().startswith("var HOM_SRC = ["))
b = next(i for i, l in enumerate(h) if l.strip().startswith("function homApply(t){"))
e = next(i for i in range(b, len(h)) if h[i].startswith("  }"))
code = "\n".join(h[a:e+1])
old = "var p = P[i], sel = homPick(p.ent, W, B, i, p.suf);"
assert code.count(old) == 1, "ساختار homApply تغییر کرده؛ ابزار باید به‌روز شود"
code = code.replace(old, "var p = P[i], b0 = __bumped, sel = homPick(p.ent, W, B, i, p.suf); SEL[i] = sel; ND[i] = __bumped > b0;")
js = """var LEX_SRC='';var __bumped=0;function bump(k){if(k==='hom')__bumped++;}var SEL=[],ND=[];
""" + code + """
const fs=require('fs');const D=process.env.HOM_DIR;
const lines=fs.readFileSync(D+'/in.jsonl','utf8').split('\\n').filter(Boolean);const out=[];
if(process.env.AUG)HOM_SRC=JSON.parse(fs.readFileSync(process.env.AUG,'utf8'));
if(!HOM)homInit();
for(const ln of lines){const r=JSON.parse(ln);const ws=r.s.split(' ');let idx=[];
 for(let i=0;i<ws.length;i++){const m=HOM_TK.exec(ws[i]);if(m&&homNorm(m[2])===r.w)idx.push(i);}
 if(idx.length!==1){out.push({i:r.i,skip:idx.length?'multi':'none'});continue;}
 SEL=[];ND=[];homApply(r.s);const s=SEL[idx[0]];out.push({i:r.i,v:s?s.v:null,nd:!!ND[idx[0]]});}
fs.writeFileSync(D+'/out.jsonl',out.map(x=>JSON.stringify(x)).join('\\n'));
"""
open(os.path.join(OUT, "hom.js"), "w", encoding="utf8").write(js)

D = re.compile(r"[\u064B-\u065F\u0670\u200c]")
LET = {'ا':'A','آ':'A','ب':'b','پ':'p','ت':'t','ث':'s','ج':'j','چ':'C','ح':'h','خ':'x','د':'d','ذ':'z','ر':'r','ز':'z','ژ':'Z','س':'s','ش':'S','ص':'s','ض':'z','ط':'t','ظ':'z','ع':'?','غ':'q','ف':'f','ق':'q','ک':'k','گ':'g','ل':'l','م':'m','ن':'n','ه':'h'}
def conv(v):                                                   # تبدیل ساده «واژهٔ اعرابی» به نشانه‌گذاری واجی HomoRich
    o, c = [], list(v)
    for i, ch in enumerate(c):
        pv = c[i-1] if i else ""
        if ch == "َ": o.append("a")
        elif ch == "ِ": o.append("e")
        elif ch == "ُ": o.append("o")
        elif ch == "ّ": o.append(o[-1] if o else "")
        elif ch == "ی": o.append("y" if pv == "َ" else "i")
        elif ch == "و": o.append("v" if pv == "َ" else "u")
        elif ch in LET: o.append(LET[ch])
    return "".join(o)

senses = {}
if aug:                                                         # خطوط JSON: «کلمه:حس1|حس2…» بدون نقل‌قول
    for l in json.load(open(aug, encoding="utf8")):
        m = re.match(r"([^:]+):(.*)$", l)
        if m: senses[D.sub("", m.group(1))] = [re.sub(r"[*#pr]+$", "", sp.strip().split()[0]) for sp in m.group(2).split("|") if sp.strip()]
else:
    for l in h[a+1:next(i for i in range(a, len(h)) if h[i].strip() == "];")]:
        m = re.match(r"\s*'([^:']+):(.*)'\s*,?\s*$", l)
        if m: senses[D.sub("", m.group(1))] = [re.sub(r"[*#pr]+$", "", sp.strip().split()[0]) for sp in m.group(2).split("|") if sp.strip()]

rows = []
for p in ("01", "02", "03"):
    rows += pq.read_table(os.path.join(DATA, f"p{p}.parquet"), columns=['Grapheme', 'Homograph Grapheme', 'Homograph Phoneme', 'Source']).to_pylist()
truth = collections.defaultdict(collections.Counter)
for r in rows:
    if r['Homograph Grapheme']: truth[r['Homograph Grapheme']][r['Homograph Phoneme']] += 1
test = [(i, r) for i, r in enumerate(rows) if r['Source'] == 'human' and r['Homograph Grapheme'] in senses and r['Homograph Grapheme'] in truth]
with open(os.path.join(OUT, "in.jsonl"), "w", encoding="utf8") as f:
    for i, r in test: f.write(json.dumps({"i": i, "s": r['Grapheme'], "w": r['Homograph Grapheme']}, ensure_ascii=False) + "\n")
env = dict(os.environ, HOM_DIR=OUT); env.pop("AUG", None)
if aug: env["AUG"] = aug
subprocess.run(["node", os.path.join(OUT, "hom.js")], check=True, env=env)
out = [json.loads(l) for l in open(os.path.join(OUT, "out.jsonl"), encoding="utf8")]

W = collections.defaultdict(lambda: {"n": 0, "nd": 0, "ok": 0, "unl": 0, "conf": collections.Counter()})
for o in out:
    if o.get('skip'): continue
    r = rows[o['i']]; w = r['Homograph Grapheme']; S = W[w]; S['n'] += 1
    if o['nd'] and o['v'] is not None:
        S['nd'] += 1; p = conv(o['v']); t = r['Homograph Phoneme']
        if p not in truth[w]: S['unl'] += 1                    # حسّی که مجموعه هرگز برچسب نمی‌زند (تفاوت قرارداد/مبدل): از دقت کنار گذاشته می‌شود
        elif p == t: S['ok'] += 1
        else: S['conf'][(o['v'], p, t)] += 1
n = sum(S['n'] for S in W.values()); nd = sum(S['nd'] for S in W.values()); ok = sum(S['ok'] for S in W.values()); unl = sum(S['unl'] for S in W.values())
print(f"ردیف‌های انسانی: {n} | تصمیم‌های مبتنی بر قرینه: {nd} ({100*nd/max(n,1):.1f}% ردیف‌ها)")
print(f"دقت (همهٔ تصمیم‌ها): {100*ok/max(nd,1):.1f}% | دقت (بدون {unl} تصمیم با حس بی‌برچسب): {100*ok/max(nd-unl,1):.1f}% روی {nd-unl} تصمیم")
print("واژه | ردیف | تصمیم | دقت% | بی‌برچسب | شایع‌ترین خطا (حس پروژه، واج پروژه، واج درست)")
for w, S in sorted(W.items(), key=lambda kv: (100*kv[1]['ok']/max(kv[1]['nd']-kv[1]['unl'], 1))):
    if S['nd'] < 10: continue
    pr = 100*S['ok']/max(S['nd']-S['unl'], 1)
    print(f"  {w} | {S['n']} | {S['nd']} | {pr:.0f} | {S['unl']} | {S['conf'].most_common(1)[0] if S['conf'] else '-'}")
json.dump({w: {k: v for k, v in S.items() if k != 'conf'} for w, S in W.items()}, open(os.path.join(OUT, "per_word.json"), "w", encoding="utf8"), ensure_ascii=False, indent=1)
