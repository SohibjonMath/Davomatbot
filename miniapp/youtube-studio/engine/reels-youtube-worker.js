// Classic worker: single-thread core works without cross-origin isolation.
self.onmessage=async({data})=>{
 try{
  const {YOUTUBE_CORE_VERSION,MAX_INPUT_BYTES,sourceProfile,youtubeArgs,assertYoutubeTracks,assertFastStart}=await import('./reels-youtube-profile.js?v=2');
  if(!(data.buffer instanceof ArrayBuffer)||!data.buffer.byteLength||data.buffer.byteLength>MAX_INPUT_BYTES)throw Error('MP4 fayli brauzer xotira chegarasidan katta yoki bo‘sh.');
  const url=new URL('../vendor/ffmpeg-'+YOUTUBE_CORE_VERSION+'/ffmpeg-core.js',self.location.href).href;
  self.postMessage({type:'stage',label:'FFmpeg yuklanmoqda…'});
  importScripts(url);
  // The pinned core does not fully reset command-global state; isolate each call.
  async function fresh(){
   return self.createFFmpegCore({mainScriptUrlOrBlob:url+'#'+btoa(JSON.stringify({wasmURL:url.replace(/\.js$/,'.wasm'),workerURL:''}))});
  }
  async function probe(bytes){
   const core=await fresh();let diagnostic='';
   core.setLogger(({type,message})=>{if(type==='stderr')diagnostic=String(message).slice(-400);});
   core.FS.writeFile('input.mp4',bytes);
   core.ffprobe('-v','error','-show_streams','-show_format','-of','json','-o','probe.json','input.mp4');
   // core 0.12.10 has a documented false -1 on successful ffprobe (#817).
   // Accept only a valid, fresh JSON report with no stderr error in that case.
   if((core.ret!==0&&core.ret!==-1)||diagnostic)throw Error('FFprobe xatosi: '+diagnostic);
   const result=JSON.parse(core.FS.readFile('probe.json',{encoding:'utf8'}));
   if(!Array.isArray(result.streams)||!result.streams.length)throw Error('FFprobe ma’lumoti to‘liq emas.');
   core.FS.unlink('probe.json');core.FS.unlink('input.mp4');return result;
  }
  async function encode(bytes,profile){
   const core=await fresh();let diagnostic='';
   core.setLogger(({message})=>{diagnostic=String(message).slice(-400)});
   core.FS.writeFile('input.mp4',bytes);
   core.setProgress(({progress})=>{if(Number.isFinite(progress))self.postMessage({type:'progress',value:Math.max(0,Math.min(.98,progress))})});
   core.exec(...youtubeArgs(profile));
   if(core.ret!==0)throw Error('FFmpeg kodlash xatosi: '+diagnostic);
   core.FS.unlink('input.mp4');
   const result=core.FS.readFile('output.mp4');core.FS.unlink('output.mp4');return result;
  }
  async function decode(bytes){
   const core=await fresh();const errors=[];
   core.setLogger(({type,message})=>{
    // This core emits "Aborted()" when exiting even with FFmpeg status 0.
    if(type==='stderr'&&String(message).trim()!=='Aborted()')errors.push(String(message));
   });
   core.FS.writeFile('input.mp4',bytes);
   core.exec('-v','error','-xerror','-i','input.mp4','-map','0:v:0','-map','0:a:0?','-f','null','-');
   const error=errors.join(' ').slice(-380);
   if(core.ret!==0||error)throw Error('MP4 dekodlash tekshiruvdan o‘tmadi: '+error);
   core.FS.unlink('input.mp4');
  }
  const input=new Uint8Array(data.buffer),profile=sourceProfile(await probe(input));
  self.postMessage({type:'stage',label:'YouTube MP4 kodlanmoqda…'});
  const bytes=await encode(input,profile);
  self.postMessage({type:'stage',label:'MP4 va audio tekshirilmoqda…'});
  assertFastStart(bytes);assertYoutubeTracks(await probe(bytes),profile);await decode(bytes);
  const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  self.postMessage({type:'done',buffer},[buffer]);
 }catch(e){self.postMessage({type:'error',message:String(e.message||e).slice(0,450)});}
};
