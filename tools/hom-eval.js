// N04: اجرای homApply برنامه روی جمله‌های ورودی (بدون وابستگی به load.js). استفاده: node hom-eval.js ../index.html in.json out.json
// in.json = ["جمله", ...] ← out.json = ["جملهٔ خروجی homApply", ...]
const fs=require('fs'),vm=require('vm');
const h=fs.readFileSync(process.argv[2]||'index.html','utf8');
const at=s=>{const i=h.indexOf(s);if(i<0)throw new Error('hom-eval: anchor یافت نشد: '+s);return i};
const a=at("var LEX_SRC = '"),a2=at('var HOM_SRC = ['),b=at('/* اعراب پیش از TTS (T-13)');
const code=h.slice(a,h.indexOf('var LEX = null',a))+h.slice(a2,b);
const ctx={bump(){},console};vm.createContext(ctx);vm.runInContext(code+';this.homApply=homApply;',ctx);
const I=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
fs.writeFileSync(process.argv[4],JSON.stringify(I.map(s=>ctx.homApply(s))));
