import {JSON_LIMITS,normalizeReelProject} from './universal-json.js?v=1';
// Reels v1: JSON-only scene language shared by browser and server.
import {validateCourseGeometry} from './course-geometry.js?v=1';
import {validateDiagram} from './reels-diagrams.js?v=20261214-geometry-v1';
import {validateStereo} from './reels-stereo.js?v=20261127-notation-v41';
import {CARTOON_ASSETS,CARTOON_SETTINGS,CARTOON_POSES,cartoonSocket} from './reels-cartoon.js?v=4';
export const FORMATS=Object.freeze({'9:16':[1080,1920],'16:9':[1920,1080],'1:1':[1080,1080],'4:5':[1080,1350]});
export const THEMES=Object.freeze({
 dark:{background:'#071b38',ink:'#f5f8ff',accent:'#ffae42'},
 light:{background:'#ffffff',ink:'#092449',accent:'#d65c00'},
 board:{background:'#101110',ink:'#f4f4ed',accent:'#ffde76',hint:'#82d9dc',answer:'#f1a098'},
 geometry:{background:'#f2f6fb',ink:'#092449',accent:'#d65c00'},
 graph:{background:'#071b38',ink:'#f5f8ff',accent:'#70dfd3'},
 quiz:{background:'#14234a',ink:'#fff',accent:'#fbc750'},
 olympiad:{background:'#fdfbf3',ink:'#192c49',accent:'#bd4b12'}
});
// Safety ceilings, not narration targets. Real audio controls playback length.
export const MAX_SCENE_SECONDS=120;
export const MAX_VIDEO_MS=600000;
export const VIDEO_MODES=Object.freeze({
 reels:Object.freeze({label:'Reels',format:'9:16',maxScenes:40,maxMs:MAX_VIDEO_MS}),
 visual:Object.freeze({label:'Vizual isbot',format:'9:16',maxScenes:40,maxMs:180000}),
 lesson:Object.freeze({label:'Videodars',format:'16:9',maxScenes:180,maxMs:1800000}),
 variant:Object.freeze({label:'Variant yeçimi',format:'16:9',maxScenes:600,maxMs:3600000})
});
export const videoMode=p=>p?.mode??'reels';
export function videoLimits(p){const mode=videoMode(p);if(!Object.hasOwn(VIDEO_MODES,mode))throw Error('Video turi xato.');return VIDEO_MODES[mode];}
export function chapterEnd(p,i){const n=p.scenes[i+1];return !n||n.type==='problem'||Boolean(n.chapterId&&n.chapterId!==p.scenes[i].chapterId);}
export function chapterStarts(p){return p.scenes.flatMap((s,i)=>i===0||chapterEnd(p,i-1)?[{index:i,id:s.id,title:s.chapterTitle||(i===0?p.title:'Keyingi masala')}]:[]);}

export const MUSIC_KEY='__music';
export const VISUAL_DELIVERIES=Object.freeze(['hook','wit','wonder','encourage','explain','reveal']);
export const VISUAL_STYLE=Object.freeze({background:'#080a0f',ink:'#f8f9fc',accent:'#ffd43b',hint:'#38d9ff',answer:'#ff537d',green:'#55e6a5',violet:'#b99aff',orange:'#ff9f43',blue:'#548aff',em:112});
export const ACTIONS=['write','appear','disappear','draw','highlight','underline','strike','cancel','move','scale','rotate','replace','transform','pose','walk','leftPose'];
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,48}$/.test(v)&&!['__proto__','constructor','prototype'].includes(v);
const finite=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
const str=(v,max)=>typeof v==='string'&&v.length<=max;
const assert=(ok,m)=>{if(!ok)throw Error(m)};
const clean=(o,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]]));
const object=o=>o&&typeof o==='object'&&!Array.isArray(o);
const forbidden=/\\(?:html|href|url|include|input|require|def|gdef|newcommand|class|style|unicode|cssId|bbox|write|special)\b/i;
// Join explicitly indented additive continuations, not independent equations.
// Layout, not a character count, decides whether the full equation needs wrapping.
export function joinFormulaContinuations(objects,animations){
 const ordered=[...objects].sort((a,b)=>a.position.y-b.position.y||a.position.x-b.position.x);
 const out=[],anims=[...animations];
 for(const o of ordered){
  const prev=out.at(-1),tail=o.type==='formula'?o.value.match(/^\\(?:qquad|quad)\s*([+-][\s\S]+)$/):null;
  if(prev?.type==='formula'&&tail&&prev.color===o.color&&prev.value.includes('=')&&!/[=<>]|\\(?:leq?|geq?|approx|equiv|implies|begin|end)\b/.test(tail[1])&&prev.value.length+tail[1].length<=600){
   const associated=anims.filter(a=>[prev.id,o.id].includes(a.target)||[prev.id,o.id].includes(a.to));
   if(associated.every(a=>['write','appear'].includes(a.action))&&associated.filter(a=>a.target===prev.id).length<=1&&associated.filter(a=>a.target===o.id).length<=1){
    const a=associated.find(a=>a.target===prev.id),b=associated.find(a=>a.target===o.id);
    if((!a&&!b)||(a&&b&&b.startMs>=a.startMs+a.durationMs)){
     out[out.length-1]={...prev,value:prev.value+tail[1]};
     if(a&&b){const first=anims.indexOf(a),second=anims.indexOf(b);anims[first]={...a,durationMs:b.startMs+b.durationMs-a.startMs};anims.splice(second,1);}
     continue;
    }
   }
  }
  out.push(o);
 }
 return {objects:out,animations:anims};
}

// Remove only a leading exercise identifier, not quantities, decimals or a/b subquestions.
export function stripQuestionNumber(value){
 return String(value??'').trim().replace(/^(?:(?:masala|savol|topshiriq|topşiriq)\s*(?:№|#)?\s*\d+\s*[:.)\-–—]?\s*|\d+\s*[-–—]\s*(?:masala|savol|topshiriq|topşiriq)\b\s*[:.)\-–—]?\s*|(?:№|#)\s*\d+\s*[:.)\-–—]?\s*|\d+[.)](?:\s+|$))/iu,'').trim();
}
// Legacy projects remain readable/editable, but their source images cannot enter a new video.
export function questionNeedsRewrite(project){
 return project.scenes.some(s=>s.type==='problem'&&(
  s.objects.some(o=>o.type==='image')||stripQuestionNumber(s.narration)!==s.narration.trim()
 ));
}
export function assertRewrittenQuestion(project){
 if(questionNeedsRewrite(project))throw Error('Savolni surat va masala raqamisiz matn, formula, çizma bilan qayta yozing. Yangi prompt bilan Gemini ZIP/JSON oling yoki Studio savol sahnasini tahrirlang.');
}

export function validateReel(input){
 input=normalizeReelProject(input);
 assert(object(input)&&input.schemaVersion===1,'Ssenariy versiyasi xato.');
 assert(str(input.title,JSON_LIMITS.videoTitle)&&input.title.trim(),'Video nomi kerak.');
 assert(input.language==='uz','Til uz bölişi kerak.');
 assert(Object.hasOwn(FORMATS,input.format)&&Object.hasOwn(THEMES,input.theme),'Format yoki andoza xato.');
 const mode=videoMode(input),limits=videoLimits(input);
 assert(mode==='reels'||input.format===limits.format,'Video turi va format mos emas.');
 if(mode==='visual')assert(input.theme==='board','Vizual isbot qora fonda bölişi kerak.');
 assert([24,30,60].includes(input.fps),'FPS xato.');
 assert(Array.isArray(input.scenes)&&input.scenes.length>=1&&input.scenes.length<=limits.maxScenes,'1–'+limits.maxScenes+' ta sahna kerak.');
 assert(str(input.answer,mode==='variant'?24000:mode==='lesson'?8000:2000),'Javob formati xato.');
 if(input.sourceQuestion!==undefined)assert(str(input.sourceQuestion,mode==='variant'?80000:mode==='lesson'?20000:4000)&&input.sourceQuestion.trim(),'Asl savol matni xato.');
 const universal=mode==='visual'&&input.universal===true;
 if(universal)assert(input.silent!==false,'Universal vizual isbot nutqsiz bölişi kerak.');
 const global=input.globalTitle!==undefined;
 if(global)assert(universal&&input.silent===true&&['math','physics','chemistry','biology'].includes(input.scienceSubject)&&typeof input.globalTitle==='string'&&input.globalTitle.trim().length>0&&input.globalTitle.trim().length<=100&&!/[\u0000-\u001f\u007f]/.test(input.globalTitle),'Global video: inglizcha sarlavha va so‘zsiz ilmiy format kerak.');
 const sceneIds=new Set();let total=0;const visual=mode==='visual',maxObjects=visual?24:mode==='lesson'?12:8,maxAnimations=visual?96:mode==='lesson'?48:32;
 const scenes=input.scenes.map((s,sceneIndex)=>{
  assert(object(s)&&id(s.id)&&s.id!==MUSIC_KEY&&!sceneIds.has(s.id),'Sahna ID xato.');sceneIds.add(s.id);
  assert(['problem','step','answer','explanation','quiz'].includes(s.type),'Sahna turi xato.');
  if(s.chapterId!==undefined)assert(id(s.chapterId),'Bölim ID xato.');
  if(s.chapterTitle!==undefined)assert(str(s.chapterTitle,180)&&s.chapterTitle.trim(),'Bölim nomi xato.');
  if(s.boardMode!==undefined)assert(mode==='lesson'&&['snapshot','continue'].includes(s.boardMode),'Dars doskasi rejimi xato.');
  assert(str(s.narration,450)&&s.narration.trim()&&str(s.subtitle??s.narration,450),'Ovoz/subtitr matni xato.');
  assert(!/\\[a-zA-Z]+|[$]/.test(s.narration),'Ovoz matnida xom LaTeX bölmasin.');
  assert(finite(s.durationMs,1000,MAX_SCENE_SECONDS*1000),'Sahna davomiyligi 1–'+MAX_SCENE_SECONDS+' soniya.');
  total+=s.durationMs;
  assert(Array.isArray(s.objects)&&s.objects.length>0&&s.objects.length<=maxObjects,'Sahna obyektlari 1–'+maxObjects+' ta.');
  const ids=new Set();
  const firstText=s.type==='problem'?[...s.objects].filter(o=>o?.type==='text'&&object(o.position)).sort((a,b)=>a.position.y-b.position.y||a.position.x-b.position.x)[0]:null;
  const objects=s.objects.map((o,objectIndex)=>{try{
   assert(object(o)&&id(o.id)&&!ids.has(o.id),'Obyekt ID xato.');ids.add(o.id);
   assert(['text','formula','polyline','circle','graph','image','plot','revolution','stereo','cartoon','numberline','geometry'].includes(o.type),'Qöllanmaydigan obyekt.');
   assert(object(o.position)&&finite(o.position.x,.08,.92)&&finite(o.position.y,.12,.78),'Joylashuv xavfsiz hududdan taşqarida.');
   assert(finite(o.size,.04,.85),'Obyekt ölçami xato.');
   assert((visual?Object.hasOwn(VISUAL_STYLE,o.color)&&!['background','em'].includes(o.color):['ink','accent','hint','answer'].includes(o.color)),'Rang xato.');
   const out={...clean(o,['id','type','size','color']),position:clean(o.position,['x','y'])};
   if(visual){
    if(o.fontSize!==undefined){assert(['text','formula'].includes(o.type)&&finite(o.fontSize,28,160),'Şrift ölçami xato.');out.fontSize=o.fontSize;}
    if(o.boxed!==undefined){assert(o.type==='formula'&&typeof o.boxed==='boolean','Formula ramkasi xato.');out.boxed=o.boxed;}
    if(o.follow!==undefined){assert(o.type==='formula'&&typeof o.follow==='string'&&o.follow!==o.id,'Belgi boğlanişi xato.');out.follow=o.follow;}
    if(o.fillOpacity!==undefined){assert(['polyline','circle'].includes(o.type)&&finite(o.fillOpacity,0,1),'Böyoq şaffofligi xato (0–1).');out.fillOpacity=o.fillOpacity;}
    if(o.lineWidth!==undefined){assert(['polyline','circle','graph'].includes(o.type)&&finite(o.lineWidth,1,12),'Çiziq qalinligi xato.');out.lineWidth=o.lineWidth;}
    if(o.rotation!==undefined){assert(finite(o.rotation,-360,360),'Burçak xato.');out.rotation=o.rotation;}
   }
   if(o.type==='text'||o.type==='formula'){
    assert(str(o.value,o.type==='formula'?JSON_LIMITS.formula:JSON_LIMITS.text)&&o.value.trim(),'Matn/formula böş.');
    assert(o.type!=='formula'||!forbidden.test(o.value),'LaTeX buyrug‘i taqiqlangan.');
    out.value=o===firstText?stripQuestionNumber(o.value):o.value;
    if(mode==='lesson'&&s.type!=='quiz'&&o.boardNote===true&&o.color!=='answer')out.boardNote=true;
   }else if(o.type==='image'){
    assert(typeof o.asset==='string'&&o.asset.length<=200&&o.asset.split('/').every(p=>/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(p))&&/\.(png|jpe?g)$/i.test(o.asset),'Rasm fayli nomi xato.');
    out.asset=o.asset;if(o.source===true){assert(sceneIndex===0&&s.type==='problem','Asl savol surati birinchi savol sahnasida bölişi kerak.');out.source=true;}
   }else if(o.type==='cartoon'){
    assert(visual&&(global||!universal&&input.silent===false)&&['math','physics','chemistry','biology'].includes(input.scienceSubject),'Multfilm obyekti ilmiy videoda ishlatiladi.');
    assert(CARTOON_ASSETS.includes(o.rig),'Multfilm obyekti xato.');out.rig=o.rig;
    if(o.facing!==undefined){assert(o.facing===1||o.facing===-1,'Personaj yo‘nalishi xato.');out.facing=o.facing;}
    if(o.pose!==undefined){assert(CARTOON_POSES.includes(o.rig)&&finite(o.pose,0,1),'Multfilm pozasi xato.');out.pose=o.pose;}
    if(o.leftPose!==undefined){assert(o.rig==='boy'&&finite(o.leftPose,0,1),'Chap qo‘l pozasi xato.');out.leftPose=o.leftPose;}
    if(o.expression!==undefined){assert(o.rig==='boy'&&['curious','surprised','thinking','happy'].includes(o.expression),'Yuz ifodasi xato.');out.expression=o.expression;}
    if(o.attachTo!==undefined||o.socket!==undefined){assert(['can','bottle','apple','soap'].includes(o.rig)&&id(o.attachTo)&&o.attachTo!==o.id&&['leftHand','rightHand'].includes(o.socket),'Qo‘lga biriktirish xato.');out.attachTo=o.attachTo;out.socket=o.socket;}
   }else if(o.type==='stereo'){
    Object.assign(out,validateStereo(o));
   }else if(o.type==='geometry'){
    out.diagramSpec=validateCourseGeometry(o.diagramSpec);
   }else if(o.type==='plot'||o.type==='revolution'||o.type==='numberline'){
    Object.assign(out,validateDiagram(o));
   }else if(o.type==='circle'){
    assert(finite(o.radius,.05,.5),'Radius xato.');out.radius=o.radius;if(o.fill!==undefined){assert(typeof o.fill==='boolean','Aylana böyoği xato.');out.fill=o.fill;}
   }else{
    assert(Array.isArray(o.points)&&o.points.length>=2&&o.points.length<=400,'Nuqtalar xato.');
    out.points=o.points.map(p=>{assert(Array.isArray(p)&&p.length===2&&p.every(n=>finite(n,-1,1)),'Koordinata xato.');return [...p]});
    if(o.type==='polyline'){out.closed=Boolean(o.closed);out.fill=Boolean(o.fill)&&out.closed;out.dashed=Boolean(o.dashed);}
   }
   return out;
  }catch(e){throw Error('Sahna '+(sceneIndex+1)+' · '+(id(o?.id)?o.id:'obyekt '+(objectIndex+1))+': '+e.message);}});
  for(const o of objects.filter(o=>o.follow)){const parent=objects.find(p=>p.id===o.follow);assert(parent&&['polyline','circle','graph','plot','revolution','stereo','numberline','geometry'].includes(parent.type),'Belgi sahnadagi çizmaga boğlanişi kerak.');}
  for(const o of objects.filter(o=>o.attachTo)){const parent=objects.find(p=>p.id===o.attachTo);assert(parent?.type==='cartoon'&&parent.rig==='boy'&&!parent.attachTo,'Buyum sahnadagi personaj qo‘liga biriktirilishi kerak.');}
  assert(Array.isArray(s.animations)&&s.animations.length<=maxAnimations,'Animatsiya soni xato.');
  const animations=s.animations.map((a,animationIndex)=>{try{
   assert(object(a),'Animatsiya obyekt bo‘lishi kerak.');
   assert(ids.has(a.target),'target: shu sahnadagi obyekt ID si kerak.');
   assert(ACTIONS.includes(a.action),'action: qo‘llanmaydigan animatsiya amali.');
   assert(finite(a.startMs,0,s.durationMs)&&finite(a.durationMs,0,s.durationMs)&&a.startMs+a.durationMs<=s.durationMs,'Animatsiya vaqti xato.');
   if(['move','scale','rotate'].includes(a.action)){
    assert(finite(a.x,-1,visual&&a.action==='scale'?1.6:1)&&finite(a.y,-1,1),'Animatsiya parametri xato.');
    if(a.action==='scale')assert(a.x>=.25,'Masshtab xato.');
   }
   const attached=objects.find(o=>o.id===a.target&&o.attachTo);if(attached)assert(!['move','walk','pose','leftPose'].includes(a.action),'Qo‘lga biriktirilgan buyum personaj bilan harakatlanadi.');
   if(a.action==='leftPose'){const target=objects.find(o=>o.id===a.target);assert(target?.type==='cartoon'&&target.rig==='boy'&&a.durationMs>0&&finite(a.x,0,1),'Chap qo‘l harakati xato.');}
   if(a.action==='pose'||a.action==='walk'){const target=objects.find(o=>o.id===a.target);assert(target?.type==='cartoon'&&a.durationMs>0&&(a.action==='pose'?CARTOON_POSES.includes(target.rig)&&finite(a.x,0,1):target.rig==='boy'&&Number.isInteger(a.x)&&finite(a.x,1,12)),'Multfilm harakati xato.');}
   if(['replace','transform'].includes(a.action))assert(ids.has(a.to)&&a.to!==a.target,'Almaştiriş nishoni xato.');
   return clean(a,['target','action','startMs','durationMs','x','y','to']);
  }catch(e){throw Error('Sahna '+(sceneIndex+1)+' ('+s.id+') · animatsiya '+(animationIndex+1)+(id(a?.target)?' · '+a.target:'')+': '+e.message);}});
  if(global)assert(s.narration==='Visual demonstration.'&&s.subtitle===''&&s.syncToVoice!==true,'Global videoda nutq va subtitr bo‘lmasin.');
  if(universal){
   const mathLabel=v=>typeof v!=='string'||(!/\\(?:text\w*|mbox|hbox|operatorname|mathrm|mathbf|mathsf|mathtt)\b/i.test(v)&&!/[\p{L}]{3,}/u.test(v.replace(/\\[a-zA-Z]+/g,'')));
   for(const o of objects){assert(o.type!=='text','Universal videoda matn obyektlari taqiqlangan.');if(o.type==='formula')assert(mathLabel(o.value),'Universal formulada sözli izoh bölmasin.');for(const list of [o.curves,o.regions,o.marks,o.parts])for(const item of list||[])assert(mathLabel(item.label),'Çizmada faqat matematik belgi ishlating.');}
  }
  if(mode==='visual')assert(objects.every(o=>o.type!=='image'),'Vizual isbotda faqat vektor va matematik obyektlar ishlatiladi.');
  const removed=new Set(objects.filter(o=>o.type==='text'&&!o.value).map(o=>o.id));
  const kept=objects.filter(o=>!removed.has(o.id));
  assert(kept.length>0,'Savol raqamidan taşqari haqiqiy matn yoki çizma kerak.');
  const joined=joinFormulaContinuations(kept,animations.filter(a=>!removed.has(a.target)&&!removed.has(a.to)));
  assert(joined.objects.filter(o=>o.source===true).length<=1,'Bitta asl savol surati kerak.');
  for(const field of ['boardAnchor','boardResult'])if(s[field]!==undefined){const target=joined.objects.find(o=>o.id===s[field]);assert(mode==='lesson'&&target&&['formula','text'].includes(target.type)&&(s.type!=='quiz'||field==='boardAnchor'&&target.color!=='answer'),'Dars doskasi matematik bog‘lanishi xato: '+field);}
  if(visual&&s.delivery!==undefined)assert(VISUAL_DELIVERIES.includes(s.delivery),'Nutq kayfiyati xato.');
  let sounds;
  if(visual&&s.sounds!==undefined){assert(Array.isArray(s.sounds)&&s.sounds.length<=8,'Ovoz effekti soni xato.');sounds=s.sounds.map(e=>{assert(object(e)&&['swish','click','chime'].includes(e.kind)&&finite(e.atMs,0,s.durationMs-250),'Ovoz effekti xato.');return clean(e,['kind','atMs']);});}
  if(visual&&s.syncToVoice!==undefined)assert(typeof s.syncToVoice==='boolean','Ovozga moslaş parametri xato.');
  let camera;
  if(visual&&s.camera!==undefined){
   assert(object(s.camera),'Kamera xato.');const pose=v=>{assert(object(v)&&finite(v.x,0,1)&&finite(v.y,0,1)&&finite(v.zoom,1,1.35),'Kamera koordinatasi xato.');return clean(v,['x','y','zoom']);};
   camera={from:pose(s.camera.from),to:pose(s.camera.to)};
  }
  if(s.setting!==undefined)assert(visual&&(global||!universal&&input.silent===false)&&['math','physics','chemistry','biology'].includes(input.scienceSubject)&&CARTOON_SETTINGS.includes(s.setting),'Multfilm muhiti xato.');
  return {...(s.setting?{setting:s.setting}:{}),...(sounds?{sounds}:{}),...(visual&&s.syncToVoice!==undefined?{syncToVoice:s.syncToVoice}:{}),...(visual&&s.delivery?{delivery:s.delivery}:{}),...(camera?{camera}:{}),...clean(s,['id','type','narration','durationMs','chapterId',...(mode==='lesson'?['boardMode','boardAnchor','boardResult']:[])]),...(s.chapterTitle?{chapterTitle:stripQuestionNumber(s.chapterTitle)||'Masala'}:{}),subtitle:s.subtitle??s.narration,...(mode==='visual'?{objects:kept,animations:animations.filter(a=>!removed.has(a.target)&&!removed.has(a.to))}:joined)};
 });
 assert(total<=limits.maxMs,'Bitta video '+limits.maxMs/60000+' daqiqadan oşmasin.');
 const out={...clean(input,['schemaVersion','title','language','format','theme','fps','answer','sourceQuestion']),title:stripQuestionNumber(input.title)||'Matematik masala',mode,scenes,...(mode==='visual'?{silent:input.silent!==false}:{})};
 if(universal)out.universal=true;
 if(global)out.globalTitle=input.globalTitle.trim();
 if(input.scienceSubject!==undefined){assert(visual&&['math','physics','chemistry','biology'].includes(input.scienceSubject),'Ilmiy video fani xato.');out.scienceSubject=input.scienceSubject;if(out.silent===false)assertNarratedScience(out);}
 if(input.scienceStoryVersion!==undefined){assert([7,8].includes(input.scienceStoryVersion)&&narratedScience(out)&&!out.universal,'Ilmiy hikoya versiyasi xato.');out.scienceStoryVersion=input.scienceStoryVersion;}
 if(mode==='visual'&&input.cinematic!==undefined){assert(typeof input.cinematic==='boolean','Video kirish/yakun sozlamasi xato.');out.cinematic=input.cinematic;}
 if(input.musicTrack!==undefined){
  const track=input.musicTrack;
  assert(object(track)&&finite(track.startMs,0,180000)&&finite(track.volume,0,1)&&(track.loop===undefined||typeof track.loop==='boolean'),'Musiqa sozlamasi xato.');
  out.musicTrack=clean(track,['startMs','volume','loop']);
 }
 if(mode==='visual'&&input.soundtrack!==undefined){assert(object(input.soundtrack)&&typeof input.soundtrack.music==='boolean'&&typeof input.soundtrack.effects==='boolean','Fon ovozi xato.');out.soundtrack=clean(input.soundtrack,['music','effects']);}
 if(out.sourceQuestion!==undefined){out.sourceQuestion=stripQuestionNumber(out.sourceQuestion);if(!out.sourceQuestion)delete out.sourceQuestion;}
 return out;
}
export function timeline(project,audioDurations={}){
 const maxMs=videoLimits(project).maxMs;
 let cursor=0;const rows=project.scenes.map(scene=>{
  const seconds=Object.hasOwn(audioDurations,scene.id)?audioDurations[scene.id]:0;
  assert(finite(seconds,0,MAX_SCENE_SECONDS),'Sahna '+scene.id+' ovoz davomiyligi xato yoki '+MAX_SCENE_SECONDS+' soniyadan uzun.');
  const voiceEnd=Math.ceil(seconds*1000),lesson=project.mode==='lesson',timed=lesson&&scene.objects.every(o=>scene.animations.some(a=>a.target===o.id&&['write','draw','appear'].includes(a.action)));
  const animEnd=lesson?Math.max(0,...scene.animations.map(a=>a.startMs+a.durationMs)):0;
  let duration=Math.max(scene.durationMs,voiceEnd+150),motionMs=project.mode==='visual'&&scene.syncToVoice&&seconds>0?(narratedScience(project)?duration:Math.min(duration,Math.max(1000,voiceEnd+150))):undefined;
  if(lesson&&seconds>0){
   if(scene.type==='quiz'){duration=Math.max(scene.durationMs,Math.max(voiceEnd,timed?animEnd:scene.durationMs)+6000);motionMs=scene.durationMs;}
   else if(timed){duration=Math.max(1000,voiceEnd+650,animEnd+900);motionMs=scene.durationMs;}
  }
  const row={scene,startMs:cursor,durationMs:duration,endMs:cursor+duration,...(motionMs?{motionMs}:{})};cursor+=duration;
  if(cursor>maxMs)throw Error('Ovoz bilan video '+maxMs/60000+' daqiqadan oşmasin. Loyihani qismlarga böling.');return row;
 });
 let shift=0,spare=maxMs-cursor;
 for(const [i,row] of rows.entries()){
  row.startMs+=shift;row.endMs+=shift;
  if(row.scene.type==='answer'&&chapterEnd(project,i)){
   const hold=Math.min(project.mode==='visual'&&project.cinematic?2200:3000,spare);if(hold>0){row.activeMs=row.durationMs;row.durationMs+=hold;row.endMs+=hold;shift+=hold;spare-=hold;}
  }
 }
 return rows;
}
export function cinematicFade(project,ms,totalMs,tailMs=2200){
 if(project.mode!=='visual'||!project.cinematic)return 0;
 const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
 const outro=Math.min(1000,Math.max(0,tailMs));
 return Math.max(1-smooth(ms/500),outro?1-smooth((totalMs-ms)/outro):0);
}
export function frameAt(project,ms,rows=timeline(project)){
 const t=Math.max(0,Math.min(ms,rows.at(-1).endMs-.001));
 let lo=0,hi=rows.length-1;while(lo<hi){const mid=(lo+hi)>>1;if(t<rows[mid].endMs)hi=mid;else lo=mid+1;}const row=rows[lo];
 const local=Math.min(row.scene.durationMs,(t-row.startMs)*row.scene.durationMs/(row.motionMs??row.activeMs??row.durationMs));
 const states=row.scene.objects.map(o=>({...o,...(o.type==='cartoon'&&o.rig==='boy'?{lifeMs:t-row.startMs}:{}),alpha:1,progress:1,dx:0,dy:0,zoom:1,angle:project.mode==='visual'?(o.rotation||0)*Math.PI/180:0,highlight:false,mark:''}));
 const map=new Map(states.map(o=>[o.id,o]));
 for(const a of row.scene.animations){
  const o=map.get(a.target),raw=a.durationMs===0?Number(local>=a.startMs):Math.max(0,Math.min(1,(local-a.startMs)/a.durationMs)),p=project.mode==='visual'&&['move','scale','rotate','appear','disappear','transform','replace'].includes(a.action)?raw*raw*(3-2*raw):raw;
  if(['appear','write','draw'].includes(a.action)){o.alpha=project.mode==='visual'&&a.action!=='appear'?Number(p>0):p;if(a.action!=='appear')o.progress=p;}
  if(a.action==='disappear')o.alpha*=1-p;
  if(a.action==='highlight')o.highlight=local>=a.startMs&&p<1;
  if(['underline','strike','cancel'].includes(a.action)&&local>=a.startMs)o.mark=a.action;
  if(a.action==='move'){o.dx+=a.x*p;o.dy+=a.y*p;}
  if(['pose','leftPose'].includes(a.action)&&local>=a.startMs){const key=a.action,start=o[key]??0;o[key]=start+(a.x-start)*raw*raw*(3-2*raw);}
  if(a.action==='walk'&&local>=a.startMs&&raw<1)o.gait=raw*a.x*2*Math.PI;
  if(a.action==='scale')o.zoom*=1+(a.x-1)*p;
  if(a.action==='rotate')o.angle+=a.x*Math.PI*p;
  if(['replace','transform'].includes(a.action)){o.alpha*=1-p;map.get(a.to).alpha*=p;}
 }
 // Attached props share the animated hand position, mirroring, rotation and zoom.
 if(project.mode==='visual'){const [W,H]=FORMATS[project.format];for(const o of states){if(!o.attachTo)continue;const parent=map.get(o.attachTo),anchor=cartoonSocket(parent,o.socket),x=anchor.x*parent.size*W*parent.zoom,y=anchor.y*parent.size*W*parent.zoom,cs=Math.cos(parent.angle),sn=Math.sin(parent.angle);o.dx=parent.position.x+parent.dx+(x*cs-y*sn)/W-o.position.x;o.dy=parent.position.y+parent.dy+(x*sn+y*cs)/H-o.position.y;o.alpha*=parent.alpha;o.zoom*=parent.zoom;o.angle+=parent.angle;}}
 // Anchor labels in physical canvas coordinates, not normalized coordinate space.
 if(project.mode==='visual'){const [W,H]=FORMATS[project.format];for(const o of states){if(!o.follow)continue;const p=map.get(o.follow);if(!p)continue;const angle=p.angle-(p.rotation||0)*Math.PI/180,cs=Math.cos(angle),sn=Math.sin(angle),x=(o.position.x-p.position.x)*W*p.zoom,y=(o.position.y-p.position.y)*H*p.zoom;o.dx+=p.position.x+p.dx+(x*cs-y*sn)/W-o.position.x;o.dy+=p.position.y+p.dy+(x*sn+y*cs)/H-o.position.y;o.alpha*=p.alpha;}}
 const camera=row.scene.camera;let view;
 if(project.mode==='visual'&&camera){const t=Math.max(0,Math.min(1,local/row.scene.durationMs)),p=t*t*(3-2*t);view=Object.fromEntries(['x','y','zoom'].map(k=>[k,camera.from[k]+(camera.to[k]-camera.from[k])*p]));}
 return {row,states,local,...(view?{view}:{})};
}
const pad=(n,l=2)=>String(n).padStart(l,'0');
export function subtitleFile(rows){
 const stamp=ms=>pad(Math.floor(ms/3600000))+':'+pad(Math.floor(ms/60000)%60)+':'+pad(Math.floor(ms/1000)%60)+','+pad(Math.floor(ms)%1000,3);
 return rows.map((r,i)=>[i+1,stamp(r.startMs)+' --> '+stamp(r.endMs),r.scene.subtitle.replace(/\r/g,''),''].join('\n')).join('\n');
}
// Exact integer-only linear equations. No general AI result is certified here.
export function localLinear(source,format='9:16',theme='board',fps=30,mode='reels'){
 source=stripQuestionNumber(source);
 const m=source.replace(/\s+/g,'').match(/^([+-]?\d{1,5})x([+-]\d{1,5})=([+-]?\d{1,6})$/);
 if(!m)return null;
 const [a,b,c]=m.slice(1).map(Number);if(a===0||(c-b)%a!==0)return null;
 const x=(c-b)/a;
 const formulas=[source.trim(),a+'x='+c+(b<0?'+'+(-b):'-'+b),a+'x='+(c-b),'x='+x];
 const spokenA=a===1?'iks':a===-1?'minus iks':a+' iks';
 const narration=['Tenglamani yeçamiz. '+spokenA+(b<0?' minus '+Math.abs(b):' plyus '+b)+' teng '+c+'. Iksning qiymatini topişimiz kerak.','Avval özgarmas hadni ajratamiz. Tenglik saqlanişi uçun ikkala tomonda bir xil amalni bajaramiz.','Endi öng tomondagi sonlarni hisoblaymiz. Şunda iks oldidagi koeffitsiyent bilan qoladi.','Iksning özini topiş uçun ikkala tomonni '+a+' ga bölamiz. Javob: iks teng '+x+'.'];
 return validateReel({schemaVersion:1,title:'Çiziqli tenglama',language:'uz',format,theme,fps,mode,answer:'x='+x,sourceQuestion:source.trim(),scenes:formulas.map((value,i)=>({id:'s'+i,type:i===0?'problem':i===3?'answer':'step',narration:narration[i],subtitle:narration[i],durationMs:4000,objects:[{id:'eq',type:'formula',value,position:{x:.5,y:.43},size:.82,color:'ink'}],animations:[{target:'eq',action:'write',startMs:0,durationMs:850}]}))});
}

export function combineVideoProjects(items,{title='Variant yeçimi',fps=30,voiceProfile=null}={}){
 assert(Array.isArray(items)&&items.length>=2&&items.length<=60,'Birlaştiş uçun 2–60 ta loyiha tanlang.');
 const scenes=[],files=Object.create(null),assets=Object.create(null),answers=[],sources=[];
 for(const [index,item] of items.entries()){
  const p=validateReel(item.project);assertRewrittenQuestion(p);assert(p.mode!=='visual','Vizual isbotni doska variantiga birlaştirib bölmaydi.');
  const prefix='p'+(index+1)+'-',assetMap=new Map(),chapters=chapterStarts(p);let chapter=0;
  for(const [j,s] of p.scenes.entries()){
   if(chapters[chapter+1]?.index===j)chapter++;
   const id=prefix+'s'+(j+1),objects=s.objects.map(o=>{
    if(o.type!=='image')return o;
    if(!assetMap.has(o.asset)){
     const ext=o.asset.match(/\.(png|jpe?g)$/i)[0].toLowerCase(),name=prefix+'asset'+(assetMap.size+1)+ext;
     assert(Object.hasOwn(item.assets||{},o.asset),'Çizma topilmadi: '+o.asset);assets[name]=item.assets[o.asset];assetMap.set(o.asset,name);
    }
    return {...o,asset:assetMap.get(o.asset)};
   });
   const {boardMode,boardAnchor,boardResult,...variantScene}=s;
   scenes.push({...variantScene,id,objects,chapterId:prefix+'c'+(chapter+1),chapterTitle:s.chapterTitle||chapters[chapter].title});
   if(voiceProfile&&item.voiceProfile===voiceProfile&&Object.hasOwn(item.files||{},s.id))files[id]=item.files[s.id];
  }
  answers.push(p.answer);sources.push(p.sourceQuestion||p.title);
 }
 const project=validateReel({schemaVersion:1,title,language:'uz',mode:'variant',format:'16:9',theme:'board',fps,answer:answers.join('\n'),sourceQuestion:sources.join('\n\n'),scenes});
 return {project,files,assets,voiceProfile,approved:false,scenarioCost:0,voiceCost:0};
}

// New weekly science packages need actual narration, not the old wordless placeholder.
export function assertNarratedScience(project){
 assert(project.mode==='visual'&&project.silent===false&&!project.universal,'Haftalik ilmiy video ovozli bo‘lishi kerak. Yangi video prompti bilan qayta yarating.');
 for(const [i,s] of project.scenes.entries()){
  assert(s.narration.trim().split(/\s+/).length>=3&&!/^visual demonstration[.!]?$/i.test(s.narration.trim()),'Sahna '+(i+1)+': haqiqiy o‘zbekcha ovoz matni kerak.');
  assert(s.subtitle.trim()&&Array.from(s.subtitle).length<=72,'Sahna '+(i+1)+': 1–72 belgili qisqa subtitr kerak.');
 }
 return project;
}
export const narratedScience=p=>p?.mode==='visual'&&p.silent===false&&!!p.scienceSubject;

export const SCIENCE_CTA="Qiziq bo‘ldimi? Layk bosing va UstozOne’ga obuna bo‘ling!";
export const globalScience=p=>p?.mode==='visual'&&p.universal===true&&p.silent===true&&!!p.scienceSubject&&!!p.globalTitle;
export function assertGlobalScience(project){
 assert(globalScience(project),'Global so‘zsiz ilmiy video va inglizcha sarlavha kerak.');
 const scenes=project.scenes,total=scenes.reduce((n,s)=>n+s.durationMs,0);
 assert(scenes.length>=2&&scenes.length<=12&&total>=15000&&total<=45000,'Global hikoya 15–45 soniya, 2–12 sahna bo‘lsin.');
 assert(scenes.at(-1).type==='answer'&&scenes.every(s=>s.narration==='Visual demonstration.'&&s.subtitle===''&&!s.syncToVoice),'Global hikoya matnsiz, yakuni javob sahnasi bo‘lsin.');
 assert(scenes[0].animations.some(a=>['move','rotate','scale','pose','walk','leftPose','transform','replace','draw'].includes(a.action)&&a.durationMs>0&&a.startMs<=250),'Birinchi sahnada 250 ms ichida ma’noli harakat boshlansin.');
 return project;
}
export function assertScienceStory(project,{requireDeep=false,requireCurrent=false}={}){
 if(globalScience(project))return assertGlobalScience(project);
 assertNarratedScience(project);
 const scenes=project.scenes,first=scenes[0],last=scenes.at(-1),total=scenes.reduce((sum,s)=>sum+s.durationMs,0);
 const deep=project.scienceStoryVersion===7,natural=project.scienceStoryVersion===8;
 if(requireCurrent)assert(natural,'Yangi V8 hikoya promptini nusxalab, videoni qayta yarating.');
 if(requireDeep)assert(deep||natural,'Haftalik ilmiy video uchun yangi V7 promptni nusxalab, batafsil hikoya yarating.');
 assert(natural?scenes.length>=5&&scenes.length<=12:deep?scenes.length>=8&&scenes.length<=12:scenes.length>=5&&scenes.length<=8,natural?'V8 ilmiy video 5–12 sahnadan iborat bo‘lsin.':deep?'V7 ilmiy video 8–12 ta izchil sahnadan iborat bo‘lsin.':'Eski ilmiy video 5–8 ta izchil sahnadan iborat bo‘lsin.');
 assert(first.type==='problem'&&first.delivery==='hook'&&first.narration.includes('?'),'Birinchi sahnada hayratli hayotiy savol bo‘lishi kerak.');
 assert(total>=(natural?35000:deep?65000:40000)&&total<=(natural||deep?110000:60000)&&scenes.every(s=>s.durationMs>=5000&&s.durationMs<=15000),natural?'V8 hikoya 35–110 soniya, sahnalar 5–15 soniya bo‘lsin.':deep?'V7 ilmiy hikoya 65–110 soniya, sahnalar 5–15 soniya bo‘lsin.':'Eski ilmiy hikoya 40–60 soniya, sahnalar 5–15 soniya bo‘lsin.');
 assert(scenes.every(s=>s.syncToVoice===true),'Har bir ilmiy sahnada ovoz sinxronizatsiyasi yoqilgan bo‘lsin.');
 const norm=s=>String(s).replace(/[‘’ʻʼ']/g,"'").replace(/\s+/g,' ').trim().toLowerCase();
 assert(last.type==='answer'&&last.delivery==='encourage'&&norm(last.narration)===norm(SCIENCE_CTA)&&norm(last.subtitle)===norm('Layk bosing va obuna bo‘ling!'),'Oxirgi sahnada UstozOne uchun ovozli layk va obuna chaqirig‘i bo‘lishi kerak.');
 if(deep){
  const words=s=>s.narration.trim().split(/\s+/).length;
  const count=scenes.reduce((n,s)=>n+words(s),0);
  assert(count>=105&&count<=175,'V7 hikoyada 105–175 ta so‘z kerak; sabablarni bosqichma-bosqich tushuntiring.');
  assert(scenes.every(s=>words(s)<=s.durationMs*.0022),'Nutq shoshilinch: sahna vaqtini matnga moslang (ko‘pi bilan 2,2 so‘z/soniya).');
  const explanations=scenes.slice(1,-2).filter(s=>s.type==='explanation');
  assert(new Set(explanations.map(s=>norm(s.narration))).size>=3,'Kamida uchta turli ilmiy tushuntirish sahnasi kerak.');
  assert(scenes.at(-2).type==='answer','Obuna chaqirig‘idan oldin hayotiy savolga javob bering.');
 }
 if(natural){
  assert(scenes.every(s=>s.narration.trim().split(/\s+/).length<=s.durationMs*.0022),'Nutq shoshilinch: sahna vaqtini matnga moslang (ko‘pi bilan 2,2 so‘z/soniya).');
  assert(scenes.slice(1,-2).some(s=>s.type==='explanation'),'Savolning sababini tushuntiradigan sahna kerak.');
  assert(scenes.at(-2).type==='answer','Obuna chaqirig‘idan oldin hayotiy savolga javob bering.');
 }
 return project;
}
