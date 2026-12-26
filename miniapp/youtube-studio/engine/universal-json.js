// Shared import boundary. Canonical output preserves scientific content.
export const JSON_LIMITS=Object.freeze({reelBytes:2*1024*1024,videoTitle:180,formula:600,text:350});
export function readImportJSON(raw,{max=JSON_LIMITS.reelBytes,label='JSON'}={}){
 if(typeof raw!=='string')return raw;
 if(raw.length>max)throw Error(label+': fayl juda katta (maksimum '+max+' belgi).');
 let s=raw.replace(/^\uFEFF/,'').trim();
 const fenced=s.match(/^\x60{3}(?:json|txt)?[ \t]*\r?\n([\s\S]*?)\r?\n\x60{3}$/i);
 if(fenced)s=fenced[1];
 try{return JSON.parse(s);}catch{throw Error(label+': JSON sintaksisi xato. To‘liq JSON faylini yuklang.');}
}
export function isImportRecord(v){return v!==null&&typeof v==='object'&&!Array.isArray(v);}
export function importInteger(v){
 return typeof v==='string'&&/^(0|[1-9]\d{0,8})$/.test(v.trim())?Number(v.trim()):v;
}
export function importText(value,min,max,label){
 if(typeof value!=='string'||value.trim().length<min)throw Error(label+' bo‘sh yoki yetarli emas (kamida '+min+' belgi).');
 const s=value.trim();
 if(s.length>max)throw Error(label+': '+s.length+' belgi, maksimum '+max+'.');
 return s;
}
// Canonical + alias with different values is ambiguous, even if one is blank.
export function aliasText(row,key,aliases,label=key){
 if(!isImportRecord(row))return row;
 const found=[key,...aliases].filter(k=>Object.hasOwn(row,k));
 if(!found.length)return row;
 const values=found.map(k=>row[k]);
 const comparable=v=>typeof v==='string'?v.trim():v;
 if(values.some(v=>comparable(v)!==comparable(values[0])))throw Error(label+': '+found.join(', ')+' maydonlari mos emas.');
 const out={...row,[key]:values[0]};
 for(const k of aliases)delete out[k];
 return out;
}
export function normalizeReelProject(project){
 if(!isImportRecord(project))return project;
 return {...project,schemaVersion:importInteger(project.schemaVersion),fps:importInteger(project.fps),scenes:Array.isArray(project.scenes)?project.scenes.map((s,si)=>{
  if(!isImportRecord(s))return s;
  return {...s,objects:Array.isArray(s.objects)?s.objects.map((o,oi)=>{
   if(o?.type==='formula')return aliasText(o,'value',['latex','formula','text'],'Sahna '+(si+1)+' · '+(o.id??oi+1)+' · Formula');
   if(o?.type==='text')return aliasText(o,'value',['text'],'Sahna '+(si+1)+' · '+(o.id??oi+1)+' · Matn');
   return o;
  }):s.objects,animations:Array.isArray(s.animations)?s.animations.map((a,ai)=>{
   const label='Sahna '+(si+1)+' · animatsiya '+(ai+1);
   return aliasText(aliasText(a,'target',['targetId'],label),'action',['type'],label);
  }):s.animations};
 }):project.scenes};
}

export function reelTextContract(){return 'REQUIRED CONTENT KEY: formula objects use "value" (LaTeX string, max '+JSON_LIMITS.formula+' characters); text objects use "value" (plain string, max '+JSON_LIMITS.text+' characters, only where text is allowed). Example: '+JSON.stringify({id:'f1',type:'formula',position:{x:.5,y:.4},size:.24,color:'ink',value:'\\frac{1}{2}'})+'. Never omit value; use value rather than latex, formula or text. Import accepts unambiguous legacy aliases, but generated JSON must use value. Video title max '+JSON_LIMITS.videoTitle+' characters.';}
