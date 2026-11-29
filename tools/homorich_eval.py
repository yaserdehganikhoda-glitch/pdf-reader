#!/usr/bin/env python3
"""N04 (HomoRich، MIT): فقط روی دسکتاپ/CI؛ هیچ‌چیز به گوشی نمی‌رسد.
۱) ردیف‌های Source=human را برمی‌دارد، تلفظ لاتین را با جدول دستی PH به شکل اعرابی HOM_SRC نگاشت می‌کند؛
۲) homApply را روی جمله‌ها اجرا می‌کند و «درست/غلط/ممتنع» می‌شمارد؛
۳) خروجی: golden-hom-human.json (نامزد مجموعهٔ طلایی، قالب hom مثل golden-fa.json؛ فقط پس از مرور کاربر وارد golden-fa.json شود)
   و hom-eval-report.json (آمار هر واژه + نامزدهای نشانهٔ بافتی «فقط پیشنهاد»).
استفاده: python3 homorich_eval.py <پوشهٔ part_0N.parquet> <index.html> [خروجی=.]   (pip: pandas pyarrow)"""
import sys, os, re, json, glob, subprocess, tempfile, collections
import pandas as pd
D, HTML = sys.argv[1], sys.argv[2]; OUT = sys.argv[3] if len(sys.argv) > 3 else '.'
# نگاشت واج ← شکل اعرابی HOM_SRC؛ None = حس خارج از جدول ما (انتظار: «بدون تغییر»)
PH = {
 'گل': {'gol': 'گُل', 'gel': 'گِل'}, 'مهر': {'mohr': 'مُهر', 'mehr': 'مِهر'},
 'کرد': {'kord': 'کُرد', 'kard': None}, 'مرد': {'mard': 'مَرد', 'mord': 'مُرد'},
 'پر': {'por': 'پُر', 'par': 'پَر'}, 'گرد': {'gard': 'گَرد', 'gerd': 'گِرد'},
 'علم': {'?elm': 'عِلم', '?alam': 'عَلَم'}, 'ترک': {'tork': 'تُرک', 'tark': 'تَرک', 'tarak': 'تَرَک'},
 'شکر': {'Sokr': 'شُکر', 'Sekar': 'شِکَر', 'Sakar': None, 'Sakkar': None},
 'کشت': {'keSt': 'کِشت', 'koSt': 'کُشت'}, 'کرم': {'kerm': 'کِرم', 'karam': 'کَرَم', 'kerem': 'کِرِم', 'korom': None},
 'سیر': {'seyr': 'سَیر', 'sir': None}, 'ده': {'deh': 'دِه', 'dah': None},
 'نقل': {'naql': 'نَقل', 'noql': 'نُقل'}, 'مثل': {'masal': 'مَثَل', 'mesle': 'مِثل'},
 'نفس': {'nafas': 'نَفَس', 'nafs': 'نَفس'}, 'خرد': {'xerad': 'خِرَد', 'xord': 'خُرد', 'xarad': None, 'xorad': None},
 'حسن': {'hasan': 'حَسَن', 'hosn': 'حُسن'}, 'بنا': {'bannA': 'بَنّا', 'banA': 'بِنا'},
 'دم': {'dom': 'دُم', 'dam': 'دَم'}, 'قسم': {'qasam': 'قَسَم', 'qesm': None},
 'جرم': {'jorm': 'جُرم', 'jerm': 'جِرم'}, 'کشتی': {'keSti': 'کِشتی', 'koSti': 'کُشتی', 'kaSti': None},
}
HR = re.compile(r'[\u064B-\u065F\u0670\u200c]')
norm = lambda w: HR.sub('', w).replace('\u06C0', '\u0647')
strip = lambda w: re.sub(r'^[^\w\u200c]+|[^\w\u200c]+$', '', w)
df = pd.concat([pd.read_parquet(f) for f in sorted(glob.glob(os.path.join(D, 'part_0*.parquet')))], ignore_index=True)
df = df[(df['Source'] == 'human') & df['Homograph Grapheme'].isin(PH)]
rows = []
for r in df.itertuples(index=False):
    w, ph = r[2], r[3]; s = r[0].strip()
    if ph not in PH[w]: continue
    if sum(1 for t in s.split() if norm(strip(t)) == w) != 1: continue   # تکرار واژه = ابهام در برچسب
    rows.append((w, ph, PH[w][ph], s))
tmp = tempfile.mkdtemp(); fi, fo = os.path.join(tmp, 'i.json'), os.path.join(tmp, 'o.json')
json.dump([x[3] for x in rows], open(fi, 'w'), ensure_ascii=False)
subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hom-eval.js'), HTML, fi, fo], check=True)
outs = json.load(open(fo))
st = collections.defaultdict(lambda: collections.Counter()); gold = []; per = collections.defaultdict(list)
for (w, ph, exp, s), o in zip(rows, outs):
    tok = next((t for t in o.split() if norm(strip(t)) == w), '')
    got = strip(tok); plain = (got == w)
    if exp is None: k = 'ok_abstain' if plain else 'false_alarm'
    elif got == exp: k = 'ok'
    elif plain: k = 'abstain'
    else: k = 'wrong'
    st[w][k] += 1
    if exp is not None: per[(w, exp)].append(s)
# نامزد طلایی: حداکثر ۶ جملهٔ human برای هر حس (ترتیب ثابت = بازتولیدپذیر)
for (w, exp), ss in sorted(per.items()):
    for s in sorted(ss, key=lambda x: (len(x), x))[:6]: gold.append({'s': s, 'w': w, 'e': exp})
# نامزد نشانهٔ بافتی (پیشنهاد): واژهٔ چپ/راست ≥۸ بار با خلوص ≥۹۵٪ برای یک حس
cue = collections.defaultdict(lambda: collections.defaultdict(collections.Counter))
for (w, ph, exp, s) in rows:
    if exp is None: continue
    t = [strip(x) for x in s.split()]; i = next(j for j, x in enumerate(t) if norm(x) == w)
    if i > 0: cue[w]['L'][(t[i-1], exp)] += 1
    if i + 1 < len(t): cue[w]['R'][(t[i+1], exp)] += 1
sug = {}
for w, d in cue.items():
    for side in ('L', 'R'):
        byw = collections.defaultdict(collections.Counter)
        for (x, e), n in d[side].items(): byw[x][e] += n
        for x, c in byw.items():
            tot = sum(c.values()); e, n = c.most_common(1)[0]
            if tot >= 8 and n / tot >= 0.95: sug.setdefault(w, []).append({'side': side, 'word': x, 'sense': e, 'n': tot})
tot = collections.Counter()
for w in st: tot.update(st[w])
rep = {'rows': len(rows), 'total': dict(tot), 'per_word': {w: dict(c) for w, c in st.items()}, 'cue_suggestions_only': sug}
os.makedirs(OUT, exist_ok=True)
json.dump({'version': 1, 'note': 'N04: نامزد؛ برچسب‌ها از HomoRich (MIT، Source=human) با نگاشت دستی PH؛ پیش از ورود به golden-fa.json مرور شود', 'hom': gold},
          open(os.path.join(OUT, 'golden-hom-human.json'), 'w'), ensure_ascii=False, indent=1)
json.dump(rep, open(os.path.join(OUT, 'hom-eval-report.json'), 'w'), ensure_ascii=False, indent=1)
print(json.dumps(rep['total'], ensure_ascii=False)); print('gold', len(gold))
