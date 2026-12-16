const fs=require('fs'),vm=require('vm');
const file=process.argv[2]||require('path').join(__dirname,'../index.html');
const s=fs.readFileSync(file,'utf8');
const sc=s.match(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g).map(x=>x.replace(/^<script[^>]*>|<\/script>$/g,'')).sort((a,b)=>b.length-a.length)[0];
const MK=['/*@@TXW:A*/','/*@@TXW:/A*/','/*@@TXW:B*/','/*@@TXW:/B*/','/*@@TXW:C*/','/*@@TXW:/C*/'];
const ix=MK.map(m=>sc.indexOf(m));
const src=sc.slice(ix[0]+MK[0].length,ix[1])+'\n'+sc.slice(ix[2]+MK[2].length,ix[3])+'\n'+sc.slice(ix[4]+MK[4].length,ix[5]);
const grab=n=>{const m=sc.match(new RegExp('  var '+n+" = '(.*)';\\n"));return eval("'"+m[1]+"'");};
const PRE=grab('TXW_PRE'),OVR=grab('TXW_OVR');
const g0=sc.indexOf('  function txwGlue(){'),g1=sc.indexOf('  var txw = null, txwLast');
const glue=sc.slice(g0,g1);
const lex=fs.readFileSync(process.argv[3]||require('path').join(__dirname,'../fa_lexicon.js'),'utf8');
const ctx=vm.createContext({navigator:{},console,self:{addEventListener(){}},setTimeout,Map,Set,Promise,performance:{now:()=>0}});
vm.runInContext(lex.replace("typeof window !== 'undefined' ? window : self","self"),ctx);
vm.runInContext('var H = {};'+PRE+src+'\n'+OVR+';\n'+glue+';txwGlue();',ctx);
module.exports={ctx,run:code=>vm.runInContext(code,ctx)};
if(require.main===module){
 const r=ctx;
 console.log(typeof ctx.H, Object.keys(ctx.H||{}), typeof ctx.FA_LEXICON||'', typeof ctx.self.FA_LEXICON);
}
