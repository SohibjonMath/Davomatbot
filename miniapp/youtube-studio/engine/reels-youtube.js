import {MAX_INPUT_BYTES} from './reels-youtube-profile.js?v=2';
export async function normalizeYoutube(blob,{signal,progress,stage}={}){
 if(!(blob instanceof Blob)||!blob.size||blob.size>MAX_INPUT_BYTES)throw Error('YouTube eksporti 160 MiB gacha videoni qabul qiladi. Sifatni pasaytiring yoki ssenariyni qismlarga bo‘ling.');
 if(!globalThis.Worker||!globalThis.WebAssembly)throw Error('Bu brauzer FFmpeg eksportini qo‘llamaydi.');
 signal?.throwIfAborted();
 const buffer=await blob.arrayBuffer();signal?.throwIfAborted();
 const worker=new Worker(new URL('./reels-youtube-worker.js?v=2',import.meta.url));
 return new Promise((resolve,reject)=>{
  let finished=false;
  const finish=(fn,value)=>{if(finished)return;finished=true;clearTimeout(timer);signal?.removeEventListener('abort',cancel);worker.terminate();fn(value);};
  const cancel=()=>finish(reject,signal.reason||Error('Bekor qilindi.'));
  const timer=setTimeout(()=>finish(reject,Error('YouTube eksporti vaqt chegarasidan oshdi.')),30*60*1000);
  signal?.addEventListener('abort',cancel,{once:true});
  if(signal?.aborted){cancel();return;}
  worker.onerror=()=>finish(reject,Error('Mahalliy YouTube kodlagichi ishga tushmadi.'));
  worker.onmessageerror=()=>finish(reject,Error('FFmpeg natijasini o‘qib bo‘lmadi.'));
  worker.onmessage=({data})=>{
   if(data.type==='stage')stage?.(data.label);
   else if(data.type==='progress')progress?.(data.value);
   else if(data.type==='error')finish(reject,Error(data.message));
   else if(data.type==='done'){if(!data.buffer?.byteLength){finish(reject,Error('MP4 bo‘sh.'));return;}progress?.(1);finish(resolve,new Blob([data.buffer],{type:'video/mp4'}));}
  };
  try{worker.postMessage({buffer},[buffer]);}catch(e){finish(reject,e);}
 });
}
