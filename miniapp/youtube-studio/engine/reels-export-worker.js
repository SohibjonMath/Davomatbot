import {drawFrame} from './reels-render.js?v=20261214-geometry-v1&courseBrand=1&adaptive=1&sharp=1&naturalVoice=1&lessonState=1';
import {validateReel} from './reels-model.js?v=20261214-geometry-v1&adaptive=1&lessonState=1';
import {loadEncoder} from './reels-export-check.js?v=20261127-notation-v41';
let audioReply=null;
self.onmessage=async({data})=>{
 if(data.type==='audio-data'){if(audioReply&&audioReply.index===data.index){const reply=audioReply;audioReply=null;reply.resolve(data.samples);}return;}
 const images=new Map([...data.bitmaps,...(data.strokes||[])]);let output;
 try{
  const project=validateReel(data.project),fps=project.fps;
  if(!self.VideoEncoder||!self.OffscreenCanvas)throw Error('WebCodecs mavjud emas.');
  const lib=await loadEncoder();
  const canvas=new OffscreenCanvas(data.width,data.height);
  output=new lib.Output({format:new lib.Mp4OutputFormat(),target:new lib.BufferTarget()});
  const video=new lib.CanvasSource(canvas,{codec:'avc',bitrate:data.bitrate,latencyMode:'quality'});
  output.addVideoTrack(video);
  let audio=null;
  if(data.spans?.length){
   audio=new lib.AudioSampleSource({codec:'aac',bitrate:128_000});output.addAudioTrack(audio);
  }
  await output.start();
  let failure=null;
  const audioWork=(async()=>{
   if(!audio)return;
   for(const [index,span] of data.spans.entries()){
    const samples=await new Promise(resolve=>{audioReply={index,resolve};self.postMessage({type:'audio-request',index});});
    if(samples.length!==span.length*2)throw Error('Audio bölak uzunligi xato.');
    for(let i=0;i<span.length;i+=4800){const sample=new lib.AudioSample({data:samples.subarray(i*2,(i+4800)*2),format:'f32',numberOfChannels:2,sampleRate:48000,timestamp:(span.start+i)/48000});try{await audio.add(sample)}finally{sample.close()}}
   }
   audio.close();
  })().catch(e=>{failure=e;output.cancel().catch(()=>{})});
  for(let i=0;i<data.count;i++){
   if(failure)throw failure;
   drawFrame(canvas,project,images,i*1000/fps,data.rows);
   await video.add(i/fps,1/fps);
   if(i%6===0||i===data.count-1)self.postMessage({type:'progress',value:(i+1)/data.count});
  }
  video.close();await audioWork;if(failure)throw failure;
  await output.finalize();
  const buffer=output.target.buffer;
  if(!buffer?.byteLength)throw Error('MP4 böş.');
  self.postMessage({type:'done',buffer},[buffer]);
 }catch(e){if(output)await output.cancel().catch(()=>{});self.postMessage({type:'error',message:String(e.message||e).slice(0,220)})}
 finally{for(const img of images.values())img.close?.()}
};
