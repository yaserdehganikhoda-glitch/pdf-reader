#!/usr/bin/env python3
# gj_extract.py — آمار واژه‌های اعرابی‌شدهٔ گنجور (فقط روی دسکتاپ؛ داده، نه کد اجرایی اپ)
# استفاده: gj_extract.py REPO_DIR OUT_DIR slug [slug ...]
import sys, os, json, re, gzip, pickle, collections, glob

DIA = '\u064B-\u0652\u0670\u0654'
RE_KEEP = re.compile('[^\u0621-\u063A\u0641-\u064A\u067E\u0686\u0698\u06A9\u06AF\u06CC' + DIA + '\u200c]')
RE_DIA = re.compile('[' + DIA + ']')
TR = str.maketrans({'ي': 'ی', 'ك': 'ک', 'ە': 'ه', '\u0640': None})
TANWIN = re.compile('[\u064B-\u064D\u0670]')


def norm_order(f):
    # قرارداد پروژه: حرکت سپس تشدید (اکثریت واژه‌نامهٔ فعلی)
    return re.sub('\u0651([\u064B-\u0650])', '\\1\u0651', f)


def tokens(text):
    for raw in text.split():
        t = RE_KEEP.sub('', raw.translate(TR)).strip('\u200c')
        if not t or not re.search('[\u0621-\u064A\u067E\u0686\u0698\u06A9\u06AF\u06CC]', t):
            continue
        yield t


def split_token(t):
    """-> (base, lexform|None, ez, arab)"""
    ez = 0
    if '\u0654' in t:  # هٔ / یٔ
        ez = 1
        t = t.replace('\u0654', '')
    base = RE_DIA.sub('', t)
    if not base:
        return None
    # کسرهٔ پایانی (پس از حرف آخر) = اضافه؛ در واژهٔ تک‌حرفی (زِ، بِ) واژگانی است
    m = re.search('^(.*[^\u064B-\u0652\u0670])\u0650$', t)
    if m and len(base) > 1:
        ez = 1
        t = m.group(1)
    arab = 1 if TANWIN.search(t) else 0
    if RE_DIA.search(t):
        return base, norm_order(t), ez, arab
    return base, None, ez, arab


def poet_stats(repo, slug):
    forms = collections.defaultdict(collections.Counter)   # base -> form -> n
    plain = collections.Counter()                          # base -> n  (بدون اعراب واژگانی)
    ezc = collections.Counter()                            # base -> n  (اضافهٔ نشان‌دار)
    arab = collections.Counter()
    poems = verses = toks = dtok = 0
    for f in glob.glob(os.path.join(repo, 'poets', slug, '**', '*.json'), recursive=True):
        b = os.path.basename(f)
        if b in ('_cat.json', 'poet.json'):
            continue
        try:
            d = json.load(open(f, encoding='utf-8'))
        except Exception:
            continue
        if not isinstance(d, dict) or 'Verses' not in d:
            continue
        poems += 1
        for v in d['Verses']:
            verses += 1
            for t in tokens(v.get('Text', '')):
                r = split_token(t)
                if not r:
                    continue
                base, form, ez, ar = r
                toks += 1
                if ez:
                    ezc[base] += 1
                if form is None:
                    plain[base] += 1
                elif ar:
                    arab[base] += 1
                else:
                    forms[base][form] += 1
                    dtok += 1
    return {'slug': slug, 'poems': poems, 'verses': verses, 'toks': toks, 'dtok': dtok,
            'forms': {k: dict(v) for k, v in forms.items()}, 'plain': dict(plain),
            'ez': dict(ezc), 'arab': dict(arab)}


if __name__ == '__main__':
    repo, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    for slug in sys.argv[3:]:
        st = poet_stats(repo, slug)
        with gzip.open(os.path.join(out, slug + '.pkl.gz'), 'wb') as fh:
            pickle.dump(st, fh, protocol=4)
        print(slug, st['poems'], st['verses'], st['toks'], st['dtok'], len(st['forms']), flush=True)
