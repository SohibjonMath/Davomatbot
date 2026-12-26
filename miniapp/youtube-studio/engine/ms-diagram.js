// Strict renderable geometry subset. Coordinates describe a 2D drawing or projection.
// This validates structure and drawing references, not mathematical theorems.
const fail=(at='')=>{throw Object.assign(Error('errDiagram'),{code:'errDiagram',status:400,at});};
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const has=(v,k)=>Object.hasOwn(v,k);
function only(v,keys,at=''){if(!plain(v)||Object.keys(v).some(k=>!keys.includes(k)))fail(at);}
const numeric=v=>typeof v==='number'?v:typeof v==='string'&&/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(v.trim())?Number(v):NaN;
const num=v=>Number.isFinite(numeric(v))&&Math.abs(numeric(v))<=1e6;
const id=v=>typeof v==='string'&&/^[A-Za-z][A-Za-z0-9_]{0,19}$/.test(v);
const label=v=>typeof v==='string'&&v.length<=30&&!/[\u0000-\u001f<>]/.test(v);
export function renderableDiagram(spec){
 if(spec===null)return null;
 only(spec,['kind','points','segments','circles','constraints','arcs','rightAngles','labels']);
 spec={...spec,segments:spec.segments??[],circles:spec.circles??[]};
 if(!['plane','solid','graph','venn'].includes(spec.kind)||!Array.isArray(spec.points)||!spec.points.length||spec.points.length>100||!Array.isArray(spec.segments)||spec.segments.length>160||!Array.isArray(spec.circles)||spec.circles.length>40)fail();
 // Constraints are descriptive metadata; only drawable coordinates are required.
 const points=spec.points.map((p,i)=>{const at='points['+i+']';only(p,['id','x','y','label'],at);if(!id(p.id))fail(at+'.id');if(!num(p.x))fail(at+'.x');if(!num(p.y))fail(at+'.y');if(!label(p.label??''))fail(at+'.label');return {id:p.id,x:numeric(p.x),y:numeric(p.y),label:p.label??''};});
 const map=new Map(points.map(p=>[p.id,p]));if(map.size!==points.length)fail('points.id');
 const segments=spec.segments.map((s,i)=>{const at='segments['+i+']';only(s,['from','to','dashed'],at);const a=map.get(s.from),b=map.get(s.to);if(!a)fail(at+'.from');if(!b)fail(at+'.to');if(s.from===s.to||a.x===b.x&&a.y===b.y)fail(at);if(has(s,'dashed')&&typeof s.dashed!=='boolean')fail(at+'.dashed');return {from:s.from,to:s.to,dashed:s.dashed===true};});
 const circles=spec.circles.map((c,i)=>{const at='circles['+i+']';only(c,['center','radius'],at);if(!map.has(c.center))fail(at+'.center');if(!num(c.radius)||numeric(c.radius)<=0)fail(at+'.radius');return {center:c.center,radius:numeric(c.radius)};});
 const annotations=spec.labels??[];if(!Array.isArray(annotations)||annotations.length>40)fail('labels');
 const labels=annotations.map((p,i)=>{const at='labels['+i+']';only(p,['x','y','text'],at);if(!num(p.x)||!num(p.y)||!label(p.text)||!p.text.trim())fail(at);return {x:numeric(p.x),y:numeric(p.y),text:p.text};});
 const arcs=spec.arcs??[],rightAngles=spec.rightAngles??[];
 if(!Array.isArray(arcs)||arcs.length>20||!Array.isArray(rightAngles)||rightAngles.length>20)fail('annotations');
 const vector=(a,b)=>{if(!map.has(a)||!map.has(b)||a===b)fail('annotations.point');const p=map.get(a),q=map.get(b),x=q.x-p.x,y=q.y-p.y,r=Math.hypot(x,y);if(r<1e-9)fail('annotations.point');return {x,y,r};};
 const checkedArcs=arcs.map(a=>{only(a,['center','from','to','clockwise'],'arcs');const u=vector(a.center,a.from),v=vector(a.center,a.to);if(a.from===a.to||Math.hypot(u.x-v.x,u.y-v.y)<1e-9||Math.abs(u.r-v.r)>Math.max(u.r,v.r)*.001||typeof a.clockwise!=='boolean')fail('arcs');return {center:a.center,from:a.from,to:a.to,clockwise:a.clockwise};});
 const checkedAngles=rightAngles.map(a=>{only(a,['vertex','from','to'],'rightAngles');const u=vector(a.vertex,a.from),v=vector(a.vertex,a.to);if(spec.kind==='plane'&&Math.abs(u.x*v.x+u.y*v.y)>u.r*v.r*.001)fail('rightAngles');return {vertex:a.vertex,from:a.from,to:a.to};});
 if(!segments.length&&!circles.length&&!checkedArcs.length)fail();
 return {kind:spec.kind,points,segments,circles,...(checkedArcs.length?{arcs:checkedArcs}:{}),...(checkedAngles.length?{rightAngles:checkedAngles}:{}),...(labels.length?{labels}:{})};
}
// Convert the legacy ExamOne geometry schema to the shared vector layout.
export function examPlaneDiagram(d){
 if(!d)return null;
 const ids=new Map(d.points.map((p,i)=>[p.id,'P'+(i+1)]));
 return {kind:'plane',points:d.points.map(p=>({id:ids.get(p.id),x:p.x,y:p.y,label:p.label??p.id})),segments:d.segments.map(s=>({from:ids.get(s.from??s[0]),to:ids.get(s.to??s[1])})),circles:(d.circles??[]).map(c=>({center:ids.get(c.center),radius:c.radius})),...(d.labels?.length?{labels:d.labels}:{}),...(d.arcs?.length?{arcs:d.arcs.map(a=>({center:ids.get(a.center),from:ids.get(a.from),to:ids.get(a.to),clockwise:a.clockwise}))}:{}),...(d.rightAngles?.length?{rightAngles:d.rightAngles.map(a=>({vertex:ids.get(a.vertex),from:ids.get(a.from),to:ids.get(a.to)}))}:{})};
}
// A single vector layout for student, admin and print consumers.
// Never change source coordinates or invent missing mathematical objects.
const FONT=14, INK=1.7, PAD=16, MAX_W=340, MAX_H=214;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const round=v=>Number(v.toFixed(3));
const overlaps=(a,b,g=0)=>a.left<b.right+g&&a.right>b.left-g&&a.top<b.bottom+g&&a.bottom>b.top-g;
const box=(x,y,w,h)=>({left:x,top:y,right:x+w,bottom:y+h});
const contains=(r,p)=>p.x>=r.left&&p.x<=r.right&&p.y>=r.top&&p.y<=r.bottom;
function lineHits(r,a,b){
 // Parametric segment / rectangle clipping, including horizontal/vertical lines.
 let lo=0,hi=1;
 for(const [v,d,min,max] of [[a.x,b.x-a.x,r.left,r.right],[a.y,b.y-a.y,r.top,r.bottom]]){
  if(Math.abs(d)<1e-12){if(v<min||v>max)return false;continue;}
  let t=(min-v)/d,u=(max-v)/d;if(t>u)[t,u]=[u,t];lo=Math.max(lo,t);hi=Math.min(hi,u);if(lo>hi)return false;
 }
 return true;
}
function circleHits(r,c){
 const near=Math.hypot(c.x-clamp(c.x,r.left,r.right),c.y-clamp(c.y,r.top,r.bottom));
 const far=Math.hypot(Math.max(Math.abs(c.x-r.left),Math.abs(c.x-r.right)),Math.max(Math.abs(c.y-r.top),Math.abs(c.y-r.bottom)));
 return near<=c.r+1.5&&far>=c.r-1.5;
}
function circleRange(r,c){
 const near=Math.hypot(c.x-clamp(c.x,r.left,r.right),c.y-clamp(c.y,r.top,r.bottom));
 const far=Math.hypot(Math.max(Math.abs(c.x-r.left),Math.abs(c.x-r.right)),Math.max(Math.abs(c.y-r.top),Math.abs(c.y-r.bottom)));
 return {near,far};
}
function textWidth(s){
 // Conservative metrics independent of browser font measurement, also usable on the server.
 return Math.max(9,[...s].reduce((w,c)=>w+(/[ilI1.,:;!|'\u2032]/u.test(c)?.36:/[MW@%]/u.test(c)?.98:.79)*FONT,0)+4);
}
// Set captions use a separate search. An exclusive region is preferred, but
// nested or tiny circles can make it impossible; preserve geometry in that case.
function vennCaption(p,owner,circles,lines,occupied,dots){
 const raw=p.label,split=/^(.+?)\s+(\([^()]+\))$/u.exec(raw);
 const forms=[[raw],...(split?[[split[1],split[2]]]:[])];
 let best=null,bestCost=Infinity;
 for(const [index,rows] of forms.entries()){
  const width=Math.max(...rows.map(textWidth)),height=19+(rows.length-1)*16;
  // Search the full disk, not just a fixed 40px neighbourhood.
  const step=Math.max(2,owner.r/24),extent=Math.ceil(owner.r/step);
  for(let ix=-extent;ix<=extent;ix++)for(let iy=-extent;iy<=extent;iy++){
   const dx=ix*step,dy=iy*step,r=box(p.x+dx-width/2,p.y+dy-height/2,width,height);
   const own=circleRange(r,owner);
   if(own.far>owner.r-4||occupied.some(q=>overlaps(r,q,4))||lines.some(l=>lineHits({left:r.left-3,top:r.top-3,right:r.right+3,bottom:r.bottom+3},l.a,l.b))||dots.some(q=>contains({left:r.left-4,top:r.top-4,right:r.right+4,bottom:r.bottom+4},q)))continue;
   const other=circles.filter(c=>c!==owner).map(c=>({c,...circleRange(r,c)}));
   const crosses=other.filter(({c,near,far})=>near<c.r+4&&far>c.r-4).length;
   const shared=other.filter(({c,near})=>near<c.r+4).length;
   // Lexicographic priorities: clear all curves, exclusive membership, then
   // one-line text, comfortable margin, proximity to the circle centre.
   const clearance=Math.min(owner.r-own.far,...other.map(({c,near,far})=>near>=c.r?near-c.r:far<=c.r?c.r-far:0));
   const cost=crosses*1e6+shared*1e4+index*120+Math.hypot(dx,dy)*.4-Math.min(clearance,14)*2;
   if(cost<bestCost){bestCost=cost;best={r,rows};}
  }
 }
 return best;
}
function candidates(p,w,h,centerLabel){
 const result=[];
 if(centerLabel){
  // Venn labels represent a whole set, not a geometric point. Search within
  // the owning circle, including the exclusive region away from intersections.
  for(const dx of [0,-8,8,-16,16,-24,24,-32,32,-40,40])for(const dy of [0,-8,8,-16,16,-24,24,-32,32,-40,40])result.push({r:box(p.x+dx-w/2,p.y+dy-h/2,w,h),cost:-12+Math.hypot(dx,dy)*.5});
 }
 for(const gap of [8,15,24,38,56,80,112]){
  for(const [dx,dy] of [[1,-1],[-1,-1],[1,1],[-1,1],[0,-1],[0,1],[1,0],[-1,0]]){
   const x=dx===0?p.x-w/2:dx>0?p.x+gap:p.x-gap-w;
   const y=dy===0?p.y-h/2:dy>0?p.y+gap:p.y-gap-h;
   result.push({r:box(x,y,w,h),cost:gap*.65+(dx&&dy?1:0)});
  }
 }
 return result;
}
export function layoutMsDiagram(spec){
 const d=renderableDiagram(spec);if(!d)return null;
 const source=new Map(d.points.map(p=>[p.id,p])),xs=d.points.map(p=>p.x),ys=d.points.map(p=>p.y);
 for(const c of d.circles){const p=source.get(c.center);xs.push(p.x-c.radius,p.x+c.radius);ys.push(p.y-c.radius,p.y+c.radius);}
 const arcPaths=(d.arcs??[]).map(a=>{const c=source.get(a.center),p=source.get(a.from),q=source.get(a.to),r=Math.hypot(p.x-c.x,p.y-c.y),start=Math.atan2(p.y-c.y,p.x-c.x),end=Math.atan2(q.y-c.y,q.x-c.x),tau=2*Math.PI;const sweep=a.clockwise?-((start-end+tau)%tau):((end-start+tau)%tau);if(Math.abs(sweep)<1e-9)fail('arcs');const count=Math.max(2,Math.ceil(Math.abs(sweep)/(Math.PI/90)));const path=Array.from({length:count+1},(_,i)=>({x:c.x+r*Math.cos(start+sweep*i/count),y:c.y+r*Math.sin(start+sweep*i/count)}));for(const p of path){xs.push(p.x);ys.push(p.y);}return path;});
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const w=maxX-minX,h=maxY-minY,scale=Math.min(MAX_W/Math.max(w,1e-9),(d.kind==='venn'?254:MAX_H)/Math.max(h,1e-9));
 const points=d.points.map(p=>({...p,x:(p.x-minX)*scale,y:(maxY-p.y)*scale}));
 const map=new Map(points.map(p=>[p.id,p])),centers=new Set(d.circles.map(c=>c.center));
 const axisEnd=(p,k)=>p.label.trim()===k;
 const lines=d.segments.map(s=>{
  const a=map.get(s.from),b=map.get(s.to),sa=source.get(s.from),sb=source.get(s.to);
  const axis=d.kind==='graph'&&((sa.y===0&&sb.y===0&&(axisEnd(a,'x')||axisEnd(b,'x')))||(sa.x===0&&sb.x===0&&(axisEnd(a,'y')||axisEnd(b,'y'))));
  const arrow=axis?(axisEnd(b,'x')||axisEnd(b,'y')?'end':'start'):null;
  return {a,b,dashed:s.dashed,axis,arrow};
 });
 const annotationLine=(a,b)=>({a,b,dashed:false,axis:false,arrow:null,annotation:true});
 const project=p=>({x:(p.x-minX)*scale,y:(maxY-p.y)*scale});
 for(const path of arcPaths){const pts=path.map(project);for(let i=1;i<pts.length;i++)lines.push(annotationLine(pts[i-1],pts[i]));}
 for(const a of d.rightAngles??[]){const p=map.get(a.vertex),u=map.get(a.from),v=map.get(a.to),ul=Math.hypot(u.x-p.x,u.y-p.y),vl=Math.hypot(v.x-p.x,v.y-p.y),size=Math.min(10,ul/3,vl/3),dx=(u.x-p.x)*size/ul,dy=(u.y-p.y)*size/ul,ex=(v.x-p.x)*size/vl,ey=(v.y-p.y)*size/vl;const b={x:p.x+dx,y:p.y+dy},c={x:p.x+dx+ex,y:p.y+dy+ey},e={x:p.x+ex,y:p.y+ey};lines.push(annotationLine(b,c),annotationLine(c,e));}
 const circles=d.circles.map(c=>({...map.get(c.center),r:c.radius*scale}));
 const frameLabel=p=>d.kind==='venn'&&!centers.has(p.id)&&/^U(?:\s|\(|$)/u.test(p.label)&&lines.some(l=>(l.a===p||l.b===p)&&l.a.x===l.b.x)&&lines.some(l=>(l.a===p||l.b===p)&&l.a.y===l.b.y);
 const labels=[],occupied=[],dots=points.filter(p=>p.label&&!(d.kind==='venn'&&centers.has(p.id))&&!frameLabel(p)&&!lines.some(l=>l.arrow&&(l.arrow==='end'?l.b:l.a).id===p.id));
 // Place longer labels first; short labels then adapt to their reserved area.
 // Explicit mathematical annotations are text, not extra geometric vertices.
 for(const [i,a] of (d.labels??[]).entries()){
  const p=project(a),width=textWidth(a.text),height=FONT+5,r=box(p.x-width/2,p.y-height/2,width,height);
  occupied.push(r);labels.push({id:'annotation-'+i,text:a.text,rect:r,x:p.x,y:r.top+FONT,anchor:p,setLabel:true,rows:[a.text]});
 }
 const named=points.filter(p=>p.label).sort((a,b)=>(d.kind==='venn'?Number(centers.has(b.id))-Number(centers.has(a.id)):0)||textWidth(b.label)-textWidth(a.label));
 for(const p of named){
  const width=textWidth(p.label),height=FONT+5,inside=d.kind==='venn'&&centers.has(p.id),owner=inside?circles.find(c=>c.id===p.id):null;
  const caption=owner?vennCaption(p,owner,circles,lines,occupied,dots):null;
  let best=caption?.r??null,bestCost=Infinity;
  if(!caption)for(const c of candidates(p,width,height,inside)){
   const r=c.r;
   let cost=c.cost;
   for(const other of occupied)if(overlaps(r,other,4))cost+=10000;
   for(const q of dots)if(contains({left:r.left-4,right:r.right+4,top:r.top-4,bottom:r.bottom+4},q))cost+=450;
   for(const l of lines)if(lineHits(r,l.a,l.b))cost+=l.dashed?65:150;
   for(const circle of circles)if(circleHits(r,circle))cost+=150;
   if(owner){const far=Math.hypot(Math.max(Math.abs(owner.x-r.left),Math.abs(owner.x-r.right)),Math.max(Math.abs(owner.y-r.top),Math.abs(owner.y-r.bottom)));if(far>owner.r-2)cost+=3000+Math.max(0,far-owner.r)*20;}
   const overflow=Math.max(0,-r.left)+Math.max(0,r.right-w*scale)+Math.max(0,-r.top)+Math.max(0,r.bottom-h*scale);
   cost+=overflow*(inside?1.1:.23);
   if(cost<bestCost){bestCost=cost;best=r;}
  }
  // If an unusually dense drawing has no collision-free candidate, extend its
  // label area rather than hiding a name or drawing text on another name.
  if(occupied.some(r=>overlaps(best,r,4))){
   const top=Math.min(0,...occupied.map(r=>r.top))-height-8;
   best=box(p.x-width/2,top,width,height);
  }
  occupied.push(best);labels.push({id:p.id,text:p.label,rect:best,x:(best.left+best.right)/2,y:best.top+FONT,anchor:{x:p.x,y:p.y},setLabel:inside,rows:caption?.rows??[p.label]});
 }
 const left=Math.min(0,...occupied.map(r=>r.left))-PAD,top=Math.min(0,...occupied.map(r=>r.top))-PAD;
 const right=Math.max(w*scale,...occupied.map(r=>r.right))+PAD,bottom=Math.max(h*scale,...occupied.map(r=>r.bottom))+PAD;
 return {kind:d.kind,scale,viewBox:[left,top,right-left,bottom-top],lines,circles,dots,labels};
}
// Suppress only mathematically redundant strokes, never infer an incidence
// from a visually close point. Keep the original coordinates and named dots.
function visibleLines(layout){
 if(layout.kind!=='plane')return layout.lines;
 const lines=layout.lines;
 const lengths=lines.map(l=>Math.hypot(l.b.x-l.a.x,l.b.y-l.a.y));
 const epsilon=1e-8; // Layout units, much smaller than a visible pixel.
 function onSegment(p,l,len){
  if(len<=epsilon)return false;
  const dx=(l.b.x-l.a.x)/len,dy=(l.b.y-l.a.y)/len,x=p.x-l.a.x,y=p.y-l.a.y;
  const t=x*dx+y*dy;
  return Math.abs(x*dy-y*dx)<=epsilon&&t>=-epsilon&&t<=len+epsilon;
 }
 return lines.filter((l,i)=>!l.annotation&&!l.dashed&&!l.axis&&!l.arrow? !lines.some((outer,j)=>{
  if(i===j||outer.annotation||outer.dashed||outer.axis||outer.arrow)return false;
  const longer=lengths[j]>lengths[i]+epsilon,equal=Math.abs(lengths[j]-lengths[i])<=epsilon;
  return (longer||equal&&j<i)&&onSegment(l.a,outer,lengths[j])&&onSegment(l.b,outer,lengths[j]);
 }):true);
}
function primitives(layout,ink){
 const out=[],add=(tag,attrs,text)=>out.push({tag,attrs,text});
 const stroke={stroke:ink,'stroke-linecap':'round','stroke-linejoin':'round',fill:'none'};
 // Hidden projection edges below visible geometry. Coordinate axes remain distinct.
 for(const c of layout.circles)add('circle',{cx:c.x,cy:c.y,r:c.r,...stroke,'stroke-width':INK});
 for(const l of [...visibleLines(layout)].sort((a,b)=>Number(b.axis)-Number(a.axis)||Number(b.dashed)-Number(a.dashed))){
  add('line',{x1:l.a.x,y1:l.a.y,x2:l.b.x,y2:l.b.y,...stroke,'stroke-width':l.axis?1.15:l.dashed?1.35:INK,...(l.dashed?{'stroke-dasharray':'5 4'}:{})});
  if(l.arrow){
   const a=l.arrow==='end'?l.a:l.b,b=l.arrow==='end'?l.b:l.a,dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len,k=Math.min(7,len*.35),j=k*.45;
   add('polyline',{points:[[b.x-ux*k-uy*j,b.y-uy*k+ux*j],[b.x,b.y],[b.x-ux*k+uy*j,b.y-uy*k-ux*j]].map(pair=>pair.map(round).join(',')).join(' '),...stroke,'stroke-width':1.15});
  }
 }
 for(const p of layout.dots)add('circle',{cx:p.x,cy:p.y,r:2.25,fill:ink});
 for(const l of layout.labels){
  // Dense labels may have to move outside the immediate neighbourhood. Use a
  // fine leader rather than leaving an ambiguous unattached point name.
  const r=l.rect,a=l.anchor,x=clamp(a.x,r.left,r.right),y=clamp(a.y,r.top,r.bottom),distance=Math.hypot(x-a.x,y-a.y);
  if(distance>26&&!l.setLabel){const t=3/distance;add('line',{x1:a.x+(x-a.x)*t,y1:a.y+(y-a.y)*t,x2:x,y2:y,...stroke,'stroke-width':.8,'stroke-dasharray':'2 3'});}
  for(const [i,row] of l.rows.entries())add('text',{x:l.x,y:l.y+i*16,fill:ink,'font-size':FONT,'font-family':'Arial, sans-serif','font-weight':500,'text-anchor':'middle'},row);
 }
 return out;
}
export function geometryDrawing(spec,ink='currentColor'){const layout=layoutMsDiagram(spec);return layout?{layout,items:primitives(layout,ink)}:null;}
const svgAttrs=l=>({viewBox:l.viewBox.map(round).join(' '),width:round(l.viewBox[2]),height:round(l.viewBox[3]),preserveAspectRatio:'xMidYMid meet'});
export function drawMsDiagram(spec,ariaLabel='Mathematical diagram'){
 const l=layoutMsDiagram(spec);if(!l)return null;
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 const attrs={...svgAttrs(l),class:'eo-diagram ms-diagram','data-kind':l.kind,role:'img','aria-label':ariaLabel};
 for(const [k,v] of Object.entries(attrs))svg.setAttribute(k,String(v));
 for(const {tag,attrs,text} of primitives(l,'currentColor')){
  const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(typeof v==='number'?round(v):v));if(text!==undefined)n.textContent=text;svg.append(n);
 }
 return svg;
}
// Standalone SVG for print/export integrations; no browser globals or raw input markup.
export function msDiagramSvg(spec){
 const l=layoutMsDiagram(spec);if(!l)return null;
 const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const attrs=o=>Object.entries(o).map(([k,v])=>k+'="'+esc(typeof v==='number'?round(v):v)+'"').join(' ');
 return '<svg '+attrs({xmlns:'http://www.w3.org/2000/svg',...svgAttrs(l)})+'>'+primitives(l,'#142b43').map(n=>'<'+n.tag+' '+attrs(n.attrs)+'>'+esc(n.text??'')+'</'+n.tag+'>').join('')+'</svg>';
}
