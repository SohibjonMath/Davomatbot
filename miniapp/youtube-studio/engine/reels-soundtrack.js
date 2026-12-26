// Original procedural underscore and short effects, generated locally. No media downloads.
export function hasSoundtrack(project){return project?.mode==='visual'&&!!(project.soundtrack?.music||project.soundtrack?.effects);}
const clamp=x=>Math.min(1,Math.max(0,x));
const TAU=2*Math.PI;
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const chords=[[130.81,164.81,196],[110,130.81,164.81],[87.31,130.81,174.61],[98,146.83,196]];
function pad(t){
 const slot=Math.floor(t/4),u=t-slot*4,old=chords[(slot+3)%4],next=chords[slot%4],mix=smooth(u/.8);
 let v=0;
 for(let i=0;i<3;i++)v+=(Math.sin(TAU*old[i]*t)*(1-mix)+Math.sin(TAU*next[i]*t)*mix)/3;
 return v;
}
export function soundCueSeconds(row,event){return event.atMs/row.scene.durationMs*(row.motionMs??row.activeMs??row.durationMs)/1000;}
function effect(t,kind){
 if(t<0)return 0;
 if(kind==='swish'){if(t>=.36)return 0;return Math.sin(TAU*(180*t+520*t*t))*Math.sin(Math.PI*t/.36)*.025;}
 if(kind==='click'){if(t>=.11)return 0;return Math.sin(TAU*820*t)*Math.sin(Math.PI*t/.11)*Math.exp(-30*t)*.04;}
 if(kind==='chime'){if(t>=.75)return 0;return (Math.sin(TAU*659.25*t)+.5*Math.sin(TAU*987.77*t))*smooth(t/.025)*Math.exp(-6*t)*.035;}
 return 0;
}
// One function feeds preview, realtime export and deterministic export identically.
// The music is deliberately quiet and ducks whenever the narration is active.
export function soundtrackSamples(project,row,length,rate,totalMs,voiceSeconds=0){
 const output=new Float32Array(length);
 if(!hasSoundtrack(project))return output;
 const start=row.startMs/1000,end=totalMs/1000,settings=project.soundtrack;
 const cues=settings.effects?(row.scene.sounds||[]).map(e=>({...e,seconds:soundCueSeconds(row,e)})):[];
 for(let i=0;i<length;i++){
  const local=i/rate,t=start+local;
  const duck=voiceSeconds>0?.35+.65*smooth((local-voiceSeconds)/.35):1;
  const fade=smooth(t/.7)*smooth((end-t)/1.0);
  let value=settings.music?pad(t)*.034*duck*fade:0;
  for(const cue of cues)value+=effect(local-cue.seconds,cue.kind);
  output[i]=value*fade;
 }
 return output;
}
