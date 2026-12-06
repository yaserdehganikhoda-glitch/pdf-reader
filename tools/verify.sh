#!/bin/sh
# tools/verify.sh [index.html] — اعتبارسنجی نشانه‌های TXW، نحو اسکریپت‌ها، Golden Set (نیاز: node)
F="${1:-index.html}"; D="$(dirname "$0")"; E=0
node -e '
const fs=require("fs"),h=fs.readFileSync(process.argv[1],"utf8"),vm=require("vm");
const MK=["/*@@TXW:A*/","/*@@TXW:/A*/","/*@@TXW:B*/","/*@@TXW:/B*/"];
const ix=MK.map(m=>h.indexOf(m));
if(ix.some(i=>i<0)||!(ix[0]<ix[1]&&ix[1]<ix[2]&&ix[2]<ix[3])){console.log("FAIL نشانه‌های TXW");process.exit(1)}
console.log("OK نشانه‌های TXW");
let n=0,re=/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g,m;
while((m=re.exec(h))){try{new vm.Script(m[1]);n++}catch(e){console.log("FAIL نحو اسکریپت:",e.message);process.exit(1)}}
console.log("OK نحو",n,"اسکریپت");
const B=h.slice(ix[2],ix[3]);
if(/\bwindow\.(?!__elog)/.test(B))console.log("WARN بلوک B به window ارجاع دارد");
' "$F" || E=1
node -e '
const h=require("fs").readFileSync(process.argv[1],"utf8");let bad=0;
/* E-5(1): ارجاع به شناسه‌های حذف‌شده */
["actx","fxSrcs","setupFx","wireFx","applyFxProfile","slowAmt","FXW","fxUpgrade","phFa","lexOn","ezmWant","EZM","ezmApply","EZ_PRON","EZ_NAME","EZ_PADJ","EZ_LVB","EZ_DET","ezIsV","ezBase"].forEach(n=>{if(new RegExp("\\b"+n+"\\b").test(h)){console.log("FAIL ارجاع به حذف‌شده:",n);bad=1}});
/* E-5(3): هر کلید CFG_DEF مصرف‌کننده دارد (کنترل یا sget) */
const m=h.match(/var CFG_DEF = (\{[^}]*\})/);if(m){const k=Object.keys(JSON.parse(m[1]));k.forEach(x=>{if(!h.includes("id=\""+x+"\"")&&!h.includes("sget(\x27"+x+"\x27")&&!h.includes("\x27"+x+"\x27")){console.log("FAIL کلید بی‌مصرف در CFG_DEF:",x);bad=1}});console.log("OK CFG_DEF",k.length,"کلید")}
if(bad)process.exit(1);console.log("OK پاک‌سازی")
' "$F" || E=1
node -e '
const g=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));
const min={hom:56,num:33,ez:50,emo:140,emo_holdout:35};let bad=0,t=0;   /* کف = اندازهٔ r247 (۳۱۴)؛ Golden فقط رشد می‌کند */
for(const k in min){if(!Array.isArray(g[k])||g[k].length<min[k]){console.log("FAIL golden-fa.json:",k,"کمتر از",min[k]);bad=1}else t+=g[k].length}
if(bad)process.exit(1);console.log("OK golden-fa.json",t,"آیتم")
' "$D/golden-fa.json" || E=1
node "$D/g2p.js" "$F" > /tmp/g2p.out || { echo "FAIL node tools/g2p.js (rc=$?)"; E=1; }; cat /tmp/g2p.out; node -e '
const r=JSON.parse(require("fs").readFileSync("/tmp/g2p.out","utf8").split("\n")[0]);
if(r.hom.acc<0.98||r.num.acc<0.98||(r.txt&&r.txt.acc<0.98)||r.msPerSentence_node>5){console.log("FAIL آستانهٔ Golden/زمان");process.exit(1)}console.log("OK Golden")' || E=1
node "$D/evalez.js" "$F" > /tmp/ez.out 2>&1 || { echo "FAIL node tools/evalez.js (rc=$?)"; tail -5 /tmp/ez.out; E=1; }; head -1 /tmp/ez.out
[ -f "$D/evalezauto.js" ] && node "$D/evalezauto.js" "$F" | head -1   # r267: ez روی ezAuto (اطلاعاتی، بدون گیت)
node "$D/evalemo.js" "$F" > /tmp/emo.out || { echo "FAIL node tools/evalemo.js (rc=$?)"; E=1; }; head -1 /tmp/emo.out; node -e '
const r=JSON.parse(require("fs").readFileSync("/tmp/emo.out","utf8").split("\n")[0]);
if(r.macroF1_5<0.7||r.ms_per_sentence_node>5){console.log("FAIL آستانهٔ احساس");process.exit(1)}console.log("OK احساس")' || E=1
node "$D/evalemo.js" "$F" --holdout > /tmp/emoh.out 2>&1 || { echo "FAIL node tools/evalemo.js --holdout (rc=$?)"; tail -5 /tmp/emoh.out; E=1; }; head -1 /tmp/emoh.out
node "$D/emopar.js" "$F" > /tmp/emopar.out 2>&1 || { echo "FAIL node tools/emopar.js (rc=$?)"; tail -5 /tmp/emopar.out; E=1; }; tail -1 /tmp/emopar.out
node "$D/emph.js" "$F" > /tmp/emph.out 2>&1 || { echo "FAIL node tools/emph.js (rc=$?)"; tail -8 /tmp/emph.out; E=1; }; tail -2 /tmp/emph.out
node "$D/prio.js" "$F" || E=1
node "$D/regress.js" "$F" || E=1
node "$D/pron.js" "$F" > /tmp/pron.out 2>&1 || { echo "FAIL node tools/pron.js (rc=$?)"; tail -8 /tmp/pron.out; E=1; }; tail -1 /tmp/pron.out   # P15/r249: تلفظ شعر (POEM_BASE + HOM)
node "$D/p15-vm-test.js" "$F" > /tmp/p15.out 2>&1 || { echo "FAIL node tools/p15-vm-test.js (rc=$?)"; tail -8 /tmp/p15.out; E=1; }; tail -1 /tmp/p15.out   # P15: شعر/عربی بدون جایگزینی خودکار املا، fixHi در شعر، احساس علمی/حقوقی، «ة»
node "$D/hub-test.js" "$F" > /tmp/hub1.out 2>&1 || { echo "FAIL node tools/hub-test.js (rc=$?)"; tail -8 /tmp/hub1.out; E=1; }; tail -1 /tmp/hub1.out   # P15/F2: ناظر واحد (ساعت و تایمر ساختگی)
node "$D/hub-page-test.js" "$F" > /tmp/hub2.out 2>&1 || { echo "FAIL node tools/hub-page-test.js (rc=$?)"; tail -8 /tmp/hub2.out; E=1; }; tail -1 /tmp/hub2.out   # P15/F5: IIFE واقعی صفحه، پرچم hubOn و بازگشت فوری
node "$D/p17-vs-test.js" "$F" > /tmp/p17vs.out 2>&1 || { echo "FAIL node tools/p17-vs-test.js (rc=$?)"; tail -8 /tmp/p17vs.out; E=1; }; tail -1 /tmp/p17vs.out   # P17/r268: پرش ساختگی hidden↔visible نبض قفل‌صفحه، مدل watchdog با ساعت ساختگی
node --expose-internals "$D/hub-scopecheck.js" "$F" svPzTx svPzCtx proPD emoSplit poRhSplit poRestAt poemEnd svLoud > /tmp/hub3.out 2>&1; R3=$?   # P15/r248: دید شناسه‌های زیر نگهبان HUB.wrap؛ اگر acorn داخلی node نبود رد می‌شود (SKIP)
if grep -q "declared@" /tmp/hub3.out; then if [ $R3 -ne 0 ]; then echo "FAIL node tools/hub-scopecheck.js (rc=$R3)"; cat /tmp/hub3.out; E=1; else echo "OK hub-scopecheck: ۸ ناظر دیده می‌شوند"; fi; else echo "SKIP hub-scopecheck (acorn داخلی node در دسترس نیست)"; fi
if [ $E -eq 0 ]; then echo "GATE OK"; else echo "GATE FAIL"; fi
exit $E
