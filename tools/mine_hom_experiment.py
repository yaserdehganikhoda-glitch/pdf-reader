#!/usr/bin/env python3
# NET-04 (draft, desktop-only): قرینه‌های بافتی هم‌نویسه‌ها را از HomoRich (MIT) استخراج و با ماژول homApply خود پروژه ارزیابی می‌کند.
# آموزش: ردیف‌های Source != human ؛ آزمون: ردیف‌های Source == human (توزیع متفاوت ⇒ سنجش تعمیم).
# پیش‌نیاز: ابتدا hom_eval.py را با همان OUT اجرا کنید (hom.js را می‌سازد). نتیجهٔ این آزمایش: افزودن خودکار قرینه پذیرفتنی نیست (گزارش NET-04).
# خروجی: hom-pack-draft.txt (خطوط قالب HOM_SRC، فقط افزودن قرینه به حس‌های موجود) + اعداد پیش/پس. چیزی در پروژه تغییر نمی‌کند.
import re, json, subprocess, collections, sys, os
import pyarrow.parquet as pq

HTML = sys.argv[1] if len(sys.argv) > 1 else "index.html"
DATA = sys.argv[2] if len(sys.argv) > 2 else "."          # پوشهٔ p01..p03.parquet
OUT = sys.argv[3] if len(sys.argv) > 3 else "."
MINC = int(os.environ.get("MINC", 8)); PREC = float(os.environ.get("PREC", 0.97)); CAP = int(os.environ.get("CAP", 30))   # حداقل شمار، دقت لازم، سقف قرینه برای هر حس و هر سو
XSRC = int(os.environ.get("XSRC", 0)); MING = int(os.environ.get("MING", 3)); PRECH = float(os.environ.get("PRECH", 0.98))   # XSRC=2: تأیید قرینه با نیمهٔ «توسعه» ردیف‌های انسانی؛ آزمون روی نیمهٔ دیگر      # XSRC=1: قرینه باید در هر دو گروه منبع (LLM و جملات طبیعی) جداگانه هم دقیق باشد
GRP = lambda src: "gpt" if src in ("GPT-4o", "GPTInformal") else "nat"
D = re.compile(r"[\u064B-\u065F\u0670\u200c]")
norm = lambda w: D.sub("", w).replace("\u06C0", "\u0647")
LET = {'ا':'A','آ':'A','ب':'b','پ':'p','ت':'t','ث':'s','ج':'j','چ':'C','ح':'h','خ':'x','د':'d','ذ':'z','ر':'r','ز':'z','ژ':'Z','س':'s','ش':'S','ص':'s','ض':'z','ط':'t','ظ':'z','ع':'?','غ':'q','ف':'f','ق':'q','ک':'k','گ':'g','ل':'l','م':'m','ن':'n','ه':'h'}

def conv(v):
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

rows = []
for p in ("01", "02", "03"):
    rows += pq.read_table(os.path.join(DATA, f"p{p}.parquet"), columns=['Grapheme', 'Homograph Grapheme', 'Homograph Phoneme', 'Source']).to_pylist()
truth = collections.defaultdict(collections.Counter)
for r in rows:
    if r['Homograph Grapheme']: truth[r['Homograph Grapheme']][r['Homograph Phoneme']] += 1

h = open(HTML, encoding="utf8").read().splitlines()
a = next(i for i, l in enumerate(h) if l.strip().startswith("var HOM_SRC = ["))
b = next(i for i in range(a, len(h)) if h[i].strip() == "];")
SEG = re.compile(r"^\s*(\S+?)(\*)?((?:#[pr])*)\s*(?:L\[([^\]]*)\])?\s*(?:R\[([^\]]*)\])?\s*$")
ents = {}                                                    # کلمه ← [ {v, def, flags, L[], R[]} ]
order = []
for l in h[a+1:b]:
    m = re.match(r"\s*'([^:']+):(.*)'\s*,?\s*$", l)
    if not m: continue
    key = norm(m.group(1)); order.append(key); lst = []
    for sp in m.group(2).split("|"):
        mm = SEG.match(sp)
        if mm: lst.append({"v": mm.group(1), "def": bool(mm.group(2)), "fl": mm.group(3), "L": (mm.group(4) or "").split(), "R": (mm.group(5) or "").split()})
    ents[key] = lst
mapping = {}                                                 # (کلمه، واج) ← v
for k, lst in ents.items():
    for s in lst:
        p = conv(s["v"])
        if k in truth and p in truth[k]: mapping[(k, p)] = s

def window(tokens, i):
    cl = lambda t: norm(re.sub(r"^[^\w\u200c]+|[^\w\u200c]+$", "", t))
    L = [cl(t) for t in tokens[max(0, i-3):i]]; R = [cl(t) for t in tokens[i+1:i+4]]
    ok = lambda c: len(c) >= 2 and not c.isdigit()
    return {c for c in L if ok(c)}, {c for c in R if ok(c)}

def occurrences(sent, w):
    toks = sent.split(' ')
    idx = [i for i, t in enumerate(toks) if norm(re.sub(r"^[^\w\u200c]+|[^\w\u200c]+$", "", t)) == w]
    return toks, idx

cnt = {w: {"L": collections.defaultdict(collections.Counter), "R": collections.defaultdict(collections.Counter), "totL": collections.Counter(), "totR": collections.Counter(), "g": collections.Counter(), "gt": collections.Counter(), "h": collections.Counter(), "ht": collections.Counter()} for w in ents if w in truth}
for ri, r in enumerate(rows):
    w = r['Homograph Grapheme']
    if w not in cnt: continue
    hum = r['Source'] == 'human'
    if hum and not (XSRC == 2 and ri % 2 == 0): continue
    ph = r['Homograph Phoneme']
    if (w, ph) not in mapping: continue
    toks, idx = occurrences(r['Grapheme'], w)
    if len(idx) != 1: continue
    L, R = window(toks, idx[0])
    if hum:
        for c in L: cnt[w]["h"][("L", ph, c)] += 1; cnt[w]["ht"][("L", c)] += 1
        for c in R: cnt[w]["h"][("R", ph, c)] += 1; cnt[w]["ht"][("R", c)] += 1
        continue
    g = GRP(r['Source'])
    for c in L: cnt[w]["L"][ph][c] += 1; cnt[w]["totL"][c] += 1; cnt[w]["g"][("L", ph, c, g)] += 1; cnt[w]["gt"][("L", c, g)] += 1
    for c in R: cnt[w]["R"][ph][c] += 1; cnt[w]["totR"][c] += 1; cnt[w]["g"][("R", ph, c, g)] += 1; cnt[w]["gt"][("R", c, g)] += 1

added = collections.Counter()
for w, C in cnt.items():
    for ph in list(C["L"].keys() | C["R"].keys()):
        if (w, ph) not in mapping: continue
        s = mapping[(w, ph)]
        for side, key, tot in (("L", "L", "totL"), ("R", "R", "totR")):
            have = set(norm(x) for x in s[side])
            def okx(c):
                if XSRC == 2:
                    nh = C["h"][(side, ph, c)]; th = C["ht"][(side, c)]
                    return nh >= MING and nh / max(th, 1) >= PRECH
                if not XSRC: return True
                for g in ("gpt", "nat"):
                    ng = C["g"][(side, ph, c, g)]; tg = C["gt"][(side, c, g)]
                    if ng < MING or ng / max(tg, 1) < PREC: return False
                return True
            picks = [(n, c) for c, n in C[key][ph].items() if n >= MINC and n / C[tot][c] >= PREC and c not in have and c != w and okx(c)]
            picks.sort(reverse=True)
            for n, c in picks[:CAP]: s[side].append(c); added[w] += 1

def fmt(key):
    parts = []
    for s in ents[key]:
        t = s["v"] + ("*" if s["def"] else "") + s["fl"]
        if s["L"]: t += " L[" + " ".join(s["L"]) + "]"
        if s["R"]: t += " R[" + " ".join(s["R"]) + "]"
        parts.append(t)
    return "    '" + key + ":" + "|".join(parts) + "'"
src_aug = []
for k in order: src_aug.append(fmt(k).strip().strip("'"))
with open(os.path.join(OUT, "hom-pack-draft.txt"), "w", encoding="utf8") as f:
    f.write("\n".join(src_aug) + "\n")
json.dump(src_aug, open(os.path.join(OUT, "aug.json"), "w", encoding="utf8"), ensure_ascii=False)
print("cues added:", sum(added.values()), "in", len(added), "words")

# ---- ارزیابی روی ردیف‌های انسانی با خود ماژول (Node)؛ hom.js باید کنار خروجی باشد
test = [(i, r) for i, r in enumerate(rows) if r['Source'] == 'human' and r['Homograph Grapheme'] in ents and r['Homograph Grapheme'] in truth and (XSRC != 2 or i % 2 == 1)]
with open(os.path.join(OUT, "in.jsonl"), "w", encoding="utf8") as f:
    for i, r in test: f.write(json.dumps({"i": i, "s": r['Grapheme'], "w": r['Homograph Grapheme']}, ensure_ascii=False) + "\n")
def run(aug):
    env = dict(os.environ, HOM_DIR=OUT); env.pop("AUG", None)
    if aug: env["AUG"] = os.path.join(OUT, "aug.json")
    subprocess.run(["node", os.path.join(OUT, "hom.js")], check=True, env=env)
    out = [json.loads(l) for l in open(os.path.join(OUT, "out.jsonl"), encoding="utf8")]
    n = nd = ok = 0; per = collections.defaultdict(lambda: [0, 0, 0])
    for o in out:
        if o.get('skip'): continue
        r = rows[o['i']]; w = r['Homograph Grapheme']; n += 1; per[w][0] += 1
        if o['nd'] and o['v'] is not None:
            nd += 1; per[w][1] += 1
            if conv(o['v']) == r['Homograph Phoneme']: ok += 1; per[w][2] += 1
    return n, nd, ok, per
b0 = run(False); b1 = run(True)
print("HUMAN test rows:", b0[0])
for name, b in (("existing", b0), ("with mined cues", b1)):
    print(f"  {name}: cue-decisions {b[1]} ({100*b[1]/b[0]:.1f}% of rows), precision {100*b[2]/max(b[1],1):.1f}%")
if os.environ.get("QUIET"): sys.exit(0)
print("per word (existing -> mined): coverage% / precision%")
for w in sorted(b0[3], key=lambda w: -(b1[3][w][1] - b0[3][w][1]))[:25]:
    e, m = b0[3][w], b1[3][w]
    print(f"  {w}: {100*e[1]/e[0]:.0f}%/{100*e[2]/max(e[1],1):.0f}%  ->  {100*m[1]/m[0]:.0f}%/{100*m[2]/max(m[1],1):.0f}%  (+{added[w]} cues)")
