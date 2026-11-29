#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
auto-words.py — ساخت خودکار بستهٔ «واژگان املایی» برای برنامهٔ خوانندهٔ PDF.

کار این اسکریپت:
  1) واژه‌ها را از منابع https فهرست‌شده در tools/words-sources.json دانلود می‌کند
  2) واژه‌های دستی (tools/words-manual.txt) را اضافه و واژه‌های ممنوع (tools/words-block.txt) را حذف می‌کند
  3) با همان نرمال‌سازی و فیلتر نویسهٔ خود برنامه، فهرست تمیز و مرتب می‌سازد
  4) packs/words-extra.txt را می‌نویسد و sha256 / bytes / version را در packs/manifest.json به‌روز می‌کند

ایمنی: اگر دانلود ناموفق باشد، فهرست خیلی کوچک شود یا بزرگ‌تر از حد باشد، هیچ فایلی تغییر نمی‌کند (خروج با خطا).
فقط کتابخانهٔ استاندارد پایتون لازم است. اجرا: python tools/auto-words.py
"""
import argparse
import datetime
import hashlib
import json
import os
import re
import sys
import time
import unicodedata
import urllib.request

PACK_ID = "words-extra"
ZW = "\u200c"
# همان فیلتر نویسهٔ برنامه (PLW در index.html): فقط حروف عربی/فارسی
PLW = re.compile(r"^[\u0621-\u063A\u0641-\u064A\u067E\u0686\u0698\u06A9\u06AF\u06CC]+$")
SPLIT = re.compile(r"[\s,;|\u060C\u061B]+")
DIAC = re.compile(r"[\u064B-\u0652\u0670\u0640]")     # اعراب، خنجری، کشیده
REPEAT3 = re.compile(r"(.)\1\1")                       # سه نویسهٔ پیاپی یکسان = تقریباً همیشه غلط
LIMIT_BYTES = 7 * 1024 * 1024                          # حد برنامه برای بستهٔ واژگان ۸ مگابایت است
MAX_DOWNLOAD = 32 * 1024 * 1024


def norm(tok):
    tok = unicodedata.normalize("NFKC", tok)
    tok = tok.replace("\u064A", "\u06CC").replace("\u0649", "\u06CC").replace("\u0643", "\u06A9")
    tok = DIAC.sub("", tok)
    tok = re.sub(ZW + "+", ZW, tok).strip(ZW)
    return tok


def valid(w):
    if not w:
        return False
    parts = w.split(ZW)
    if len(parts) > 4 or any(len(p) < 2 for p in parts):
        return False
    c = "".join(parts)
    return 2 <= len(c) <= 25 and bool(PLW.match(c)) and not REPEAT3.search(c)


def words_of(text, stats=None):
    out = set()
    for line in text.splitlines():
        if line.lstrip().startswith("#"):
            continue
        for tok in SPLIT.split(line):
            if not tok:
                continue
            w = norm(tok)
            if valid(w):
                out.add(w)
            elif stats is not None:
                stats["rejected"] = stats.get("rejected", 0) + 1
    return out


def read_optional(path):
    if not os.path.exists(path):
        return ""
    with open(path, encoding="utf-8-sig") as f:
        return f.read()


def fetch(url, allow_file):
    if not (url.startswith("https://") or (allow_file and url.startswith("file://"))):
        raise RuntimeError("only https sources are allowed: " + url)
    last = None
    for i in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "pdf-reader-words-bot/1.0"})
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read(MAX_DOWNLOAD + 1)
            if len(data) > MAX_DOWNLOAD:
                raise ValueError("source is too large")
            return data.decode("utf-8-sig")
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(3 * (i + 1))
    raise RuntimeError("download failed: %s (%s)" % (url, last))


def die(msg):
    print("ERROR: " + msg, file=sys.stderr)
    sys.exit(1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--packs-dir", default="packs")
    ap.add_argument("--config", default="tools/words-sources.json")
    ap.add_argument("--manual", default="tools/words-manual.txt")
    ap.add_argument("--block", default="tools/words-block.txt")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--force", action="store_true", help="skip the shrink guard")
    ap.add_argument("--allow-file-urls", action="store_true", help="tests only")
    a = ap.parse_args()

    with open(a.config, encoding="utf-8") as f:
        cfg = json.load(f)
    min_total = int(cfg.get("min_total_words", 30000))
    max_words = int(cfg.get("max_words", 250000))
    sources = cfg.get("sources") or []
    if not sources:
        die("no sources in " + a.config)

    stats = {}
    allw = set()
    names = []
    for s in sources:
        try:
            text = fetch(s["url"], a.allow_file_urls)
        except RuntimeError as e:
            die(str(e))
        got = words_of(text, stats)
        print("source %s: %d words" % (s.get("name", s["url"]), len(got)))
        if not got:
            die("source returned no valid words: " + s["url"])
        allw |= got
        names.append(s.get("name", s["url"]))

    manual = words_of(read_optional(a.manual))
    block = words_of(read_optional(a.block))
    allw |= manual
    allw -= block
    words = sorted(allw)
    n = len(words)
    print("total %d words (manual %d, blocked %d, rejected tokens %d)" % (n, len(manual), len(block), stats.get("rejected", 0)))

    if n < min_total:
        die("only %d words (< min_total_words=%d); source looks broken, nothing changed" % (n, min_total))
    if n > max_words:
        die("%d words (> max_words=%d); raise max_words in %s if intended" % (n, max_words, a.config))

    pack_path = os.path.join(a.packs_dir, PACK_ID + ".txt")
    old = read_optional(pack_path)
    old_n = len(words_of(old)) if old else 0
    if not a.force and old_n >= 1000 and n < 0.8 * old_n:
        die("new list (%d) is much smaller than the old one (%d); nothing changed (use --force if intended)" % (n, old_n))

    header = [
        "# بستهٔ واژگان املایی — ساخته‌شده خودکار با tools/auto-words.py؛ دستی ویرایش نکنید (هر اجرا بازنویسی می‌شود)",
        "# واژه‌های دستی را در tools/words-manual.txt و واژه‌های ناخواسته را در tools/words-block.txt بنویسید.",
        "# منابع: " + " + ".join(names),
        "# تعداد واژه: %d" % n,
    ]
    data = ("\n".join(header) + "\n" + "\n".join(words) + "\n").encode("utf-8")
    if len(data) > LIMIT_BYTES:
        die("pack is %d bytes (> %d)" % (len(data), LIMIT_BYTES))
    sha = hashlib.sha256(data).hexdigest()

    man_path = os.path.join(a.packs_dir, "manifest.json")
    today = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d")
    if os.path.exists(man_path):
        with open(man_path, encoding="utf-8") as f:
            man = json.load(f)
    else:
        man = {"schema": 1, "updated": today, "packs": [], "voices": []}
    man.setdefault("packs", [])
    man.setdefault("voices", [])
    entry = next((p for p in man["packs"] if p.get("id") == PACK_ID), None)

    if entry and entry.get("sha256") == sha and entry.get("bytes") == len(data) and old.encode("utf-8") == data:
        print("no change")
        return
    if a.dry_run:
        print("dry-run: would write %s (%d bytes, sha256 %s)" % (pack_path, len(data), sha))
        return

    if entry is None:
        entry = {"id": PACK_ID, "type": "words", "scope": "words", "version": 0,
                 "title": "واژگان املایی تکمیلی", "url": PACK_ID + ".txt",
                 "sha256": "", "bytes": 0, "note": "ساخته‌شده خودکار از منابع آزاد"}
        man["packs"].append(entry)
    entry["version"] = int(entry.get("version", 0)) + 1
    entry["sha256"] = sha
    entry["bytes"] = len(data)
    man["schema"] = 1
    man["updated"] = today

    os.makedirs(a.packs_dir, exist_ok=True)
    tmp_p, tmp_m = pack_path + ".tmp", man_path + ".tmp"
    with open(tmp_p, "wb") as f:
        f.write(data)
    with open(tmp_m, "w", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(man, ensure_ascii=False, indent=1) + "\n")
    os.replace(tmp_p, pack_path)
    os.replace(tmp_m, man_path)
    msg = "updated %s: %d words, %d bytes, version %d" % (pack_path, n, len(data), entry["version"])
    print(msg)
    summ = os.environ.get("GITHUB_STEP_SUMMARY")
    if summ:
        with open(summ, "a", encoding="utf-8") as f:
            f.write("### Words pack\n" + msg + "\n")


if __name__ == "__main__":
    main()
