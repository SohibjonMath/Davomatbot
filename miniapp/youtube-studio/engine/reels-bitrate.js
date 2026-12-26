// Balanced H.264 profile for predominantly flat/vector educational animation.
// Bitrates are targets, not a guarantee of file size (encoder and motion vary).
export const AUDIO_BITRATE=128000;
export function videoBitrate(durationMs,width,height,fps=30){
 if(!Number.isFinite(durationMs)||durationMs<=0||!Number.isFinite(width)||width<=0||!Number.isFinite(height)||height<=0||!Number.isFinite(fps)||fps<=0)throw Error('Video bitrate parametrlari xato.');
 const pixels=width*height,scale=pixels>=1920*1080?1:pixels>=1280*720?.65:.38;
 const motion=fps>48?1.3:1;
 const nominal=Math.round(1800000*scale*motion),floor=Math.round(1100000*scale*motion);
 // Short social videos should aim below the 20 MiB Telegram direct-video limit.
 // Never drive a long video below the quality floor just to meet that limit.
 const budget=Math.floor(18*1024*1024*8/(durationMs/1000)-AUDIO_BITRATE);
 return Math.max(floor,Math.min(nominal,budget));
}
