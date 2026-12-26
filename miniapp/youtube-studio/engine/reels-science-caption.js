// Shared Canvas/OffscreenCanvas caption renderer. Keep ordinary math videos unchanged.
export function captionLines(text,measure,maxWidth){
 const lines=[];let line='';
 for(const word of String(text||'').trim().split(/\s+/).filter(Boolean)){
  const candidate=line?line+' '+word:word;
  if(line&&measure(candidate)>maxWidth){lines.push(line);line='';}
  if(measure(word)>maxWidth){for(const char of Array.from(word)){if(line&&measure(line+char)>maxWidth){lines.push(line);line='';}line+=char;}}
  else line=line?line+' '+word:word;
 }
 if(line)lines.push(line);return lines;
}
export function drawScienceCaption(canvas,subtitle){
 if(!subtitle?.trim())return;
 const ctx=canvas.getContext('2d',{alpha:false}),u=canvas.width/1080;
 ctx.save();ctx.setTransform(u,0,0,u,0,0);
 const W=1080,H=canvas.height/u,maxWidth=836;let size=54,lines;
 do{ctx.font='600 '+size+'px Arial, sans-serif';lines=captionLines(subtitle,s=>ctx.measureText(s).width,maxWidth);if(lines.length<=3||size<=36)break;size-=3;}while(true);
 const step=size*1.25,height=lines.length*step+32,x=48,y=H*.83-height/2;
 ctx.fillStyle='#101927f2';ctx.beginPath();ctx.roundRect(x,y,900,height,18);ctx.fill();
 ctx.fillStyle='#f8f9fc';ctx.textAlign='center';ctx.textBaseline='middle';
 lines.forEach((line,i)=>ctx.fillText(line,x+450,y+16+step*(i+.5)));ctx.restore();
}
