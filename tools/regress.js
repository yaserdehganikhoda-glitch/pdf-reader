// رگرسیون اصلاحات r184 (نرمال‌سازی/جمله‌بندی): node regress.js ../index.html
const assert=require('assert');const X=require('./load.js')(process.argv[2]);X.S.fixOn=1;X.S.fixHi=1;X.S.fixPro=1;
let n=0;const ok=(c,m)=>{assert(c,m);n++};
X.ev('O.maxl=260;O.pause=true');
const T=s=>String(X.ttsText(s)).replace(/[\u064B-\u0652]/g,''),sp=X.ev('splitSentences');   /* با harOn اعراب اضافه می‌شود؛ مقایسه بی‌اعراب */
ok(/اول فروردین هزار و چهارصد و سه/.test(T('فردا 1403.01.01 است.')),'F-03 تاریخ شمسی نقطه‌دار');
ok(/یک میلیون و دویست و پنجاه هزار/.test(T('قیمت 1.250.000 تومان.')),'F-03 هزارگان نقطه‌ای');
ok(/سه نقطه دو نقطه یک/.test(T('نسخه 3.2.1 منتشر شد.')),'F-03 نسخه دست‌نخورده');
ok(/نود میلی‌گرم بر دسی‌لیتر/.test(T('۹۰ mg/dL است.')),'F-04 mg/dL');
ok(/کیلومتر بر ساعت/.test(T('سرعت ۵۰ km/h بود.')),'F-04 km/h سالم');
ok(sp('آقای ا. ب. جمالی آمد. او رفت.').length===2,'F-02 زنجیرهٔ حرف اول');
ok(sp('احمد ر. محمدی نوشت. دیگری خواند.').length===2,'F-02 نام+حرف اول+نام‌خانوادگی');
ok(sp('در بند ب. سپس رفتیم.').length===2,'F-02 بند ب. استثنا');
ok(sp('الف. ب. ج. د.').length>=1&&sp('گزینه ب. درست است.').length===2,'F-02 فهرست/گزینه');
ok(!/غیره/.test(T('نمی‌دانم... شاید.')),'F-01 تردید ≠ غیره');
ok(/غیره/.test(T('شامل سیب، گلابی، پرتقال و … است.')),'F-01 فهرست = غیره');
ok(!/غیره غیره/.test(T('و غیره...')),'F-01 غیره دوباره‌خوانی ندارد');
const t0=Date.now();X.ev("translit('ab'.repeat(8000))");ok(Date.now()-t0<300,'F-07 translit خطی');
/* r241: استخراج TXT/MD از متن روی صفحه */
const H=require('fs').readFileSync(process.argv[2],'utf8'),EX=H.slice(H.indexOf('/*@@EXP*/'),H.indexOf('/*@@/EXP*/'));
const [expTxt,expMd,expHeads]=X.ev(EX+';[expTxt,expMd,expHeads]');
const pg=[{p:2,t:'عنوان\nمتن *ساده*، با ویرگول.\nنام، سن.'}];
const it=(str,s)=>({str,transform:[s,0,0,s,0,0],hasEOL:true});
const md=expMd('کتاب',pg,expHeads([[it('عنوان',20),it('متن ساده و بلندی که اندازهٔ اصلی قلم را می‌سازد',12)]]));
ok(md.includes('### عنوان'),'EXP عنوان از اندازهٔ قلم');
ok(md.includes('متن \\*ساده\\*، با ویرگول.')&&md.includes('نام، سن.'),'EXP متن MD بدون دست‌خوردگی');
ok(expTxt(pg)==='--- صفحهٔ ۲ ---\n'+pg[0].t.split('\n').join('\n\n'),'EXP متن TXT عیناً');
ok(expTxt([{p:1,t:''}])===''&&expMd('x',[{p:1,t:''}])==='','EXP صفحهٔ خالی');
/* r245: باز کردن TXT/MD */
const TX=H.slice(H.indexOf('/*@@TXT*/'),H.indexOf('/*@@/TXT*/'));
const [txtPages,txtIs]=X.ev(TX+';[txtPages,txtIs]');
const tp=txtPages('--- صفحهٔ ۲ ---\nعنوان\n\nسطر یک.\n\n--- صفحهٔ ۴ ---\nسطر دو',false);
ok(JSON.stringify(tp)===JSON.stringify([[],['عنوان','سطر یک.'],[],['سطر دو']]),'TXT شمارهٔ صفحه و سطرها');
const mp=txtPages('# کتاب\n\n## صفحهٔ ۱\n\n### **عنوان**\n\n- مورد  \nمتن \\*ساده\\* و [پیوند](http://x.y)\n| a | b |\n| --- | --- |',true);
ok(JSON.stringify(mp)===JSON.stringify([['کتاب','عنوان','مورد','متن *ساده* و پیوند','a، b']]),'MD حذف نشانه‌ها');
ok(txtPages('الف\nب',false).length===1&&txtPages('',false).length===0,'TXT بدون نشان');
ok(txtIs('a.MD',[])&&!txtIs('a.pdf',[65])&&!txtIs('x',[37,80,68,70])&&!txtIs('x',[80,0])&&txtIs('یادداشت',[65,66]),'TXT تشخیص فایل');
/* r246: کدگذاری فایل متنی */
const txtDecode=new Function(TX+';return txtDecode')(), enc=s=>new TextEncoder().encode(s).buffer;
ok(txtDecode(enc('متن \uFFFD\uFFFD\uFFFD سالم'))==='متن \uFFFD\uFFFD\uFFFD سالم','TXT نویسهٔ خراب، کل فایل را درهم نمی‌کند');
ok(txtDecode(new Uint8Array([0xD3,0xE1,0xC7,0xE3]).buffer)==='سلام','TXT ویندوز-۱۲۵۶');
console.log('regress OK',n,'assertions');
