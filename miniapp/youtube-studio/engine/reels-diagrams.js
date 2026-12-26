// Numeric diagrams: no evaluation of user-supplied code.
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const finite=(v,a,b)=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b;
const colors=['ink','accent','hint','answer'];
const range=v=>Array.isArray(v)&&v.length===2&&v.every(n=>finite(n,-1000,1000))&&v[1]-v[0]>=.0001;
const coeff=v=>Array.isArray(v)&&v.length>=1&&v.length<=5&&v.every(n=>finite(n,-1e6,1e6));
const label=v=>typeof v==='string'&&v.trim().length>0&&v.length<=36;
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
export const polynomial=(c,x)=>c.reduceRight((y,a)=>y*x+a,0);
function roots(c,a,b){
 const d=c.slice();while(d.length>1&&d.at(-1)===0)d.pop();
 if(d.length<=1)return [];
 if(d.length===2){const x=-d[0]/d[1];return x>a&&x<b?[x]:[]}
 const cuts=[a,...roots(d.slice(1).map((v,i)=>v*(i+1)),a,b),b],out=[];
 for(let i=1;i<cuts.length;i++){
  let l=cuts[i-1],r=cuts[i],fl=polynomial(d,l),fr=polynomial(d,r);
  if(i>1&&Math.abs(fl)<1e-10)out.push(l);
  if(Math.sign(fl)===Math.sign(fr)||fl===0||fr===0)continue;
  for(let j=0;j<60;j++){const m=(l+r)/2,fm=polynomial(d,m);if(fm===0){l=r=m;break;}if(Math.sign(fm)===Math.sign(fl)){l=m;fl=fm}else r=m}
  out.push((l+r)/2);
 }
 return out;
}
export function polynomialBounds(c,a,b){
 const values=[a,b,...roots(c.slice(1).map((v,i)=>v*(i+1)),a,b)].map(x=>polynomial(c,x));
 return [Math.min(...values),Math.max(...values)];
}
export function validateDiagram(o){
 if(o.type==='numberline'){
  assert(range(o.xRange),'Sonlar o‘qi oralig‘i xato.');
  assert(Array.isArray(o.intervals)&&o.intervals.length<=12,'Sonlar o‘qi yechimlari xato.');
  const [a,b]=o.xRange;
  const intervals=o.intervals.map(r=>{
   assert(r&&(r.from===null||finite(r.from,a,b))&&(r.to===null||finite(r.to,a,b))&&typeof r.leftClosed==='boolean'&&typeof r.rightClosed==='boolean'&&colors.includes(r.color),'Oraliq chegaralari xato.');
   assert((r.from!==null||!r.leftClosed)&&(r.to!==null||!r.rightClosed),'Cheksizlik yopiq bo‘lmaydi.');
   assert(r.from===null||r.to===null||r.from<r.to||r.from===r.to&&r.leftClosed&&r.rightClosed,'Oraliq bo‘sh yoki teskari.');
   return {from:r.from,to:r.to,leftClosed:r.leftClosed,rightClosed:r.rightClosed,color:r.color};
  }).sort((u,v)=>(u.from??-Infinity)-(v.from??-Infinity));
  for(let i=1;i<intervals.length;i++){
   const prev=intervals[i-1],next=intervals[i];
   assert(prev.to!==null&&next.from!==null&&(prev.to<next.from||prev.to===next.from&&!prev.rightClosed&&!next.leftClosed),'Kesishuvchi oraliqlarni avval birlashtiring.');
  }
  return {xRange:[a,b],intervals};
 }
 if(o.type==='plot'){
  assert(range(o.xRange)&&range(o.yRange),'Grafik koordinata oralig‘i xato.');
  assert(Array.isArray(o.curves)&&o.curves.length>=1&&o.curves.length<=4,'Grafikda 1–4 ta funksiya kerak.');
  const curves=o.curves.map(c=>{
   assert(c&&coeff(c.coefficients)&&colors.includes(c.color)&&label(c.label),'Grafik funksiyasi yoki nomi xato.');
   const domain=c.domain??o.xRange;
   assert(range(domain)&&domain[0]>=o.xRange[0]&&domain[1]<=o.xRange[1],'Funksiya aniqlanish oralig‘i xato.');
   for(const k of ['leftClosed','rightClosed'])assert(c[k]===undefined||typeof c[k]==='boolean','Grafik chegara belgisi xato.');
   return {coefficients:[...c.coefficients],color:c.color,label:c.label,domain:[...domain],...(c.leftClosed!==undefined?{leftClosed:c.leftClosed}:{}),...(c.rightClosed!==undefined?{rightClosed:c.rightClosed}:{})};
  });
  const regions=o.regions??[];
  assert(Array.isArray(regions)&&regions.length<=4,'Grafik sohalari xato.');
  const filled=regions.map(r=>{
   assert(r&&Number.isInteger(r.first)&&Number.isInteger(r.second)&&r.first!==r.second&&curves[r.first]&&curves[r.second]&&range(r.interval)&&colors.includes(r.color),'Integral sohasi xato.');
   assert([curves[r.first],curves[r.second]].every(c=>r.interval[0]>=c.domain[0]&&r.interval[1]<=c.domain[1]),'Integral sohasi funksiya oralig‘idan tashqarida.');
   assert(r.label===undefined||label(r.label),'Soha nomi xato.');
   return {first:r.first,second:r.second,interval:[...r.interval],color:r.color,...(r.label?{label:r.label}:{})};
  });
  const marks=o.marks??[];
  assert(Array.isArray(marks)&&marks.length<=8,'Grafik belgilari xato.');
  return {xRange:[...o.xRange],yRange:[...o.yRange],curves,regions:filled,marks:marks.map(m=>{
   assert(m&&finite(m.x,...o.xRange)&&finite(m.y,...o.yRange)&&label(m.label),'Grafik nuqtasi xato.');
   assert(m.open===undefined||typeof m.open==='boolean','Nuqta turi xato.');
   assert(m.color===undefined||colors.includes(m.color),'Nuqta rangi xato.');
   return {x:m.x,y:m.y,label:m.label,...(m.open!==undefined?{open:m.open}:{}),...(m.color?{color:m.color}:{})};
  })};
 }
 assert(o.type==='revolution'&&range(o.xRange)&&coeff(o.outer)&&coeff(o.inner??[0]),'Aylanish jismi radiuslari xato.');
 const inner=o.inner??[0],outer=o.outer,[a,b]=o.xRange;
 const diff=Array.from({length:Math.max(inner.length,outer.length)},(_,i)=>(outer[i]??0)-(inner[i]??0));
 const ib=polynomialBounds(inner,a,b),ob=polynomialBounds(outer,a,b),db=polynomialBounds(diff,a,b);
 assert(ib[0]>=-1e-7&&ob[0]>=-1e-7&&db[0]>=-1e-7&&ob[1]>1e-7&&ob[1]<=100000,'Radiuslar manfiy, kesishgan yoki juda katta. Oraliqni bo‘ling.');
 return {xRange:[a,b],outer:[...outer],inner:[...inner]};
}
function ticks(a,b){
 const raw=(b-a)/5,pow=10**Math.floor(Math.log10(raw)),step=([1,2,5,10].find(n=>n*pow>=raw)||10)*pow;
 const out=[];for(let k=Math.ceil(a/step-1e-9);k<=Math.floor(b/step+1e-9)&&out.length<12;k++)out.push(Number((k*step).toPrecision(8)));
 return out;
}
function line(ctx,a,b){ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke()}
function path(ctx,pts,closed=false){if(!pts.length)return;ctx.beginPath();ctx.moveTo(...pts[0]);for(const p of pts.slice(1))ctx.lineTo(...p);if(closed)ctx.closePath()}
function samples(a,b,n,fn){return Array.from({length:n+1},(_,i)=>fn(a+(b-a)*i/n))}
function text(ctx,s,x,y,align,color,size){
 ctx.font=size+'px Arial,sans-serif';ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(s,x,y);
}
// Hollow endpoints erase the underlying stroke. All coordinates retain a single scale.
function endpointDot(ctx,x,y,r,open,color,background){
 ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=open?background:color;ctx.fill();
 ctx.strokeStyle=color;ctx.lineWidth=Math.max(1.8,r*.32);ctx.stroke();
}
function arrow(ctx,x,y,dir,color,size){
 ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(x-dir*size,y-size*.5);ctx.lineTo(x,y);ctx.lineTo(x-dir*size,y+size*.5);ctx.stroke();
}
function placeLabels(ctx,marks,bounds,font,palette){
 const occupied=[],gap=font*.4;
 ctx.font=font+'px Arial,sans-serif';
 for(const m of marks){
  const width=Math.min(bounds.r-bounds.l,Math.max(font,ctx.measureText(m.label).width+4)),height=Math.min(font*1.15,bounds.b-bounds.t);
  if(width<=0||height<=0)continue;
  let best=null,cost=Infinity;
  for(const offset of [gap,font*1.2,font*2.1,font*3.2])for(const [dx,dy] of [[1,-1],[-1,-1],[1,1],[-1,1],[0,-1],[0,1]]){
   const l=clamp(m.x+(dx>0?offset:dx<0?-offset-width:-width/2),bounds.l,bounds.r-width),t=clamp(m.y+(dy<0?-offset-height:offset),bounds.t,bounds.b-height),r=l+width,b=t+height;
   const overlap=occupied.reduce((n,z)=>n+Math.max(0,Math.min(r,z.r)-Math.max(l,z.l))*Math.max(0,Math.min(b,z.b)-Math.max(t,z.t)),0);
   const touches=marks.filter(q=>q.x>=l-5&&q.x<=r+5&&q.y>=t-5&&q.y<=b+5).length;
   const score=overlap*1000+touches*1000+Math.hypot((l+r)/2-m.x,(t+b)/2-m.y);
   if(score<cost){cost=score;best={l,t,r,b};}
  }
  if(!best)continue;occupied.push(best);
  const cx=(best.l+best.r)/2,cy=(best.t+best.b)/2;
  if(Math.hypot(cx-m.x,cy-m.y)>font*2.2){ctx.strokeStyle=palette.hint;ctx.lineWidth=1;line(ctx,[m.x,m.y],[clamp(m.x,best.l,best.r),clamp(m.y,best.t,best.b)]);}
  ctx.fillStyle=palette.background??'#101110';ctx.fillRect(best.l,best.t,width,height);
  ctx.font=font+'px Arial,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=palette.ink;ctx.fillText(m.label,cx,cy,Math.max(1,width-2));
 }
}
export function drawNumberLine(ctx,o,x,y,w,h,progress,palette){
 const p=clamp(progress),[a,b]=o.xRange,font=Math.max(14,Math.min(28,w/24,h/5)),pad=font*1.6;
 if(w<=pad*2||h<font*2)return;
 const l=x+pad,r=x+w-pad,Y=y+h*.48,X=v=>l+(v-a)/(b-a)*(r-l),radius=Math.max(4,font*.24);
 const background=palette.background??'#101110',stop=a+(b-a)*p;
 ctx.save();ctx.lineWidth=2;ctx.strokeStyle=palette.ink;line(ctx,[l,Y],[r,Y]);arrow(ctx,r,Y,1,palette.ink,font*.45);
 const ends=[...new Set(o.intervals.flatMap(v=>[v.from,v.to]).filter(v=>v!==null))];
 for(const t of ticks(a,b)){const xx=X(t);ctx.strokeStyle=palette.ink;line(ctx,[xx,Y-4],[xx,Y+4]);if(ends.every(v=>Math.abs(X(v)-xx)>font*1.5))text(ctx,String(t),xx,Y+font,'center',palette.ink,font*.8);}
 const marks=[];
 for(const v of o.intervals){
  const lo=v.from??a,hi=v.to??b,visible=Math.min(hi,stop),color=palette[v.color];
  if(visible<lo||p===0)continue;
  ctx.strokeStyle=color;ctx.lineWidth=Math.max(4,font*.24);line(ctx,[X(lo),Y],[X(visible),Y]);
  if(v.from===null)arrow(ctx,l,Y,-1,color,font*.65);
  else marks.push({x:X(lo),y:Y,label:String(lo),open:!v.leftClosed,color});
  if(visible>=hi){if(v.to===null)arrow(ctx,r,Y,1,color,font*.65);else if(hi!==lo)marks.push({x:X(hi),y:Y,label:String(hi),open:!v.rightClosed,color});}
 }
 const unique=marks.filter((m,i)=>marks.findIndex(q=>q.x===m.x)===i);
 placeLabels(ctx,unique,{l:x+2,r:x+w-2,t:y+2,b:Y-radius-2},font*.9,palette);
 for(const m of unique)endpointDot(ctx,m.x,m.y,radius,m.open,m.color,background);
 if(!o.intervals.length&&p>=.999)text(ctx,'∅',x+w/2,y+h*.8,'center',palette.ink,font);
 ctx.restore();
}
export function drawPlot(ctx,o,x,y,w,h,progress,palette,{fitAxes=false}={}){
 const [a,b]=o.xRange,[c,d]=o.yRange,p=clamp(progress);
 const font=Math.max(12,Math.min(32,w/23,h/18)),legends=o.curves.concat(o.regions.filter(r=>r.label));
 const legendH=Math.min(h*.34,Math.ceil(legends.length/2)*font*1.5);
 const left=x+font*2.4,right=x+w-font*1.1,top=y+font*.85,bottom=y+h-legendH-font*1.45;
 if(right<=left||bottom<=top)return;
 const availableX=(right-left)/(b-a),availableY=(bottom-top)/(d-c),scale=Math.min(availableX,availableY);
 // Function sign/zero plots can use independently labelled scales to fill the
 // panel. Keep equal scales for all existing non-lesson and geometric diagrams.
 const unequal=fitAxes&&Math.max(availableX,availableY)/scale>1.30;
 const sx=unequal?availableX:scale,sy=unequal?availableY:scale;
 const lx=(left+right-(b-a)*sx)/2,ty=(top+bottom-(d-c)*sy)/2,rx=lx+(b-a)*sx,by=ty+(d-c)*sy;
 const X=v=>lx+(v-a)*sx,Y=v=>ty+(d-v)*sy;
 const P=(u,v)=>[X(u),Y(clamp(v,c-(d-c)*3,d+(d-c)*3))];
 const xt=ticks(a,b),yt=ticks(c,d);
 ctx.save();ctx.lineWidth=1.5;ctx.strokeStyle='#424b46';
 for(const u of xt)line(ctx,[X(u),ty],[X(u),by]);
 for(const v of yt)line(ctx,[lx,Y(v)],[rx,Y(v)]);
 ctx.save();ctx.beginPath();ctx.rect(lx,ty,rx-lx,by-ty);ctx.clip();
 for(const r of o.regions){
  const [l,end]=r.interval,stop=Math.min(end,a+(b-a)*p);if(stop<=l)continue;
  const A=o.curves[r.first].coefficients,B=o.curves[r.second].coefficients;
  const diff=Array.from({length:Math.max(A.length,B.length)},(_,i)=>(A[i]??0)-(B[i]??0));
  const cuts=[l,...roots(diff,l,stop),stop];
  for(let i=1;i<cuts.length;i++){
   const lo=cuts[i-1],hi=cuts[i];
   path(ctx,samples(lo,hi,80,u=>P(u,polynomial(A,u))).concat(samples(lo,hi,80,u=>P(u,polynomial(B,u))).reverse()),true);
   ctx.fillStyle=palette[r.color];ctx.globalAlpha=.32;ctx.fill();ctx.globalAlpha=1;
  }
 }
 ctx.strokeStyle='#c9d1ca';ctx.lineWidth=2.6;
 if(a<=0&&b>=0)line(ctx,[X(0),ty],[X(0),by]);
 if(c<=0&&d>=0)line(ctx,[lx,Y(0)],[rx,Y(0)]);
 for(const curve of o.curves){
  const [l,end]=curve.domain,stop=Math.min(end,a+(b-a)*p);if(stop<=l)continue;
  path(ctx,samples(l,stop,140,u=>P(u,polynomial(curve.coefficients,u))));
  ctx.strokeStyle=palette[curve.color];ctx.lineWidth=4;ctx.lineJoin='round';ctx.stroke();
 }
 const marks=o.marks.filter(m=>p>0&&m.x<=a+(b-a)*p).map(m=>({...m,color:palette[m.color??'ink']}));
 const dots=marks.slice();
 for(const curve of o.curves)for(const [i,k] of ['leftClosed','rightClosed'].entries()){
  const u=curve.domain[i],v=polynomial(curve.coefficients,u);
  if(p>0&&curve[k]!==undefined&&u<=a+(b-a)*p&&v>=c&&v<=d&&!dots.some(m=>m.x===u&&m.y===v))dots.push({x:u,y:v,open:!curve[k],color:palette[curve.color]});
 }
 ctx.restore();
 // Endpoints at graph borders are not clipped into semicircles.
 for(const u of xt)text(ctx,String(u),X(u),by+font*.48,'center',palette.ink,font*.75);
 for(const v of yt)text(ctx,String(v),lx-font*.25,Y(v),'right',palette.ink,font*.75);
 if(a<=0&&b>=0)text(ctx,'y',X(0),ty-font*.45,'center',palette.hint,font);
 if(c<=0&&d>=0)text(ctx,'x',rx+font*.45,Y(0),'center',palette.hint,font);
 if(unequal)text(ctx,'x / y masshtabi farqli',right,top-font*.48,'right',palette.hint,font*.68);
 placeLabels(ctx,marks.map(m=>({...m,x:X(m.x),y:Y(m.y)})),{l:lx,r:rx,t:ty,b:by},font*.8,palette);
 for(const m of dots)endpointDot(ctx,X(m.x),Y(m.y),Math.max(4,font*.23),m.open===true,m.color,palette.background??'#101110');
 legends.forEach((v,i)=>{
  const xx=x+(i%2)*w/2+font*.4,yy=y+h-legendH+Math.floor(i/2)*font*1.4+font*.65;
  ctx.fillStyle=palette[v.color];ctx.fillRect(xx,yy-4,font*.7,8);
  ctx.font=font+'px Arial,sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(v.label,xx+font*.95,yy,w/2-font*1.5);
 });
 ctx.restore();
}
export function drawRevolution(ctx,o,x,y,w,h,progress,palette){
 const [a,b]=o.xRange,rmax=polynomialBounds(o.outer,a,b)[1],p=clamp(progress),angle=Math.PI*2*p;
 const pad=42,scale=Math.min((w-pad*2)/(b-a+.86*rmax),(h-pad*2)/(2.1*rmax));
 if(!(scale>0))return;
 const project=(u,r,t)=>[x+w/2+(u-(a+b)/2+.43*r*Math.sin(t))*scale,y+h/2-r*Math.cos(t)*scale-.20*r*Math.sin(t)*scale];
 const profile=(c,t)=>samples(a,b,48,u=>project(u,Math.max(0,polynomial(c,u)),t));
 ctx.save();ctx.strokeStyle='#a4b3ab';ctx.lineWidth=2.5;line(ctx,[x+pad*.35,y+h/2],[x+w-pad*.35,y+h/2]);
 text(ctx,'x',x+w-pad*.35,y+h/2-22,'right',palette.hint,28);
 const segments=Math.max(1,Math.ceil(20*p)),hasInner=polynomialBounds(o.inner,a,b)[1]>1e-7;
 for(const c of hasInner?[o.inner,o.outer]:[o.outer]){
  for(let i=0;i<segments;i++){
   if(angle>0){path(ctx,profile(c,angle*i/segments).concat(profile(c,angle*(i+1)/segments).reverse()),true);ctx.fillStyle=palette[c===o.outer?o.color:'hint'];ctx.globalAlpha=c===o.outer?.12:.08;ctx.fill();ctx.globalAlpha=1;}
  }
 }
 for(const u of [a,b]){
  const R=Math.max(0,polynomial(o.outer,u)),r=Math.max(0,polynomial(o.inner,u));
  if(angle>0){path(ctx,samples(0,angle,40,t=>project(u,R,t)).concat(samples(0,angle,40,t=>project(u,r,t)).reverse()),true);ctx.fillStyle=palette.hint;ctx.globalAlpha=.18;ctx.fill();ctx.globalAlpha=1;}
  ctx.strokeStyle=palette.hint;ctx.lineWidth=2;path(ctx,samples(0,angle,40,t=>project(u,R,t)));ctx.stroke();
  if(hasInner){path(ctx,samples(0,angle,40,t=>project(u,r,t)));ctx.stroke();}
 }
 for(let i=1;i<segments;i+=3){ctx.strokeStyle=palette.hint;ctx.globalAlpha=.42;ctx.lineWidth=1.5;path(ctx,profile(o.outer,angle*i/segments));ctx.stroke();ctx.globalAlpha=1;}
 for(const t of [0,angle]){
  const outer=profile(o.outer,t),inner=profile(o.inner,t);
  path(ctx,outer.concat(inner.slice().reverse()),true);ctx.fillStyle=palette[o.color];ctx.globalAlpha=.23;ctx.fill();ctx.globalAlpha=1;
  ctx.strokeStyle=palette[o.color];ctx.lineWidth=3.5;path(ctx,outer);ctx.stroke();
  ctx.strokeStyle=palette.hint;path(ctx,inner);ctx.stroke();
 }
 text(ctx,String(a),project(a,0,0)[0],y+h/2+24,'center',palette.ink,28);
 text(ctx,String(b),project(b,0,0)[0],y+h/2+24,'center',palette.ink,28);
 text(ctx,Math.round(p*360)+'°',x+w-pad*.5,y+24,'right',palette.hint,30);
 ctx.restore();
}
