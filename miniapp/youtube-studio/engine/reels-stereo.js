// Deterministic, bounded stereometry DSL. World coordinates are never screen coordinates.
const kinds=['pyramid','prism','cone','cylinder','sphere','polygon','segment','point'];
const colors=['ink','accent','hint','answer'];
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const num=(n,a,b)=>typeof n==='number'&&Number.isFinite(n)&&n>=a&&n<=b;
const point=(v,n=3)=>Array.isArray(v)&&v.length===n&&v.every(x=>num(x,-1000,1000));
const positive=v=>num(v,.001,1000);
const clamp=v=>Math.max(0,Math.min(1,v));
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>Math.hypot(...a);
function convexPolygon(p){
 const n=cross(sub(p[1],p[0]),sub(p[2],p[0])),len=norm(n);
 if(len<1e-8)return false;
 const span=Math.max(...p.map(v=>norm(sub(v,p[0]))));
 if(p.some(v=>Math.abs(dot(sub(v,p[0]),n))/len>1e-7*Math.max(1,span)))return false;
 // Strict convexity and cyclic ordering: reject duplicate vertices and self-crossing bases.
 for(let i=0;i<p.length;i++){
  const a=p[i],b=p[(i+1)%p.length],edge=sub(b,a);
  if(norm(edge)<1e-8)return false;
  for(let j=0;j<p.length;j++)if(j!==i&&j!==(i+1)%p.length&&dot(cross(edge,sub(p[j],a)),n)/len<=1e-9)return false;
 }
 return true;
}
export function validateStereo(o){
 const view=o.view??[35,22];
 check(Array.isArray(view)&&view.length===2&&num(view[0],-180,180)&&num(view[1],-80,80),'Fazoviy kamera burchagi xato.');
 check(Array.isArray(o.parts)&&o.parts.length>=1&&o.parts.length<=24,'Fazoviy chizma 1–24 qismdan iborat bo‘lsin.');
 const parts=o.parts.map((p,i)=>{
  check(p&&kinds.includes(p.kind)&&colors.includes(p.color),'Fazoviy shakl turi yoki rangi xato.');
  const from=p.from??i/o.parts.length,to=p.to??(i+1)/o.parts.length;
  check(num(from,0,1)&&num(to,from,1),'Fazoviy chizma animatsiya vaqti xato.');
  check(p.label===undefined||typeof p.label==='string'&&p.label.trim().length>0&&p.label.length<=36,'Fazoviy belgi xato.');
  const q={kind:p.kind,color:p.color,from,to,dashed:p.dashed===true,fill:p.fill===true,...(p.label?{label:p.label}:{})};
  if(p.kind==='pyramid'||p.kind==='prism'){
   const z=p.baseZ??0;
   check(num(z,-1000,1000)&&Array.isArray(p.base)&&p.base.length>=3&&p.base.length<=12&&p.base.every(v=>point(v,2)),'Piramida yoki prizma asosi xato.');
   check(convexPolygon(p.base.map(v=>[...v,z])),'Asos qavariq, tartiblangan, takrorlanmagan ko‘pburchak bo‘lsin.');
   Object.assign(q,{base:p.base.map(v=>[...v]),baseZ:z});
   if(p.kind==='pyramid'){check(point(p.apex)&&p.apex[2]>z+.001,'Piramida uchi asosdan yuqorida bo‘lsin.');q.apex=[...p.apex];}
   else{check(positive(p.height)&&z+p.height<=2000,'Prizma balandligi xato.');q.height=p.height;}
  }else if(['cone','cylinder','sphere'].includes(p.kind)){
   check(point(p.center)&&positive(p.radius),'Markaz yoki radius xato.');
   Object.assign(q,{center:[...p.center],radius:p.radius});
   if(p.kind!=='sphere'){check(positive(p.height),'Balandlik xato.');q.height=p.height;}
  }else{
   const min=p.kind==='point'?1:p.kind==='segment'?2:3,max=p.kind==='polygon'?12:min;
   check(Array.isArray(p.points)&&p.points.length>=min&&p.points.length<=max&&p.points.every(v=>point(v)),'Kesim, kesma yoki nuqta koordinatasi xato.');
   if(p.kind==='segment')check(norm(sub(p.points[0],p.points[1]))>1e-8,'Kesma uzunligi nol.');
   if(p.kind==='polygon')check(convexPolygon(p.points),'Kesim bitta tekislikdagi qavariq ko‘pburchak bo‘lsin.');
   q.points=p.points.map(v=>[...v]);
  }
  return q;
 });
 return {view:[...view],parts};
}
export function projectPoint(v,view){
 const a=view[0]*Math.PI/180,e=view[1]*Math.PI/180;
 const u=v[0]*Math.cos(a)-v[1]*Math.sin(a),d=v[0]*Math.sin(a)+v[1]*Math.cos(a);
 return [u,d*Math.sin(e)-v[2]*Math.cos(e)];
}
const ring=(c,r,z)=>Array.from({length:65},(_,i)=>{const a=i*Math.PI/32;return [c[0]+r*Math.cos(a),c[1]+r*Math.sin(a),z]});
const closed=ps=>[...ps,ps[0]];
const mean=ps=>ps[0].map((_,i)=>ps.reduce((s,p)=>s+p[i],0)/ps.length);
function geometry(p){
 if(p.kind==='pyramid'||p.kind==='prism'){
  const base=p.base.map(v=>[...v,p.baseZ]),top=p.kind==='pyramid'?[p.apex]:base.map(v=>[v[0],v[1],v[2]+p.height]);
  const edges=base.map((v,i)=>[v,top[p.kind==='pyramid'?0:i]]);
  const lines=[closed(base),...edges,...(top.length>1?[closed(top)]:[])];
  return {lines,anchor:top.length===1?top[0]:mean(top)};
 }
 if(p.kind==='cone'||p.kind==='cylinder'){
  const base=ring(p.center,p.radius,p.center[2]),z=p.center[2]+p.height;
  const top=p.kind==='cone'?null:ring(p.center,p.radius,z);
  const edges=[0,16,32,48].map(i=>[base[i],top?top[i]:[p.center[0],p.center[1],z]]);
  return {lines:[base,...edges,...(top?[top]:[])],anchor:[p.center[0],p.center[1],z]};
 }
 if(p.kind==='sphere')return {sphere:true,anchor:p.center};
 return {lines:p.kind==='point'?[]:[p.kind==='polygon'?closed(p.points):p.points],anchor:mean(p.points),polygon:p.kind==='polygon'?p.points:null};
}
function stage(p,t){return p.from===p.to?Number(t>=p.from):clamp((t-p.from)/(p.to-p.from))}
export function stereoLayout(o,x,y,w,h){
 const project=v=>projectPoint(v,o.view);
 const entries=o.parts.map(p=>({p,g:geometry(p)}));
 const bounds=[];
 for(const {p,g} of entries){
  if(g.sphere){const [a,b]=project(p.center);bounds.push([a-p.radius,b-p.radius],[a+p.radius,b+p.radius]);}
  else{bounds.push(...g.lines.flat().map(project),project(g.anchor));}
 }
 const minX=Math.min(...bounds.map(v=>v[0])),maxX=Math.max(...bounds.map(v=>v[0])),minY=Math.min(...bounds.map(v=>v[1])),maxY=Math.max(...bounds.map(v=>v[1]));
 const pad=Math.min(w,h)*.12,scale=Math.min((w-2*pad)/Math.max(.001,maxX-minX),(h-2*pad)/Math.max(.001,maxY-minY));
 const map=v=>{const p=project(v);return [x+w/2+(p[0]-(minX+maxX)/2)*scale,y+h/2+(p[1]-(minY+maxY)/2)*scale]};
 return {entries,scale,map,pad};
}
function stroke(ctx,pts,p){
 if(p<=0||pts.length<2)return;
 const lengths=pts.slice(1).map((v,i)=>norm(sub(v,pts[i]))),total=lengths.reduce((a,b)=>a+b,0);
 let left=total*p;ctx.beginPath();ctx.moveTo(...pts[0]);
 for(let i=0;i<lengths.length&&left>0;i++){
  const len=lengths[i];if(!len)continue;
  const q=Math.min(1,left/len);ctx.lineTo(...pts[i].map((v,j)=>v+(pts[i+1][j]-v)*q));left-=len;
 }ctx.stroke();
}
export function drawStereo(ctx,o,x,y,w,h,progress,palette){
 const {entries,scale,map,pad}=stereoLayout(o,x,y,w,h),t=clamp(progress);
 if(!(scale>0))return;
 ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
 for(const {p,g} of entries){
  const q=stage(p,t);if(q<=0)continue;
  const color=palette[p.color];ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=3.2;ctx.lineCap='round';ctx.lineJoin='round';
  ctx.setLineDash(p.dashed?[10,8]:[]);
  if(g.sphere){
   const [cx,cy]=map(p.center),r=p.radius*scale;
   if(p.fill&&q>.65){ctx.globalAlpha=.13*clamp((q-.65)/.35);ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}
   ctx.beginPath();ctx.arc(cx,cy,r,-Math.PI/2,-Math.PI/2+Math.PI*2*clamp(q/.75));ctx.stroke();
   if(q>.75){ctx.setLineDash([9,7]);ctx.globalAlpha=.65;stroke(ctx,ring(p.center,p.radius,p.center[2]).map(map),clamp((q-.75)/.25));ctx.globalAlpha=1;}
  }else if(p.kind==='point'){
   const [a,b]=map(p.points[0]);ctx.beginPath();ctx.arc(a,b,4+2*q,0,Math.PI*2);ctx.fill();
  }else{
   if(g.polygon&&p.fill&&q>=.95){ctx.beginPath();ctx.moveTo(...map(g.polygon[0]));for(const v of g.polygon.slice(1))ctx.lineTo(...map(v));ctx.closePath();ctx.globalAlpha=.18;ctx.fill();ctx.globalAlpha=1;}
   g.lines.forEach((line,i)=>stroke(ctx,line.map(map),clamp(q*g.lines.length-i)));
  }
  ctx.setLineDash([]);
  if(p.label&&q>=.85){
   const [a,b]=map(g.anchor),font=Math.max(19,Math.min(34,pad*.45));
   ctx.font=font+'px Arial,sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';
   const tw=ctx.measureText(p.label).width,xx=Math.max(x+3,Math.min(x+w-tw-4,a+9)),yy=Math.max(y+font/2,Math.min(y+h-font/2,b-font*.62));
   ctx.strokeStyle=palette.background;ctx.lineWidth=5;ctx.strokeText(p.label,xx,yy,w-8);ctx.fillStyle=color;ctx.fillText(p.label,xx,yy,w-8);
  }
 }
 ctx.restore();
}
