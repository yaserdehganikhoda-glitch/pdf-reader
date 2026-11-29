#!/usr/bin/env python3
"""onp-v1: فهرست واژه‌های تازه را برای بستهٔ «واژگان املایی» آماده می‌کند: نرمال‌سازی، حذف تکراری، و حذف واژه‌هایی که از پیش در fa_lexicon.js هستند.
استفاده:  python3 tools/words-to-pack.py fa_lexicon.js واژه‌های-تازه.txt > packs/words-extra.txt
(فایل اول مرجع «از پیش موجود» است و فقط خوانده می‌شود؛ هر قالبی داشته باشد (رشته/آرایه) از آن فقط واژهٔ فارسی بیرون کشیده می‌شود.)"""
import re, sys

AL = 'ء-غف-يپچژکگی\u200c'
TOK = re.compile('[' + AL + '\u064B-\u0652\u0670]+')
MAP = {'ي': 'ی', 'ك': 'ک', 'ى': 'ی', 'ۀ': 'ه', 'ة': 'ه', 'ہ': 'ه', 'ھ': 'ه', 'ۃ': 'ه'}

def norm(w):
    w = ''.join(MAP.get(c, c) for c in w)
    w = re.sub('[\u064B-\u0652\u0670\u0640]', '', w)
    return w.strip('\u200c')

def words(text):
    return {norm(w) for w in TOK.findall(text) if len(norm(w).replace('\u200c', '')) >= 2}

if len(sys.argv) != 3: sys.exit(__doc__)
have = words(open(sys.argv[1], encoding='utf-8', errors='replace').read())
new = open(sys.argv[2], encoding='utf-8', errors='replace').read()
cand = {norm(w) for w in TOK.findall(new)}
cand = {w for w in cand if len(w.replace('\u200c', '')) >= 2}
fresh = sorted(w for w in cand if w not in have)
sys.stderr.write('واژهٔ ورودی: %d · از پیش موجود: %d · تازه: %d\n' % (len(cand), len(cand) - len(fresh), len(fresh)))
print('\n'.join(fresh))
