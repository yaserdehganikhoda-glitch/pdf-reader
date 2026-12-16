const {ctx,run}=require('./h.js'); const H=ctx.H;
const strip=t=>String(t).replace(/[.،,؛:!?؟«»()"…]/g,' ').split(/\s+/).filter(Boolean);
const NC={ /* نباید تغییر کند */
 name:['حافظ','سعدی','اسفندیار','کیخسرو','فریدون','شهرزاد','بهمنیار','قابوس','ابوریحان','نظامی','طغرل','سنجر','بلخ','سمرقند','گرگان'],
 term:['اندوفیت','کاتالیزور','هرمنوتیک','پدیدارشناسی','دیالکتیک','تانن','سیتوپلاسم','هولوگرام','آنتروپی','اگزیستانسیالیسم'],
 dial:['چیکار','بچین','اینجوری','ولش','بدبخت‌ها','دَرِ','کوفتش','هِی','ننه','خونه'],
 arch:['بدین','اندر','همی','ایدون','مر','خویشتن','پیرامون','چونانک'],
 lat:['DNA','pH','vs.','e.g.','USB','ISBN'],
 num:['۱۳۸۷/۰۴/۱۲','12,500','۳.۱۴','1405','No.7','۲۳۴۵۶۷۸۹'],
 ayat:['بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ','إِنَّا لِلَّهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ','رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً'],
 poem:['الا یا ایها الساقی ادر کاسا و ناولها','بشنو از نی چون حکایت می‌کند','خیز تا خرقه صوفی به خرابات بریم']};
const B=[['میکنم','می‌کنم'],['نمیدانم','نمی‌دانم'],['کتابها','کتاب‌ها'],['خانه ها','خانه‌ها'],['علي','علی'],['كتاب','کتاب'],['میروند','می‌روند'],['بزرگتر','بزرگ‌تر'],['دانشگاه ها','دانشگاه‌ها'],['می کنم','می‌کنم']];
const A=[['کتا\uE000ب','کتاب'],['\uFEDB\uFEAD\uFEF4\uFEDF','']];
function items(lines){ /* هر سطر = یک آیتم pdf.js (y نزولی) */
 return lines.map((t,i)=>({str:t,transform:[12,0,0,12,500,800-i*20],width:t.length*6,hasEOL:true}));}
function O(o){return Object.assign({ln:'auto',dots:true,hdr:true,norm:true,script:true,numdrop:true,latin:true,pos:true,cols:true,fix:true,glue:true,spell:true,spellTL:false,verb:true,verbB:false,smart:true,pre:true,smMn:null,pause:true,from:0,to:0,maxl:260,ocr:'auto',enc:'auto',vgA:'',vgAll:'',vgPg:{},spok:[]},o||{});}
async function runPages(pagesLines,o){
 H.doc(); pagesLines.forEach((ls,i)=>H.items({p:i+1,its:items(ls)}));
 const r=await H.process({n:pagesLines.length,O:O(o),ocr:{},ed:{},har:{},lite:false,S:{}});
 return r.pre.map(p=>p.map(par=>par.map(x=>x.t).join(' ')).join('\n'));
}
module.exports={runPages,NC,B,A,strip};
if(require.main===module)(async()=>{
 const out=await runPages([['این متن آزمایشی است.','حافظ و سعدی میکنم کتابها']],{});
 console.log(JSON.stringify(out));
})();
