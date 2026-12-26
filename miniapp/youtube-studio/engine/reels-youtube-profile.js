import {videoBitrate,AUDIO_BITRATE} from './reels-bitrate.js?v=1';
// YouTube-compatible normalization; keep the original project MP4 unchanged.
export const YOUTUBE_CORE_VERSION='0.12.10';
export const MAX_INPUT_BYTES=160*1024*1024;
export const MAX_ESTIMATED_BYTES=320*1024*1024;
const rate=value=>{const [n,d=1]=String(value||'').split('/').map(Number);return n/d};
export function sourceProfile(probe){
 const video=probe.streams?.find(s=>s.codec_type==='video'),audio=probe.streams?.find(s=>s.codec_type==='audio');
 const duration=Number(video?.duration||probe.format?.duration);
 const fps=rate(video?.avg_frame_rate)||rate(video?.r_frame_rate);
 const width=Number(video?.width),height=Number(video?.height);
 if(!video||!Number.isFinite(duration)||duration<=0||!Number.isFinite(fps)||fps<10||fps>120||!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||width%2||height%2||width*height>3840*2160)throw Error('Video o‘lchami, FPS yoki davomiyligi mos emas.');
 const fpsArg=rate(video.avg_frame_rate)?String(video.avg_frame_rate):String(video.r_frame_rate);
 const bitrate=Math.round(videoBitrate(duration*1000,width,height,fps)/1000);
 if(duration*(bitrate*1.15+AUDIO_BITRATE/1000)*1000/8+bitrate*2000/8>MAX_ESTIMATED_BYTES)throw Error('Video mahalliy kodlagich xotira chegarasidan katta. Sifatni pasaytiring yoki ssenariyni qismlarga bo‘ling.');
 return {width,height,fps,fpsArg,duration,hasAudio:!!audio,bitrate,gop:Math.max(1,Math.round(fps/2))};
}
export function youtubeArgs(p){
 return ['-i','input.mp4','-map','0:v:0','-map','0:a:0?','-map_metadata','-1','-map_chapters','-1',
 '-c:v','libx264','-preset','veryfast','-profile:v','high','-pix_fmt','yuv420p','-r',p.fpsArg,'-fps_mode','cfr',
 '-g',String(p.gop),'-bf','2','-b_strategy','0','-sc_threshold','0','-x264-params','open-gop=0',
 '-crf','20','-maxrate',Math.round(p.bitrate*1.15)+'k','-bufsize',p.bitrate*2+'k',
 '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
 '-c:a','aac','-profile:a','aac_low','-ar','48000','-ac','2','-b:a',String(AUDIO_BITRATE/1000)+'k',
 '-movflags','+faststart+negative_cts_offsets','-use_editlist','0','output.mp4'];
}
export function assertYoutubeTracks(probe,p){
 const v=probe.streams?.find(s=>s.codec_type==='video'),a=probe.streams?.find(s=>s.codec_type==='audio');
 const tolerance=Math.max(.15,3/p.fps);
 const close=n=>Number.isFinite(Number(n))&&Math.abs(Number(n)-p.duration)<=tolerance;
 if(v?.codec_name!=='h264'||v.profile!=='High'||v.pix_fmt!=='yuv420p'||v.width!==p.width||v.height!==p.height||!Number.isFinite(rate(v.avg_frame_rate))||Math.abs(rate(v.avg_frame_rate)-p.fps)>.01||!close(v.duration)||(p.duration>1&&v.has_b_frames!==2))throw Error('YouTube video profili tekshiruvdan o‘tmadi.');
 if(p.hasAudio?(!a||a.codec_name!=='aac'||a.profile!=='LC'||Number(a.sample_rate)!==48000||a.channels!==2||!close(a.duration)):!!a)throw Error('YouTube audio profili tekshiruvdan o‘tmadi.');
}
export function assertFastStart(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let offset=0,moov=-1,mdat=-1;
 while(offset+8<=bytes.length){
  let size=view.getUint32(offset);const type=String.fromCharCode(...bytes.subarray(offset+4,offset+8));let header=8;
  if(size===1){if(offset+16>bytes.length)throw Error('MP4 blok xato.');size=Number(view.getBigUint64(offset+8));header=16;}
  if(size===0)size=bytes.length-offset;
  if(!Number.isSafeInteger(size)||size<header||size>bytes.length-offset)throw Error('MP4 blok xato.');
  if(type==='moov')moov=offset;if(type==='mdat'&&mdat<0)mdat=offset;
  if(type==='moof')throw Error('Fragmentlangan MP4 mos emas.');
  offset+=size;
 }
 if(offset!==bytes.length||moov<0||mdat<0||moov>mdat)throw Error('MP4 Fast Start tekshiruvdan o‘tmadi.');
}
