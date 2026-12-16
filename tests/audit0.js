const {runPages,strip}=require('./t.js');
const nz=t=>String(t).replace(/\u200c/g,'').replace(/[يى]/g,'ی').replace(/ك/g,'ک');
const body=[ /* هر خط: [متن, برچسب] */
 ['برنامه با Python نوشته شد','latin'],['نام او Smith بود','latin'],['قانون Newton در فیزیک','latin'],['فایل Excel را باز کن','latin'],['این کد Qwxz عجیب است','latin'],
 ['This is an English sentence here.','script'],['Привет мир','script'],
 ['فصل اول ........ ۱۲','dots'],['مقدمه .......... ۳','dots'],
 ['وی در یافت کرد','pre'],['او باز گشت','pre'],['پیش رفت کار','pre'],
 ['کتابخانه بزرگ','glue'],['شماره ۱۲۳۴۵۶۷۸۹۰۱۲','numdrop'],['رقم 98765432109876','numdrop'],
 ['خانه ها و درخت ها','fix'],['او می رود','fix'],['بدین‌سان همی گفت','arch']];
const pages=[];for(let p=0;p<6;p++){pages.push(['عنوان کتاب',...(p===2?body.map(b=>b[0]):['متن پرکنندهٔ صفحهٔ شمارهٔ '+(p+10)+' برای آزمون','جملهٔ دیگری با واژه‌های متفاوت '+(p*7+3)]),String(p+1)]);}
const lab=['hdr',...body.map(b=>b[1]),'num'];pages[2].forEach((x,i)=>{});
const flat=ps=>ps.map(p=>p.split('\n'));
async function diffs(o){
 const out=flat(await runPages(pages,Object.assign({verb:true},o)));
 const res={};
 pages.forEach((pl,pi)=>{ if(pi!==2)return; const raw=pl.map(x=>strip(nz(x)).join(' ')).join(' ');
   const got=strip(nz(out[pi].join(' '))).join(' ');
   pl.forEach((ln,li)=>{ if(li===0||li===pl.length-1)return; const k=strip(nz(ln)).join(' ');
     if(k&&!got.includes(k)){ res[lab[li]+':'+ln.slice(0,24)]=1; } }); });
 return Object.keys(res);
}
(async()=>{
 const base=await diffs({});
 console.log('DEFAULT(verb on) lines altered:',base.length); base.forEach(x=>console.log('  ',x));
 for(const [opt,key] of [['oDots','dots'],['oHdr','hdr'],['oLatin','latin'],['oScript','script'],['oNumDrop','numdrop'],['oPre','pre'],['oGlue','glue'],['oNorm','norm'],['oFix','fix'],['oToc','toc'],['oSmart','smart'],['oSpell','spell']]){
  const d=await diffs({[key]:false}); const fixed=base.filter(x=>!d.includes(x));
  console.log(opt.padEnd(9),'off →',d.length,'| fixes:',fixed.map(x=>x.split(':')[0]).join(',')||'-');
 }
 const hdr=flat(await runPages(pages,{verb:true}))[2].slice(0,2);const o3=flat(await runPages(pages,{verb:true}))[2];console.log(JSON.stringify(o3.filter(l=>/Python|Smith|Qwxz|یافت|گشت|خانه|می|همی|98765|فصل|مقدمه/.test(l))));
})();
