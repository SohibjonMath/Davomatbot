export const EXPORT_REVISION=10;
export function assertTrackDurations(video,audio,expected,hasAudio=true){
 if(!Number.isFinite(expected)||expected<=0)throw Error('Video davomiyligi xato.');
 const tolerance=Math.max(.65,expected*.012);
 if(!Number.isFinite(video)||Math.abs(video-expected)>tolerance)throw Error('Video kadrlari töliq yozilmadi: '+Number(video).toFixed(1)+' / '+expected.toFixed(1)+' soniya.');
 if(hasAudio&&(!Number.isFinite(audio)||Math.abs(audio-expected)>tolerance||Math.abs(audio-video)>tolerance))throw Error('Ovoz va kadrlar vaqti mos kelmadi.');
 return true;
}
let library;
export function loadEncoder(){
 if(!library)library=import('../api/reels/encoder-1.66.2.js').then(lib=>{
  if(!lib.Input||!lib.Output||!lib.BlobSource)throw Error('Video kutubxonasi töliq emas.');
  return lib;
 }).catch(e=>{library=null;console.error('Video encoder:',e);throw Error('Mahalliy video kodlagichi yuklanmadi.');});
 return library;
}
export async function verifyExport(blob,expected,hasAudio,load=loadEncoder){
 const lib=await load(),input=new lib.Input({source:new lib.BlobSource(blob),formats:lib.ALL_FORMATS});
 try{
  const video=await input.getPrimaryVideoTrack(),audio=await input.getPrimaryAudioTrack();
  const vd=video?await video.computeDuration():NaN,ad=audio?await audio.computeDuration():NaN;
  assertTrackDurations(vd,ad,expected,hasAudio);
  return {videoDuration:vd,audioDuration:ad,hasAudio:Boolean(audio),expectedDuration:expected,revision:EXPORT_REVISION};
 }finally{input.dispose()}
}
