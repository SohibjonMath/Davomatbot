import {videoBitrate,AUDIO_BITRATE} from './reels-bitrate.js?v=1';
export {videoBitrate};
import {FORMATS,frameAt,timeline,MAX_SCENE_SECONDS,assertRewrittenQuestion,VISUAL_STYLE,cinematicFade,MUSIC_KEY,narratedScience} from './reels-model.js?v=20261214-geometry-v1&adaptive=1&lessonState=1';
import {drawScienceCaption} from './reels-science-caption.js?v=1';
import {verifyExport} from './reels-export-check.js?v=20261127-notation-v41';
import {BOARD,drawBoard,checkBoard,boardBounds} from './reels-board.js?v=20261214-geometry-v1&adaptive=1&sharp=1&lessonState=1';
import {latexBreaks} from './reels-math-wrap.js?v=20261124-board-flow-v15';
import {hasSoundtrack as hasBuiltInSoundtrack,soundtrackSamples} from './reels-soundtrack.js?v=20261127-notation-v41';
export {checkBoard};
export function hasSoundtrack(project){return hasBuiltInSoundtrack(project)&&(!project.musicTrack||project.soundtrack.effects);}
function soundtrackProject(project){
 return project.musicTrack?{...project,soundtrack:{...project.soundtrack,music:false}}:project;
}
let mathReady;
async function mathJax(){
 if(!mathReady)mathReady=(async()=>{
  if(!window.MathJax?.tex2svgPromise){
   window.MathJax=window.MathJax??{startup:{typeset:false},svg:{fontCache:'none'},options:{enableMenu:false}};
   await new Promise((resolve,reject)=>{
    const old=document.querySelector('script[src*="mathjax-tex-svg.js"]');
    if(old&&window.MathJax?.startup?.promise){resolve();return;}
    const script=document.createElement('script');script.src=new URL('../vendor/mathjax-tex-svg.js',import.meta.url).href;
    const timer=setTimeout(()=>{script.remove();reject(Error('Formulalar yuklanmadi. Qayta urinib köring.'))},20000);
    script.onload=()=>{clearTimeout(timer);resolve()};script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('MathJax yuklanmadi.'))};document.head.append(script);
   });
  }
  await window.MathJax.startup.promise;
  return window.MathJax;
 })().catch(e=>{mathReady=null;throw e});
 return mathReady;
}
// Adapt white paper line-art to the board while preserving coloured diagram details.
function boardImage(image){
 const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
 const {width:w,height:h}=c, corners=[[0,0],[w-1,0],[0,h-1],[w-1,h-1]].map(([x,y])=>ctx.getImageData(x,y,1,1).data);
 if(!corners.every(p=>p[3]>240&&Math.min(p[0],p[1],p[2])>235))return image;
 const data=ctx.getImageData(0,0,w,h),a=data.data;
 for(let i=0;i<a.length;i+=4){const r=a[i],g=a[i+1],b=a[i+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b),sat=hi-lo;
  if(sat<20){const v=Math.round(16+(255-(r+g+b)/3)*.93);a[i]=a[i+1]=a[i+2]=v;}
  else{const lift=Math.max(0,135-hi);a[i]=Math.min(255,r+lift);a[i+1]=Math.min(255,g+lift);a[i+2]=Math.min(255,b+lift);}
 }
 ctx.putImageData(data,0,0);return c;
}
function inkStops(image){
 const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
 const {width:w,height:h}=c,a=ctx.getImageData(0,0,w,h).data,stops=[0];let ink=false;
 for(let x=0;x<w;x++){let found=false;for(let y=0;y<h;y++){if(a[(y*w+x)*4+3]>40){found=true;break;}}
  if(!found&&ink)stops.push(x);ink=found;
 }
 if(stops.at(-1)!==w)stops.push(w);
 return stops.length>2?stops:Array.from({length:Math.max(2,Math.ceil(w/25))},(_,i)=>w*i/Math.max(1,Math.ceil(w/25)-1));
}
async function mathImage(mj,value,color,em=BOARD.em){
 const node=await mj.tex2svgPromise(value,{display:true});
 if(node.querySelector('[data-mjx-error]'))throw Error('Formula xato: '+value.slice(0,80));
 const svg=node.querySelector('svg');if(!svg)throw Error('Formula çizmadi.');
 svg.setAttribute('xmlns','http://www.w3.org/2000/svg');svg.setAttribute('color',color);svg.setAttribute('fill',color);
 const vb=svg.getAttribute('viewBox').split(/\s+/).map(Number);
 if(!vb.every(Number.isFinite)||vb[2]<=0||vb[3]<=0)throw Error('Formula ölçami xato.');
 const width=Math.max(1,Math.round(vb[2]*em/1000)),height=Math.max(1,Math.round(vb[3]*em/1000));
 if(width>12000||height>5000)throw Error('Formula juda uzun.');
 svg.setAttribute('width',width);svg.setAttribute('height',height);
 const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
 try{const image=new Image();image.src=url;await image.decode();return image}finally{URL.revokeObjectURL(url)}
}
async function wrappedFormula(mj,value,color,maxW,pixelRatio=1){
 const limit=maxW*pixelRatio,em=BOARD.em*pixelRatio,lineGap=18*pixelRatio;
 const full=await mathImage(mj,value,color,em),whole=()=>({image:full,lines:[{y:0,w:full.width,h:full.height,stops:inkStops(full)}]});
 if(full.width<=limit)return whole();
 const cuts=latexBreaks(value),ends=[...cuts,value.length],parts=[];let start=0;
 while(start<value.length){
  let best=null,end=start;
  for(const candidate of ends.filter(i=>i>start)){
   const part=value.slice(start,candidate).trim();if(!part)continue;
   const im=await mathImage(mj,part,color,em);if(im.width>limit)break;
   const inset=start>0&&im.width+em<=limit?em:0;
   best={im,inset};end=candidate;
  }
  if(!best||end===start){if(pixelRatio>1&&full.width*.8<=limit)return whole();throw Error('Formula xavfsiz qatorga bölinmadi: '+value.slice(0,90));}
  parts.push(best);start=end;
 }
 const c=document.createElement('canvas');c.width=Math.max(...parts.map(p=>p.im.width+p.inset));c.height=parts.reduce((sum,p)=>sum+p.im.height+lineGap,0)-lineGap;
 const ctx=c.getContext('2d'),lines=[];let y=0;for(const {im,inset} of parts){ctx.drawImage(im,inset,y);lines.push({x:inset,y,w:im.width,h:im.height,stops:inkStops(im)});y+=im.height+lineGap;}return {image:c,lines};
}
export async function prepareFrames(project,assets={}){
 const images=new Map(),visual=project.mode==='visual',theme=visual?VISUAL_STYLE:BOARD,maxW=boardBounds(...FORMATS[project.format]).maxW;
 const formulas=project.scenes.flatMap(s=>s.objects).filter(o=>o.type==='formula');
 for(const o of project.scenes.flatMap(s=>s.objects).filter(o=>o.type==='image')){
  const key='asset:'+o.asset;if(images.has(key))continue;
  if(!Object.hasOwn(assets,o.asset)||!(assets[o.asset] instanceof Blob))throw Error('Rasm topilmadi: '+o.asset);
  const file=assets[o.asset];if(!['image/png','image/jpeg'].includes(file.type)||file.size>5*1024*1024)throw Error('Rasm formati xato.');
  const url=URL.createObjectURL(file);
  try{const image=new Image();image.src=url;await image.decode();if(image.naturalWidth*image.naturalHeight>12000000)throw Error('Rasm juda katta.');images.set(key,o.source===true?image:boardImage(image));}
  finally{URL.revokeObjectURL(url)}
 }
 if(!formulas.length)return images;
 const mj=await mathJax();
 for(const o of formulas){
  const key=o.color+'\0'+o.value;if(images.has(key))continue;
  if(visual){images.set(key,await mathImage(mj,o.value,theme[o.color],VISUAL_STYLE.em*2));continue;}
  const pixelRatio=project.mode==='lesson'?2:1;
  const {image,lines}=await wrappedFormula(mj,o.value,theme[o.color],maxW-(pixelRatio>1?18:0),pixelRatio);
  images.set(key,image);images.set('strokes:'+key,lines);if(pixelRatio>1)images.set('pixelRatio:'+key,[pixelRatio]);
 }
 return images;
}
export function canvasSize(project,quality=1080){
 const [w,h]=FORMATS[project.format],scale=quality/1080;
 return [Math.round(w*scale/2)*2,Math.round(h*scale/2)*2];
}
export function drawFrame(canvas,project,images,ms,rows=timeline(project)){
 const frame=frameAt(project,ms,rows),index=rows.indexOf(frame.row);
 drawBoard(canvas,project,images,frame,index);
 if(narratedScience(project))drawScienceCaption(canvas,frame.row.scene.subtitle);
 const last=rows.at(-1),tail=last.activeMs===undefined?0:last.durationMs-last.activeMs;
 const fade=cinematicFade(project,project.universal||narratedScience(project)?Math.max(ms,500):ms,last.endMs,tail);if(fade>0){const ctx=canvas.getContext('2d',{alpha:false});ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=fade;ctx.fillStyle=VISUAL_STYLE.background;ctx.fillRect(0,0,canvas.width,canvas.height);ctx.restore();}
}
// Trim only boundary silence; retain natural internal pauses.
function polishVoice(ctx,buffer){
 const rate=buffer.sampleRate,len=buffer.length,channels=buffer.numberOfChannels,threshold=.009;
 let first=len,last=0,sum=0,n=0;
 for(let c=0;c<channels;c++){const a=buffer.getChannelData(c);for(let i=0;i<len;i++){const v=Math.abs(a[i]);if(v>threshold){first=Math.min(first,i);last=Math.max(last,i);sum+=v*v;n++;}}}
 if(!n)return buffer;
 const from=Math.max(0,first-Math.round(rate*.10)),to=Math.min(len,last+Math.round(rate*.18));
 const gain=Math.min(2.5,.18/Math.sqrt(sum/n));
 const result=ctx.createBuffer(channels,Math.max(1,to-from),rate),fade=Math.max(1,Math.round(rate*.012));
 for(let c=0;c<channels;c++){const input=buffer.getChannelData(c),output=result.getChannelData(c);for(let i=0;i<output.length;i++){const v=input[from+i]*gain,abs=Math.abs(v),limited=abs<=.65?abs:.65+.24*(1-Math.exp(-(abs-.65)/.24));output[i]=Math.sign(v)*limited*Math.min(1,i/fade,(output.length-1-i)/fade);}}
 return result;
}
export async function decodeAudio(files,Context=globalThis.AudioContext){
 const buffers=Object.create(null);if(!Object.keys(files).length)return buffers;
 const ctx=new Context();
 try{for(const [id,file] of Object.entries(files)){
  const music=id===MUSIC_KEY,maxBytes=(music?32:12)*1024*1024,seconds=music?600:MAX_SCENE_SECONDS;
  if(file.size>maxBytes)throw Error(`Audio fayli ${maxBytes/1048576} MB dan katta.`);
  const buffer=await ctx.decodeAudioData(await file.arrayBuffer());
  if(!Number.isFinite(buffer.duration)||buffer.duration<=0||buffer.duration>seconds)throw Error(`Audio davomiyligi xato yoki ${seconds} soniyadan uzun.`);
  if(id===MUSIC_KEY){let audible=false;for(let c=0;c<buffer.numberOfChannels&&!audible;c++){const samples=buffer.getChannelData(c);for(let i=0;i<samples.length;i++){if(Math.abs(samples[i])>.003){audible=true;break;}}}if(!audible)throw Error('Musiqa faylida eşitiladigan ovoz yöq.');}buffers[id]=id===MUSIC_KEY?buffer:polishVoice(ctx,buffer);
 }}finally{await ctx.close()}
 return buffers;
}
export const audioTimeline=(project,buffers)=>timeline(project,Object.fromEntries(Object.entries(buffers).filter(([k])=>k!==MUSIC_KEY).map(([k,b])=>[k,b.duration])));
export function musicGain(project,t,total){
 const clamp=x=>Math.max(0,Math.min(1,x));
 return (project.musicTrack?.volume??.85)*clamp(t/Math.min(.35,total/2))*clamp((total-t)/Math.min(1.3,total/2));
}
export function assertMusic(project,buffers,total){
 const track=project.musicTrack,b=buffers[MUSIC_KEY];
 if(!track&&!project.universal)return;
 if(!track||!b)throw Error('Musiqa faylini qo‘shing.');
 if(track.startMs>=b.duration*1000)throw Error('Musiqa boshlanish vaqti fayldan tashqarida.');
 if(project.universal&&track.volume<=0)throw Error('Universal video uchun musiqa balandligi nol bo‘lmasin.');
 if(project.universal&&!track.loop&&b.duration*1000+30<track.startMs+total)throw Error('Musiqa qisqa. Takrorlashni yoqing yoki uzunroq audio qo‘shing.');
}
function scheduleMusic(ctx,dest,project,buffer,offset,length,total,start=0){
 const track=project?.musicTrack;
 if(!track||!buffer||!track.volume)return null;
 const first=track.startMs/1000,available=buffer.duration-first;
 if(available<=0)return null;
 if(!track.loop)total=Math.min(total,available);
 length=Math.min(length,total-offset);
 if(length<=0)return null;
 const seek=first+(track.loop?offset%available:offset);
 const src=ctx.createBufferSource(),gain=ctx.createGain();src.buffer=buffer;src.connect(gain);gain.connect(dest);
 if(track.loop){src.loop=true;src.loopStart=first;src.loopEnd=buffer.duration;}
 gain.gain.setValueAtTime(musicGain(project,offset,total),start);
 const end=offset+length,fadeIn=Math.min(.35,total/2),fadeOut=Math.min(1.3,total/2);
 for(const t of [fadeIn,total-fadeOut,end].filter(t=>t>offset&&t<=end))gain.gain.linearRampToValueAtTime(musicGain(project,t,total),start+t-offset);
 src.start(start,seek,length);return src;
}
export function playAudio(ctx,rows,buffers,offset=0,destination=ctx.destination,project=null){
 const nodes=[],total=rows.at(-1).endMs,tracks=[];
 for(const row of rows){
  const voice=buffers[row.scene.id],seek=Math.max(0,(offset-row.startMs)/1000);if(seek>=row.durationMs/1000)continue;
  if(voice&&seek<voice.duration)tracks.push({row,buffer:voice,seek});
  if(hasSoundtrack(project)){const rate=ctx.sampleRate,len=Math.max(1,Math.ceil(row.durationMs*rate/1000)),b=ctx.createBuffer(1,len,rate);b.getChannelData(0).set(soundtrackSamples(soundtrackProject(project),row,len,rate,total,voice?.duration||0));tracks.push({row,buffer:b,seek});}
 }
 const start=ctx.currentTime+.06;
 const music=scheduleMusic(ctx,destination,project,buffers[MUSIC_KEY],offset/1000,(total-offset)/1000,total/1000,start);if(music)nodes.push(music);
 for(const {row,buffer,seek} of tracks){if(seek>=buffer.duration)continue;const src=ctx.createBufferSource();src.buffer=buffer;src.connect(destination);src.start(start+Math.max(0,(row.startMs-offset)/1000),seek);nodes.push(src);}
 return {start,stop(){for(const n of nodes){try{n.stop()}catch{}n.disconnect()}}};
}
export function audioSpans(rows,count,fps,rate=48000){
 const end=Math.ceil(count/fps*rate);
 return rows.map((r,i)=>{const start=Math.round(r.startMs*rate/1000),stop=i===rows.length-1?end:Math.round(r.endMs*rate/1000);return {id:r.scene.id,start,length:stop-start};});
}
// Deterministic frame encoder if the reviewed, local Mediabunny bundle is
// installed. Native recording is an explicit fallback, never mislabeled MP4.
export async function exportDeterministic({canvas,project,images,buffers,signal,progress}){
 assertRewrittenQuestion(project);
 if(!globalThis.Worker||!globalThis.OffscreenCanvas||!globalThis.createImageBitmap)throw Error('Bu qurilma WebCodecs Worker eksportini qöllamaydi. Muqobil eksportdan foydalaning.');
 const rows=audioTimeline(project,buffers),fps=project.fps,count=Math.ceil(rows.at(-1).endMs*fps/1000);
 assertMusic(project,buffers,rows.at(-1).endMs);
 const hasAudio=project.universal||Object.keys(buffers).length>0||hasSoundtrack(project),spans=hasAudio?audioSpans(rows,count,fps):[];
 const bitrate=videoBitrate(count/fps*1000,canvas.width,canvas.height,fps);
 signal?.throwIfAborted();
 const bitmaps=[];
 let worker;
 try{
  const strokes=[];for(const [key,img] of images){signal?.throwIfAborted();if(Array.isArray(img)){strokes.push([key,img]);continue;}bitmaps.push([key,await createImageBitmap(img)])}
  worker=new Worker(new URL('./reels-export-worker.js?v=20261214-geometry-v1&courseBrand=1&adaptive=1&sharp=1&naturalVoice=1&lessonState=1',import.meta.url),{type:'module'});
  const result=await new Promise((resolve,reject)=>{
   let done=false,timer;
   const finish=(fn,value)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',cancel);worker.terminate();fn(value)};
   const watchdog=()=>{clearTimeout(timer);timer=setTimeout(()=>finish(reject,Error('Video tayyorlaş töxtab qoldi. Qayta urinib köring.')),90000)};watchdog();
   const cancel=()=>finish(reject,signal.reason||Error('Bekor qilindi.'));
   if(signal?.aborted){cancel();return}
   signal?.addEventListener('abort',cancel,{once:true});
   worker.onerror=()=>finish(reject,Error('MP4 worker ishlamadi; mahalliy muqobil eksportni sinang.'));worker.onmessageerror=()=>finish(reject,Error('Video maʼlumotlarini öqib bölmadi.'));
   worker.onmessage=({data})=>{
    if(data.type==='progress'){watchdog();progress?.(data.value);}
    else if(data.type==='audio-request'){
     watchdog();const span=spans[data.index];if(!span){finish(reject,Error('Audio bölak indeksi xato.'));return;}
     (async()=>{const ctx=new OfflineAudioContext(2,Math.max(1,span.length),48000),b=buffers[span.id];if(b){const src=ctx.createBufferSource();src.buffer=b;src.connect(ctx.destination);src.start(0);}
      scheduleMusic(ctx,ctx.destination,project,buffers[MUSIC_KEY],span.start/48000,span.length/48000,rows.at(-1).endMs/1000);
      const mix=await ctx.startRendering(),left=mix.getChannelData(0),right=mix.getChannelData(1),samples=new Float32Array(span.length*2);
      const bed=hasSoundtrack(project)?soundtrackSamples(soundtrackProject(project),rows[data.index],span.length,48000,rows.at(-1).endMs,b?.duration||0):null;
      for(let i=0;i<span.length;i++){
       const effect=bed?.[i]??0;
       samples[i*2]=Math.max(-.98,Math.min(.98,left[i]+effect));
       samples[i*2+1]=Math.max(-.98,Math.min(.98,right[i]+effect));
      }
      if(!done){watchdog();worker.postMessage({type:'audio-data',index:data.index,samples},[samples.buffer]);}
     })().catch(e=>finish(reject,e));
    }
    else if(data.type==='error')finish(reject,Error(data.message));
    else if(data.type==='done')finish(resolve,{blob:new Blob([data.buffer],{type:'video/mp4'}),extension:'mp4'});
   };
   const transfer=bitmaps.map(([,bitmap])=>bitmap);
   worker.postMessage({project,rows,width:canvas.width,height:canvas.height,bitmaps,strokes,spans,bitrate,count},transfer);
  });
  result.validation=await verifyExport(result.blob,count/fps,hasAudio);return result;
 }finally{worker?.terminate();for(const [,bitmap] of bitmaps){try{bitmap.close()}catch{}}}
}
export async function exportNative({canvas,project,images,buffers,signal,progress,mp4Only=false}){
 assertRewrittenQuestion(project);
 if(document.hidden)throw Error('Video tayyorlaş vaqtida brauzer oynasini oçiq va faol saqlang.');
 if(!canvas.captureStream||!window.MediaRecorder)throw Error('Bu brauzer video eksportni qöllamaydi.');
 const rows=audioTimeline(project,buffers),total=rows.at(-1).endMs,hasAudio=project.universal||Object.keys(buffers).length>0||hasSoundtrack(project);
 assertMusic(project,buffers,total);
 if(total>600000)throw Error('10 daqiqadan uzun video uçun WebCodecs MP4 eksportidan foydalaning.');
 const mime=[hasAudio?'video/mp4;codecs=avc1.42001f,mp4a.40.2':'video/mp4;codecs=avc1.42001f',
  'video/mp4',hasAudio?'video/webm;codecs=vp8,opus':'video/webm;codecs=vp8','video/webm'].find(x=>(!mp4Only||x.startsWith('video/mp4'))&&MediaRecorder.isTypeSupported(x));
 if(!mime)throw Error('Mos video kodek yöq.');
 signal?.throwIfAborted();
 drawFrame(canvas,project,images,0,rows);
 const stream=canvas.captureStream(project.fps),track=stream.getVideoTracks()[0];
 let audioCtx,playing,recorder,raf;
 try{
  if(hasAudio){audioCtx=new AudioContext();await audioCtx.resume();const dest=audioCtx.createMediaStreamDestination();for(const track of dest.stream.getAudioTracks())stream.addTrack(track);playing=playAudio(audioCtx,rows,buffers,0,dest,project);}
  recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:Math.min(videoBitrate(total,canvas.width,canvas.height,project.fps),Math.floor(220*1024*1024*8/(total/1000)-AUDIO_BITRATE)),...(hasAudio?{audioBitsPerSecond:AUDIO_BITRATE}:{})});
  const chunks=[];let bytes=0,renderError=null;
  const result=new Promise((resolve,reject)=>{
   recorder.ondataavailable=e=>{if(e.data.size){bytes+=e.data.size;if(bytes>250*1024*1024){reject(Error('Video xotira çegarasidan oşdi.'));return;}chunks.push(e.data)}};
   recorder.onerror=e=>reject(e.error||Error('Video kodlaşda xato.'));
   recorder.onstop=()=>{if(signal?.aborted||renderError){reject(renderError||signal.reason);return;}const type=recorder.mimeType||mime;
    if(!chunks.length){reject(Error('Video böş.'));return;}
    resolve({blob:new Blob(chunks,{type}),extension:type.startsWith('video/mp4')?'mp4':'webm'});
   };
  });
  recorder.start(500);const start=performance.now();let previous=start;const hidden=()=>{if(document.hidden){renderError=Error('Oyna yashirildi. Audio saqlandi; videoni faol oynada qayta tayyorlang.');abort();}};
  const abort=()=>{if(recorder.state!=='inactive')recorder.stop()};signal?.addEventListener('abort',abort,{once:true});
  document.addEventListener('visibilitychange',hidden);
  try{
   const tick=()=>{try{
    signal?.throwIfAborted();if(document.hidden)throw Error('Video tayyorlaşda oyna faol bölişi kerak.');
    const now=performance.now();if(now-previous>1200)throw Error('Kadrlar yozilişi uzildi. Qayta urinib köring.');previous=now;
    const elapsed=hasAudio?Math.max(0,(audioCtx.currentTime-playing.start)*1000):performance.now()-start;
    drawFrame(canvas,project,images,Math.min(total-1,elapsed),rows);track?.requestFrame?.();progress?.(Math.min(.99,elapsed/total));
    if(elapsed>=total){recorder.stop();return;}
    raf=requestAnimationFrame(tick);
   }catch(e){renderError=e;abort()}};
   raf=requestAnimationFrame(tick);const output=await result;
   output.validation=await verifyExport(output.blob,total/1000,hasAudio);progress?.(1);return output;
  }finally{signal?.removeEventListener('abort',abort);document.removeEventListener('visibilitychange',hidden)}
 }finally{
  cancelAnimationFrame(raf);if(recorder?.state==='recording')recorder.stop();playing?.stop();for(const t of stream.getTracks())t.stop();if(audioCtx)await audioCtx.close();
 }
}
