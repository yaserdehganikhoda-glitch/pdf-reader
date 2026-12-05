// common.js — راه‌اندازی مشترک آزمون‌های بازسازی‌شده (نه اصل ابزارهای پروژه)
const load = require('./gj-harness.js');
module.exports = function mk(file, S, har) {
  const L = load(file, S || {});
  L.run(L.pre + '\n' + L.vars + '\n' + L.A + '\n' + L.B, 'AB');
  L.run('__HAR=' + (har === false ? 'false' : 'true'), 'har');
  L.tts = (s, po) => L.run('(function(){ var s=' + JSON.stringify(s) + '; if(' + (po ? 'true' : 'false') + '){ var pv=TTS_PO,a=userDict,b=userTok,c=userTokI,d=userCx; TTS_PO=1; if(poSet){ userDict=poSet[0];userTok=poSet[1];userTokI=poSet[2];userCx=poSet[3]; } try{ return ttsText(s); } finally{ TTS_PO=pv; userDict=a;userTok=b;userTokI=c;userCx=d; } } return ttsText(s); })()', 'tts');
  return L;
};
