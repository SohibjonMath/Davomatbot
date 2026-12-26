export const voiceCoverage=(project,files={})=>project.scenes.filter(s=>Object.hasOwn(files,s.id)&&files[s.id] instanceof Blob&&files[s.id].size>0).length;
export function audible(buffer){
 if(!buffer||!Number.isFinite(buffer.duration)||buffer.duration<=0)return false;
 for(let c=0;c<buffer.numberOfChannels;c++){
  const data=buffer.getChannelData(c);
  for(let i=0;i<data.length;i++)if(Math.abs(data[i])>.003)return true;
 }
 return false;
}
export async function fillNarration(project,files,decoded,{signal,progress,decode,resolve,onScene}={}){
 const next={...files},buffers={...decoded};let done=project.scenes.filter(s=>audible(buffers[s.id])).length;
 for(const scene of project.scenes){
  signal?.throwIfAborted();if(audible(buffers[scene.id]))continue;
  if(!scene.narration?.trim())throw Error('Sahna '+scene.id+' uçun ovoz matni yöq.');
  progress?.(done,project.scenes.length);
  const result=await resolve(scene);
  if(!(result?.file instanceof Blob)||result.file.size<44||result.file.size>12*1024*1024)throw Error('Ovoz fayli hajmi yoki formati xato.');
  const decoded=await decode({[scene.id]:result.file});
  const buffer=decoded[scene.id];if(!audible(buffer))throw Error('Sahna '+scene.id+' ovozi jim.');
  next[scene.id]=result.file;buffers[scene.id]=buffer;
  await onScene?.(scene.id,result.file,buffer,result.cost??null);
  progress?.(++done,project.scenes.length);signal?.throwIfAborted();
 }
 return {files:next,buffers};
}

// The same resolution is used for quote, cache, synthesis and sample playback.
const deliveryStyles=Object.freeze({hook:'visual_hook',wit:'visual_wit',wonder:'visual_wonder',encourage:'visual_encourage',explain:'visual_explain',reveal:'visual_reveal'});
// One consistent teacher identity, with a pedagogical intention per scene.
const lessonStyles=Object.freeze({problem:'lesson_intro',quiz:'lesson_question',step:'lesson_work',explanation:'lesson_explain',answer:'lesson_feedback'});
export function lessonVoiceStyle(project,scene){
 const scenes=project?.scenes??[],i=scenes.findIndex(s=>s.id===scene.id);
 if(scene.type==='answer'&&i>=0&&i===scenes.length-1)return 'lesson_summary';
 if(scene.type!=='quiz'&&scene.type!=='problem'&&i>0&&scenes[i-1].type==='quiz')return 'lesson_feedback';
 return lessonStyles[scene.type]??'lesson_explain';
}
export function sceneVoiceStyle(project,scene,selection='auto'){
 if(project?.mode==='lesson'&&['auto','live','visual'].includes(selection))return lessonVoiceStyle(project,scene);
 if(selection!=='auto'&&selection!=='visual')return selection;
 if(selection==='auto'&&project?.mode!=='visual')return 'live';
 const delivery=scene.delivery??(scene.type==='problem'||scene.type==='quiz'?'hook':scene.type==='answer'?'reveal':scene.type==='explanation'?'wonder':'explain');
 return Object.hasOwn(deliveryStyles,delivery)?deliveryStyles[delivery]:'visual_explain';
}
export function projectVoiceProfile(project,voice,selection='auto'){
 if(project?.mode==='lesson')return 'lesson-director-v1:'+voice+':'+(['auto','live','visual'].includes(selection)?'directed':selection);
 const directed=selection==='visual'||selection==='auto'&&project?.mode==='visual';
 return (directed?'visual-director-v1':'board-v3')+':'+voice+':'+(directed?'directed':selection==='auto'?'live':selection);
}
