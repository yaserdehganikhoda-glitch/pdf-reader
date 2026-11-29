// N07 (فقط توسعه؛ به اپ نمی‌رسد): مقایسهٔ تفاضلی numFa برنامه با numberToWords از @persian-tools/persian-tools (MIT).
// نصب بیرون از پروژهٔ اپ: mkdir /tmp/pt && cd /tmp/pt && npm i @persian-tools/persian-tools@4.0.4 ؛ سپس
// استفاده: NODE_PATH=/tmp/pt/node_modules node persian-tools-diff.js ../index.html [--v]
const X=require('./load.js')(process.argv[2]),P=require('@persian-tools/persian-tools');
const V=process.argv.includes('--v'),bad=[];let n=0,sp=0;
// کتابخانه «چهار صد/پنج صد…» را با فاصله می‌نویسد (املای رایج: چهارصد/پانصد)؛ اختلاف فقط-فاصله جدا شمرده می‌شود و «اختلاف واقعی» نیست
// «یک هزار» کتابخانه در گفتار «هزار» است (اپ: «هزار»)؛ این هم سبکی است نه خطا. «یک» پیش از میلیون/میلیارد... حفظ می‌شود.
const nz=t=>t.replace(/(^| و | )یک (?=هزار)/g,'$1').replace(/ /g,'');
const chk=v=>{n++;const a=X.numFa(v),b=P.numberToWords(v);if(a===b)return;if(nz(a)===nz(b)){sp++;return}bad.push([v,a,b])};
for(let i=0;i<=20000;i++)chk(i);
for(let i=20001;i<=2000000;i+=997)chk(i);
let s=12345;const r=()=>(s=(s*1103515245+12345)%2147483648)/2147483648;
for(let i=0;i<3000;i++)chk(Math.floor(r()*1e12));
[1e9,1e12,999999999999,100000,1000000,2026,1405,1900,11,12,19,21,101,110,1001,1010,100100].forEach(chk);
console.log(JSON.stringify({checked:n,styleOnly:sp,diff:bad.length,sample:bad.slice(0,V?bad.length:8)}));
