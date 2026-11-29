#!/usr/bin/env python3
"""onp-v1: از packs/meta.json و فایل‌های packs/*.txt فایل packs/manifest.json را می‌سازد (sha256 و حجم خودکار).
قالب meta.json:
{ "packs":  [ {"id":"pron-hafez","title":"واژگان حافظ","file":"pron-hafez.txt","scope":"poem","version":1,"note":""} ],
  "voices": [ {"id":"fa_IR-xxx-medium","title":"نام نمایشی","url":"https://github.com/…/vits-piper-fa_IR-xxx-medium.tar.bz2"} ] }
- scope (دامنه):
    "poem"  تلفظ فقط برای شعرها («کلمه = تلفظ»)       "all"   تلفظ برای همهٔ متن‌ها
    "words" واژگان املایی (واژه‌ها با فاصله/خط‌جدید؛ تا ۸ مگابایت)  "ocr"   اصلاح OCR («غلط => درست»)
  همه لایهٔ کم‌اولویت‌اند (واژه‌نامهٔ خود کاربر بر آن‌ها می‌چربد). خط‌های «#» و الگوهای regex (شروع‌شده با /) را برنامه نادیده می‌گیرد.
- اگر محتوای یک بسته عوض شود و version را بالا نبرید، خودکار یک واحد بالا می‌رود.
- برای صدا، sha256 را می‌توانید خودتان بنویسید؛ وگرنه فایل یک بار دانلود و هش می‌شود (و تا وقتی url عوض نشود دوباره دانلود نمی‌شود)."""
import hashlib, json, os, re, sys, urllib.request, datetime

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'packs')
ID_RE = re.compile(r'^[A-Za-z0-9_-]{1,48}$')
HOST_RE = re.compile(r'^(raw\.githubusercontent\.com|github\.com|objects\.githubusercontent\.com|huggingface\.co|[a-z0-9-]+\.github\.io)$', re.I)
MB = 1024 * 1024
LIM = {'poem': 2 * MB, 'all': 2 * MB, 'ocr': 2 * MB, 'words': 8 * MB}
TYPE = {'poem': 'pron', 'all': 'pron', 'words': 'words', 'ocr': 'ocr'}
errs = []

def err(m): errs.append(m); print('ERROR:', m, file=sys.stderr)

def load(p, default):
    try:
        with open(p, encoding='utf-8') as f: return json.load(f)
    except FileNotFoundError: return default

def sha_file(url):
    h = hashlib.sha256(); n = 0
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'packs-bot'}), timeout=120) as r:
        while True:
            b = r.read(1 << 20)
            if not b: break
            h.update(b); n += len(b)
    return h.hexdigest(), n

meta = load(os.path.join(ROOT, 'meta.json'), {})
old = load(os.path.join(ROOT, 'manifest.json'), {})
oldp = {p.get('id'): p for p in old.get('packs', []) if isinstance(p, dict)}
oldv = {v.get('id'): v for v in old.get('voices', []) if isinstance(v, dict)}
packs, voices, seen = [], [], set()

for p in meta.get('packs', []):
    i = p.get('id', '')
    if not ID_RE.match(i) or i in seen: err('شناسهٔ بسته نامعتبر یا تکراری: %r' % i); continue
    seen.add(i)
    f = p.get('file', '')
    if not re.match(r'^[A-Za-z0-9_.-]+\.txt$', f): err('%s: نام فایل باید فقط حروف لاتین/عدد و پسوند .txt داشته باشد' % i); continue
    path = os.path.join(ROOT, f)
    if not os.path.isfile(path): err('%s: فایل %s نیست' % (i, f)); continue
    data = open(path, 'rb').read()
    sc = p.get('scope')
    if sc not in TYPE: err('%s: scope باید یکی از poem/all/words/ocr باشد' % i); continue
    if not data or len(data) > LIM[sc]: err('%s: حجم فایل باید بین ۱ بایت و %d مگابایت باشد' % (i, LIM[sc] // MB)); continue
    try: data.decode('utf-8')
    except UnicodeDecodeError: err('%s: فایل UTF-8 نیست' % i); continue
    if b'\x00' in data: err('%s: فایل نویسهٔ NUL دارد' % i); continue
    sha = hashlib.sha256(data).hexdigest()
    ver = int(p.get('version', 1))
    o = oldp.get(i)
    if o:
        ver = max(ver, int(o.get('version', 1)) + (1 if o.get('sha256') != sha else 0))
    txt = data.decode('utf-8')
    lines = [l.strip() for l in txt.replace('\r', '\n').split('\n') if l.strip() and not l.strip().startswith('#')]
    bad = [l for l in lines if (sc == 'ocr' and '=>' not in l) or (sc in ('poem', 'all') and ('=' not in l or '=>' in l)) or (sc != 'words' and l.startswith('/'))]
    if bad: print('WARNING: %s: %d خط با دامنهٔ %s نمی‌خواند و برنامه نادیده‌اش می‌گیرد؛ نمونه: %r' % (i, len(bad), sc, bad[0][:60]), file=sys.stderr)
    packs.append({'id': i, 'type': TYPE[sc], 'scope': sc, 'version': ver, 'title': p.get('title') or i,
                  'url': f, 'sha256': sha, 'bytes': len(data), 'note': p.get('note', '')})

for v in meta.get('voices', []):
    i, u = v.get('id', ''), v.get('url', '')
    if not ID_RE.match(i) or i in seen: err('شناسهٔ صدا نامعتبر یا تکراری: %r' % i); continue
    m = re.match(r'^https://([^/]+)/', u)
    if not m or not HOST_RE.match(m.group(1)): err('%s: نشانی باید https و از github/huggingface باشد' % i); continue
    seen.add(i)
    sha, n = (v.get('sha256') or '').lower(), int(v.get('bytes') or 0)
    o = oldv.get(i)
    if not sha and o and o.get('url') == u: sha, n = o.get('sha256', ''), int(o.get('bytes') or 0)
    if not sha:
        try: sha, n = sha_file(u); print('hashed voice %s: %s (%d bytes)' % (i, sha[:12], n))
        except Exception as e: err('%s: دانلود برای هش ناموفق بود: %s' % (i, e)); continue
    if not re.match(r'^[0-9a-f]{64}$', sha): err('%s: sha256 نامعتبر' % i); continue
    voices.append({'id': i, 'title': v.get('title') or i, 'url': u, 'sha256': sha, 'bytes': n})

if errs: sys.exit(1)
packs.sort(key=lambda x: x['id']); voices.sort(key=lambda x: x['id'])
out = {'schema': 1, 'updated': old.get('updated', ''), 'packs': packs, 'voices': voices}
same = {k: v for k, v in out.items() if k != 'updated'} == {k: v for k, v in old.items() if k != 'updated'}
if same and old: print('manifest بدون تغییر'); sys.exit(0)
out['updated'] = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d')
with open(os.path.join(ROOT, 'manifest.json'), 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, indent=1); f.write('\n')
print('manifest: %d بسته، %d صدا' % (len(packs), len(voices)))
