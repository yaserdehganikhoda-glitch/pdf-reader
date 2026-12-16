const {ctx}=require('./h.js');const H=ctx.H;
const O={ln:'auto',dots:true,hdr:true,norm:true,script:true,numdrop:true,latin:true,pos:true,cols:true,fix:true,glue:true,spell:true,spellTL:false,verb:true,verbB:false,smart:true,pre:true,smMn:null,pause:true,from:0,to:0,maxl:260,ocr:'auto',enc:'auto',vgA:'',vgAll:'',vgPg:{},spok:[]};
async function pg(its,o){H.doc();H.items({p:1,its});const r=await H.process({n:1,O:Object.assign({},O,o||{}),ocr:{},ed:{},har:{},lite:false,S:{}});return r.pre[0].map(p=>p.map(x=>x.t).join(' ')).join('\n');}
const line=(str,x,y=800,w)=>({str,transform:[12,0,0,12,x,y],width:w??str.length*6,hasEOL:false});
(async()=>{
 const A=[['کتا\uE000ب آمد','کتاب آمد'],['\uFEDB\uFEA0\uFEAD\uFEDF دیگر','کجاب دیگر'],['سلام\uFFFD دنیا','سلام دنیا'],['این کتاب را خواند.','این کتاب را خواند.']];
 for(const [a,e] of A){const r=await pg([{...line(a,500),hasEOL:true}]);console.log('A',JSON.stringify(a),'→',JSON.stringify(r));}
 for(const gap of [-1.5,0,1.0,2.4,3.6,6]){
  const r=await pg([line('کتاب',500,800,24),line('را',500-gap-12,800,12),line('خواند',500-gap-12-gap-30,800,30)]);
  console.log('gap',gap,JSON.stringify(r));
 }
 // نیم‌فاصله هندسی: می + کنم با فاصلهٔ کم
 const r=await pg([line('می',500,800,12),line('کنم',500-1.2-18,800,18)]);console.log('mi+konam',JSON.stringify(r));
 const r2=await pg([line('می',500,800,12),line('کنم',500-1.2-18,800,18)],{verbB:true});console.log('mi+konam B-off',JSON.stringify(r2));
})();
