#!/usr/bin/env python3
# gj_build_dict.py — ساخت واژه‌نامهٔ شعر از آمار گنجور (دسکتاپ؛ خروجی فقط داده)
# استفاده: gj_build_dict.py STATS_DIR OUT_DIR [--pbase pbase.txt --pds pds.txt]
import sys, os, gzip, pickle, glob, json, re, collections, hashlib, argparse

# منابع نثر / عربی‌سنگین / گویشی: واژگان‌شان معیار تلفظ شعر معیار نیست
EXCLUDE = {'meybodi', 'hojviri', 'osmani', 'eynolghozat', 'pazevari', 'babataher', 'varavini'}
CAP = 15          # سقف سهم هر شاعر برای هر شکل
MIN_N = 4         # حداقل شمارش سقف‌خورده
MIN_POETS = 4     # حداقل تعداد شاعر مستقل
MIN_SHARE = 0.90  # سهم شکل غالب
MIN_RLOC_SH = 0.50
MIN_RLOC = 0.50   # نسبت اعرابی‌شده به کل در شاعرانی که آن واژه را اعراب‌گذاشته‌اند
ARQ_MAX = 0.15   # سهم مجاز شکل‌های شبیه نقل‌قول عربی
DIA_RE = re.compile('[\u064B-\u0652\u0670\u0654]')


def load(stats_dir):
    out = []
    for f in sorted(glob.glob(os.path.join(stats_dir, '*.pkl.gz'))):
        s = pickle.load(gzip.open(f))
        if s['slug'] in EXCLUDE:
            continue
        out.append(s)
    return out


VOW = '\u064E\u064F\u0650\u0652\u064B\u064C\u064D'   # َ ُ ِ ْ (+تنوین برای کامل بودن)


def parse_form(form):
    """-> list[(letter, vowel|'', shadda:bool)] هم‌تراز با حروف پایه"""
    pos = []
    for ch in form:
        if '\u064B' <= ch <= '\u0652' or ch == '\u0670':
            if not pos:
                continue
            l, v, sh = pos[-1]
            if ch == '\u0651':
                pos[-1] = (l, v, True)
            else:
                pos[-1] = (l, ch, sh)
        else:
            pos.append((ch, '', False))
    return pos


def aggregate(poets):
    """A[base] = {'pv':{i:{vowel:[capped,poets]}}, 'ps':{i:[sh_capped,sh_poets,noSh_capped]}, 'dia','plain_loc','n'}"""
    A = {}
    for s in poets:
        for base, fm in s['forms'].items():
            if len(base) < 2:
                continue
            a = A.setdefault(base, {'pv': {}, 'ps': {}, 'dia': 0, 'plain_loc': 0, 'n': 0, 'raw_pv': {}, 'raw_ps': {}, 'arq': 0})
            seenv, seens = set(), set()
            for form, n in fm.items():
                c = min(n, CAP)
                pos = parse_form(form)
                if len(pos) != len(base):
                    continue
                a['dia'] += n; a['n'] += c
                nv = sum(1 for _, v, _ in pos if v)
                if (nv >= 3 and nv / len(pos) >= 0.7) or any(v == '\u0652' for _, v, _ in pos) or pos[-1][1]:
                    a['arq'] += c      # شکل نقل‌قول عربی: اعراب کامل، سکون یا اعرابِ حرف آخر
                for i, (l, v, sh) in enumerate(pos):
                    if v:
                        e = a['pv'].setdefault(i, {}).setdefault(v, [0, 0]); e[0] += c
                        a['raw_pv'].setdefault(i, {}).setdefault(v, 0); a['raw_pv'][i][v] += n
                        if (i, v) not in seenv: e[1] += 1; seenv.add((i, v))
                    e2 = a['ps'].setdefault(i, [0, 0, 0])
                    if sh:
                        e2[0] += c; a['raw_ps'][i] = a['raw_ps'].get(i, 0) + n
                        if i not in seens: e2[1] += 1; seens.add(i)
                    elif v:
                        e2[2] += c
            a['plain_loc'] += s['plain'].get(base, 0)
    return A


def arab_like(base, form):
    """واژه‌های عربیِ محض (حروف تعریف، ضمیر و اعراب‌گذاری عربی) واردِ واژه‌نامه نمی‌شوند"""
    if re.search('[\u0625\u0623]', base):
        return True
    if base.startswith('\u0627\u0644') and len(base) > 3 and re.search('[\u064E\u064F\u0650]', form):
        return True
    return base in ARAB_STOP


ARAB_STOP = {'فی', 'عن', 'هو', 'ثم', 'علی', 'الی', 'ذی', 'ذو', 'لله', 'بالله', 'اللهم', 'الحمدلله',
             'فما', 'وما', 'فلا', 'کانوا', 'لنا', 'ذا', 'کما', 'للناس', 'آمنا', 'انها', 'عما', 'مما', 'کلوا',
             'یوحی', 'راجعون', 'آمنوا', 'اتقوا', 'اذکروا', 'من‌بعد', 'ربی', 'انی', 'عنی', 'کنا', 'عسی', 'جری'}


def select(A):
    """-> (main{base:form}, ev{base:info}, homo{base:desc})"""
    main, ev, homo = {}, {}, {}
    for base, a in A.items():
        if a['arq'] >= ARQ_MAX * max(1, a['n']):
            continue
        den = a['dia'] + a['plain_loc']
        marks = {}      # i -> (vowel, shadda)
        why = []
        amb = []
        for i in range(len(base)):
            v = sh = ''
            pv = a['pv'].get(i)
            if pv:
                tot = sum(x[0] for x in pv.values())
                bv, (bc, bp) = max(pv.items(), key=lambda kv: kv[1][0])
                rl = a['raw_pv'][i][bv] / max(1, den)
                if bc >= MIN_N and bp >= MIN_POETS:
                    if bc / tot >= MIN_SHARE and rl >= MIN_RLOC:
                        v = bv
                    elif bc / tot < MIN_SHARE and tot - bc >= 3:
                        amb.append((i, ' '.join('%s:%d' % (k, x[0]) for k, x in pv.items())))
            ps = a['ps'].get(i)
            if ps and ps[0] >= MIN_N and ps[1] >= MIN_POETS:
                rs = a['raw_ps'][i] / max(1, den)
                if ps[0] / max(1, ps[0] + ps[2]) >= MIN_SHARE and rs >= MIN_RLOC_SH:
                    sh = '\u0651'
            if v or sh:
                marks[i] = (v, sh)
        if marks:
            out = []
            for i, ch in enumerate(base):
                v, sh = marks.get(i, ('', ''))
                out.append(ch + v + sh)
            form = ''.join(out)
            if arab_like(base, form):
                continue
            if len(base) == 2 and not any(sh for _, _, sh in parse_form(form)):
                continue   # واژهٔ دوحرفی فقط با اعراب: پرخطر (هم‌نگاره‌ها)؛ فقط تشدید پذیرفته می‌شود
            main[base] = form
            ev[base] = {'tier': 'A', 'form': form, 'n': a['n'], 'marks': len(marks), 'amb': amb}
        elif amb:
            homo[base] = amb
            ev[base] = {'tier': 'H', 'form': '', 'n': a['n'], 'marks': 0, 'amb': amb}
    return main, ev, homo


def evaluate(poets, folds=5):
    def fold(slug):
        return int(hashlib.md5(slug.encode()).hexdigest(), 16) % folds
    res = []
    for k in range(folds):
        tr = [s for s in poets if fold(s['slug']) != k]
        te = [s for s in poets if fold(s['slug']) == k]
        main, _, _ = select(aggregate(tr))
        tot = cov = ok = 0
        for s in te:
            for base, fm in s['forms'].items():
                if len(base) < 2:
                    continue
                for form, n in fm.items():
                    c = min(n, CAP); pos = parse_form(form)
                    if len(pos) != len(base):
                        continue
                    dp = parse_form(main[base]) if base in main else None
                    for i, (l, v, sh) in enumerate(pos):
                        for kind, val in (('v', v), ('s', sh)):
                            if not val:
                                continue
                            tot += c
                            if dp is None:
                                continue
                            dv = dp[i][1] if kind == 'v' else dp[i][2]
                            if kind == 'v' and not dv:
                                continue
                            if kind == 's' and not dv:
                                continue
                            cov += c; ok += c if dv == val else 0
        res.append((k, len(te), len(main), tot, cov, ok))
    T = sum(r[3] for r in res); C = sum(r[4] for r in res); O = sum(r[5] for r in res)
    return res, {'heldout_marks': T, 'covered': C, 'correct': O,
                 'coverage': round(C / max(1, T), 4), 'precision': round(O / max(1, C), 4)}


def parse_dict(path):
    d = {}
    if path and os.path.exists(path):
        for l in open(path, encoding='utf-8').read().split('\n'):
            l = l.strip()
            if not l or l[0] == '#' or '=' not in l or '=>' in l or l[0] == '/':
                continue
            a, b = l.split('=', 1)
            for x in re.split(r'\s*\|\s*', a.strip()):
                d[x.strip()] = b.strip()
    return d


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('stats'); ap.add_argument('out')
    ap.add_argument('--pbase'); ap.add_argument('--pds')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    poets = load(a.stats)
    A = aggregate(poets)
    main, ev, homo = select(A)
    folds, summary = evaluate(poets)
    g = globals(); keep = (g['MIN_RLOC'], g['MIN_RLOC_SH'])
    g['MIN_RLOC'] = g['MIN_RLOC_SH'] = 0.25
    relaxed, rev, _ = select(A)
    g['MIN_RLOC'], g['MIN_RLOC_SH'] = keep
    suggest = {b: f for b, f in relaxed.items() if main.get(b) != f}
    ex = {}
    ex.update(parse_dict(a.pbase)); ex.update(parse_dict(a.pds))

    def compatible(g, e):
        # سازگار: هر نشانهٔ گنجور (حرکت/تشدید روی همان حرف) در شکل موجود هم هست
        pg, pe = parse_form(g), parse_form(e)
        if len(pg) != len(pe):
            return False
        for (l, v, sh), (l2, v2, sh2) in zip(pg, pe):
            if (v and v != v2) or (sh and not sh2):
                return False
        return True
    same = {b for b in main if b in ex and compatible(main[b], ex[b])}
    conflict = {b: (ex[b], main[b]) for b in main if b in ex and not compatible(main[b], ex[b])}
    new = {b: f for b, f in main.items() if b not in ex}
    order = sorted(new, key=lambda b: -ev[b]['n'])
    with open(os.path.join(a.out, 'poem_ganjoor_dict.txt'), 'w', encoding='utf-8') as fh:
        fh.write('# poem_ganjoor_dict v1 — نشانه‌های تلفظ واژه‌های شعر از اعراب‌گذاری ویراستاران گنجور (ganjoor-data)\n')
        fh.write('# فقط داده (کلمه=تلفظ)؛ کم‌اولویت‌تر از POEM_BASE و POEM_DS؛ بدون متن شعر. منبع و اسناد: GANJOOR-NOTICE.md\n')
        for b in order:
            fh.write('%s=%s\n' % (b, new[b]))
    with open(os.path.join(a.out, 'poem_ganjoor_suggest.txt'), 'w', encoding='utf-8') as fh:
        fh.write('# پیشنهادی (نسبت اعراب‌گذاری ۰٫۲۵ تا ۰٫۵) — خودکار اعمال نمی‌شود؛ فقط برای بازبینی انسانی یا قرینه‌های همسایه\n')
        for b in sorted(suggest, key=lambda x: -rev[x]['n']):
            if b not in ex:
                fh.write('%s=%s\n' % (b, suggest[b]))
    with open(os.path.join(a.out, 'evidence.tsv'), 'w', encoding='utf-8') as fh:
        fh.write('base\tform\tn_capped\tmarks\tstatus_vs_existing\tambiguous_positions\n')
        for b in sorted(main, key=lambda x: -ev[x]['n']):
            st = 'new' if b not in ex else ('compatible' if b in same else 'CONFLICT')
            fh.write('%s\t%s\t%d\t%d\t%s\t%s\n' % (b, main[b], ev[b]['n'], ev[b]['marks'], st,
                     ' ; '.join('%d[%s]' % (i, d) for i, d in ev[b]['amb'])))
    with open(os.path.join(a.out, 'homograph_candidates.tsv'), 'w', encoding='utf-8') as fh:
        fh.write('base\tn_capped\tposition[mark:count]\n')
        for b, am in sorted(homo.items(), key=lambda kv: -ev[kv[0]]['n']):
            fh.write('%s\t%d\t%s\n' % (b, ev[b]['n'], ' ; '.join('%d[%s]' % (i, d) for i, d in am)))
    stats = {'poets_used': len(poets), 'excluded': sorted(EXCLUDE), 'bases_with_dia': len(A),
             'tierA': len(main), 'suggest_only': len([b for b in suggest if b not in ex]), 'tierH': len(homo), 'new_entries': len(new),
             'compatible_with_existing': len(same), 'conflicts_with_existing': len(conflict),
             'params': {'CAP': CAP, 'MIN_N': MIN_N, 'MIN_POETS': MIN_POETS, 'MIN_SHARE': MIN_SHARE,
                        'MIN_RLOC': MIN_RLOC, 'MIN_RLOC_SH': MIN_RLOC_SH, 'ARQ_MAX': ARQ_MAX},
             'cv': summary, 'cv_folds': folds, 'existing_entries': len(ex)}
    json.dump(stats, open(os.path.join(a.out, 'stats.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    json.dump({b: {'existing': e, 'ganjoor': g} for b, (e, g) in conflict.items()},
              open(os.path.join(a.out, 'conflicts.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(json.dumps({k: v for k, v in stats.items() if k != 'cv_folds'}, ensure_ascii=False))
