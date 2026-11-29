// N04: اندازهٔ مسیر کامل ttsText (همان Worker) روی نامزد طلایی HomoRich: node g2p-human.js ../index.html [--v]
// برخلاف g2p.js وارد golden-fa.json نمی‌شود؛ خروجی فقط اندازه‌گیری است (کف/آستانهٔ verify.sh را نمی‌شکند).
const X=require('./load.js')(process.argv[2]);X.S.fixOn=1;X.S.fixHi=1;X.S.fixPro=1;
const G=JSON.parse(require('fs').readFileSync(__dirname+'/golden-hom-human.json','utf8')).hom,V=process.argv.includes('--v');
const strip=w=>w.replace(/[\u064B-\u0652\u200c.,;:!?،؛؟«»"()]/g,''),PL=w=>strip(w);
const per={},bad=[];let ok=0,ab=0,wr=0;
G.forEach(g=>{const o=X.ttsText(g.s).split(' ');const t=o.find(x=>strip(x)===strip(g.w));const got=t?t.replace(/[.,;:!?،؛؟«»"()]/g,''):'';
 const c=per[g.w]=per[g.w]||{ok:0,abstain:0,wrong:0};
 if(got===g.e){ok++;c.ok++}else if(!got||strip(got)===got&&got===g.w){ab++;c.abstain++}else{wr++;c.wrong++;bad.push(g.s+' → '+got+' (انتظار '+g.e+')')}});
console.log(JSON.stringify({n:G.length,ok,abstain:ab,wrong:wr,acc_when_decided:+(ok/((ok+wr)||1)).toFixed(3),per}));
if(V)console.log(bad.join('\n'));
