#!/bin/bash
# gj_run_all.sh — دریافت دسته‌ای شاعران (sparse) و استخراج آمار؛ قابل ادامه (شاعر انجام‌شده رد می‌شود)
REPO=/tmp/gjrepo; OUT=/tmp/gjstats; START=$(date +%s); BUDGET=${1:-230}
cd $REPO
python3 - <<'PY' > /tmp/gj_slugs.txt
import json
m=json.load(open('/tmp/gj/manifest.json',encoding='utf-8'))
for p in m['Poets']: print(p['FullUrl'].strip('/'))
PY
todo=(); while read s; do [ -f $OUT/$s.pkl.gz ] || todo+=("$s"); done < /tmp/gj_slugs.txt
echo "remaining ${#todo[@]}"
i=0; N=${#todo[@]}
while [ $i -lt $N ]; do
  [ $(( $(date +%s)-START )) -gt $BUDGET ] && { echo "time budget hit at $i/$N"; break; }
  chunk=("${todo[@]:$i:20}")
  git sparse-checkout set $(printf 'poets/%s ' "${chunk[@]}") >/dev/null 2>&1
  python3 /home/claude/tools/gj_extract.py $REPO $OUT "${chunk[@]}" | awk '{t+=$4; d+=$5} END{print NR" poets, toks="t", dtok="d}'
  i=$((i+20))
done
echo "done stats: $(ls $OUT | wc -l)"
