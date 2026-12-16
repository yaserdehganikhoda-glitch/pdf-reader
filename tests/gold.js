const {runPages,strip}=require('./t.js');
const nzs=t=>String(t).replace(/\u200c/g,'');
/* ---- ردهٔ C: نباید تغییر کند ---- */
const mk=w=>'در این بخش '+w+' آمده است';
const C=[].concat(
 ['حافظ','سعدی','اسفندیار','کیخسرو','فریدون','شهرزاد','بهمنیار','قابوس','ابوریحان','نظامی','طغرل','سنجر','بلخ','سمرقند','گرگان'],
 ['اندوفیت','کاتالیزور','هرمنوتیک','پدیدارشناسی','دیالکتیک','تانن','سیتوپلاسم','هولوگرام','آنتروپی','اگزیستانسیالیسم'],
 ['چیکار','بچین','اینجوری','ولش','بدبخت‌ها','کوفتش','ننه','خونه'],
 ['بدین','اندر','همی','ایدون','مر','خویشتن','پیرامون','چونانک'],
 ['DNA','pH','vs.','e.g.','USB','ISBN','Python','Smith','Newton','Excel','Qwxz','iPhone'],
 ['۱۳۸۷/۰۴/۱۲','12,500','۳.۱۴','1405','No.7','۲۳۴۵۶۷۸۹','98765432109876','3.14159','۱۲۳۴۵۶۷۸۹۰۱۲']).map(mk)
 .concat(['الا یا ایها الساقی ادر کاسا و ناولها','بشنو از نی چون حکایت می‌کند','خیز تا خرقه صوفی به خرابات بریم','او در یافت چه گفت','وی باز گشت و رفت']);
const AY=['بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ','إِنَّا لِلَّهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ','رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً','قُلْ هُوَ اللَّهُ أَحَدٌ','اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَآلِ مُحَمَّدٍ'];
/* ---- ردهٔ B ---- */
const B=[];
['کنم','روم','دانم','خواهم','بینم','گویم','آیم','شود','باشد','توانم'].forEach(v=>{B.push(['می'+v,'می‌'+v]);B.push(['نمی'+v,'نمی‌'+v]);});
['کتاب','درخت','دانشگاه','خانه','مدرسه','دفتر','شهر','انسان'].forEach(n=>{B.push([n+' ها',n+(/[ادذرزژو]$/.test(n)?'':'\u200c')+'ها']);});
['علي','كتاب','كار','يك','دانشگاه','يادگار','ماه‌ها','كوه'].forEach(w=>B.push([w,w.replace(/ي/g,'ی').replace(/ك/g,'ک')]));
B.push(['بزرگتر','بزرگ\u200cتر'],['کوچکتر','کوچک\u200cتر'],['بهتر','بهتر'],['زیباترین','زیباترین']);
/* ---- ردهٔ A ---- */
const W=['کتاب','دانشگاه','مدرسه','شهرستان','معلم','خیابان','درخت','پنجره','مهربان','برنامه','کارخانه','سرزمین','آسمان','دریاچه','فرهنگ'];
const inv={};for(let c=0xFB50;c<=0xFEFC;c++){const b=String.fromCharCode(c).normalize('NFKC');if(b.length===1&&!(b in inv))inv[b]=String.fromCharCode(c);}
const pres=w=>[...w].map(ch=>inv[ch]||ch).join('');
const A=[];
W.forEach(w=>A.push(['در '+w.slice(0,2)+'\uE000'+w.slice(2)+' آمد','در '+w+' آمد']));
W.forEach(w=>A.push(['در '+pres(w)+' آمد','در '+w+' آمد']));
W.forEach((w,i)=>A.push(['در '+w.slice(0,1)+['\uFFFD','\u200b','\u00AD','\uF8FF','\uE001'][i%5]+w.slice(1)+' آمد','در '+w+' آمد']));

const one=async(line,o)=>(await runPages([[line]],o))[0].replace(/\n/g,' ');
const modes=[['verb',{verb:true}],['verb+B off',{verb:true,verbB:true}],['legacy',{verb:false}]];
(async()=>{
 const R={},ex={};
 for(const [nm,o] of modes){
  const r={};
  let d=0,ec=[],idemBad=0,detBad=0;
  for(const c of C){const a=await one(c,o),a2=await one(c,o),a3=await one(a,o);if(strip(c).join(' ')!==strip(a).join(' ')){d++;if(ec.length<6)ec.push(c.replace('در این بخش ','').replace(' آمده است','')+' → '+a.replace('در این بخش ','').replace(' آمده است',''));}if(a!==a3)idemBad++;if(a!==a2)detBad++;}
  r.C={n:C.length,diff:d,idemBad,detBad};ex[nm+':C']=ec;
  let da=0,ea=[];for(const c of AY){const a=await one(c,o);if(strip(c).join(' ')!==strip(a).join(' ')){da++;if(ea.length<2)ea.push(c+' → '+a);}}r.ayat={n:AY.length,diff:da};ex[nm+':ayat']=ea;
  for(const [k,set] of [['B',B],['A',A]]){let ok=0,unch=0,bad=[];for(const x of set){const a=await one(x[0],o);if(strip(a).join(' ')===strip(x[0]).join(' '))unch++;if(strip(a).join(' ')===strip(x[1]).join(' '))ok++;else if(bad.length<4)bad.push(x[0]+' → '+a);}r[k]={n:set.length,pass:ok,unchanged:unch};ex[nm+':'+k]=bad;}
  R[nm]=r;
 }
 console.log(JSON.stringify(R));console.log(JSON.stringify(ex));
})();
