import {renderableDiagram,drawMsDiagram,geometryDrawing} from './ms-diagram.js?v=20261214-geometry-v1';
// Same validation and layout for question SVG and animated board geometry.
const fail=()=>{throw Error('Chizma koordinatasi, kesmasi yoki belgisi noto‘g‘ri.');};
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const num=v=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=10000;
const validLabel=v=>typeof v==='string'&&v.length<=30&&!/[\u0000-\u001f<>]/.test(v);
const only=(v,keys)=>obj(v)&&Object.keys(v).every(k=>keys.includes(k));
export function validateCourseGeometry(d){
 if(!only(d,['kind','points','segments','circles','arcs','rightAngles','labels'])||!Array.isArray(d.points)||d.points.length<1||d.points.length>100||!Array.isArray(d.segments)||d.segments.length>160)fail();
 if(d.kind!==undefined&&!['plane','solid','graph','venn'].includes(d.kind))fail();
 const points=d.points.map(p=>{
  if(!only(p,['id','x','y','label'])||typeof p.id!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(p.id)||!num(p.x)||!num(p.y)||!validLabel(p.label??p.id))fail();
  return {id:p.id,x:p.x,y:p.y,label:p.label??p.id};
 });
 const ids=new Set(points.map(p=>p.id));if(ids.size!==points.length)fail();
 const segments=d.segments.map(s=>{
  if(Array.isArray(s)){if(s.length!==2)fail();s={from:s[0],to:s[1]};}
  if(!only(s,['from','to','dashed'])||!ids.has(s.from)||!ids.has(s.to)||s.from===s.to||s.dashed!==undefined&&typeof s.dashed!=='boolean')fail();
  return {from:s.from,to:s.to,...(s.dashed!==undefined?{dashed:s.dashed}:{})};
 });
 const circles=d.circles??[];if(!Array.isArray(circles)||circles.length>40)fail();
 const out={...(d.kind?{kind:d.kind}:{}),points,segments,circles:circles.map(c=>{if(!only(c,['center','radius'])||!ids.has(c.center)||!num(c.radius)||c.radius<=0)fail();return {center:c.center,radius:c.radius};})};
 for(const k of ['arcs','rightAngles','labels'])if(d[k]!==undefined){
  if(!Array.isArray(d[k])||d[k].length>(k==='labels'?40:20))fail();
  out[k]=d[k].map(a=>{if(!obj(a))fail();return {...a};});
 }
 if(out.labels?.some(a=>!num(a.x)||!num(a.y)))fail();
 try{renderableDiagram(courseGeometrySpec(out));}catch{fail();}
 return out;
}
export function courseGeometrySpec(d){
 const ids=new Map(d.points.map((p,i)=>[p.id,'P'+(i+1)])),id=k=>{if(!ids.has(k))fail();return ids.get(k);};
 return {kind:d.kind??'plane',points:d.points.map(p=>({...p,id:id(p.id)})),segments:d.segments.map(s=>Array.isArray(s)?{from:id(s[0]),to:id(s[1])}:{...s,from:id(s.from),to:id(s.to)}),circles:(d.circles??[]).map(c=>({...c,center:id(c.center)})),
 ...(d.labels?{labels:d.labels}:{}),...(d.arcs?{arcs:d.arcs.map(a=>({...a,center:id(a.center),from:id(a.from),to:id(a.to)}))}:{}),...(d.rightAngles?{rightAngles:d.rightAngles.map(a=>({...a,vertex:id(a.vertex),from:id(a.from),to:id(a.to)}))}:{})};
}
export function drawCourseGeometry(d){return drawMsDiagram(courseGeometrySpec(d),'Geometrik chizma');}
const plans=new WeakMap();
export function drawGeometryBoard(ctx,o,x,y,w,h,progress,palette){
 if(progress<=0)return;
 let plan=plans.get(o.diagramSpec);const color=palette[o.color]??palette.ink;
 if(!plan||plan.color!==color){plan={...geometryDrawing(courseGeometrySpec(o.diagramSpec),color),color};plans.set(o.diagramSpec,plan);}
 const {layout,items}=plan,[l,t,bw,bh]=layout.viewBox,scale=Math.min(w/bw,h/bh);
 if(!(scale>0))return;
 ctx.save();ctx.translate(x+(w-bw*scale)/2,y+(h-bh*scale)/2);ctx.scale(scale,scale);ctx.translate(-l,-t);
 const shape=items.filter(n=>n.tag!=='text'),labels=items.filter(n=>n.tag==='text'),visible=Math.ceil(shape.length*Math.min(1,progress/.85));
 for(const {tag,attrs:a,text} of [...shape.slice(0,visible),...(progress>=.85?labels:[])]){
  ctx.save();ctx.strokeStyle=a.stroke??palette.ink;ctx.fillStyle=a.fill??palette.ink;ctx.lineWidth=Number(a['stroke-width']??1);
  if(a['stroke-dasharray'])ctx.setLineDash(a['stroke-dasharray'].split(' ').map(Number));ctx.lineCap='round';ctx.lineJoin='round';
  if(tag==='text'){ctx.font=(a['font-size']??14)+'px Arial,sans-serif';ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillText(text,a.x,a.y);}
  else{
   ctx.beginPath();
   if(tag==='line'){ctx.moveTo(a.x1,a.y1);ctx.lineTo(a.x2,a.y2);}
   if(tag==='circle')ctx.arc(a.cx,a.cy,a.r,0,Math.PI*2);
   if(tag==='polyline'){const p=a.points.split(' ').map(s=>s.split(',').map(Number));ctx.moveTo(...p[0]);for(const q of p.slice(1))ctx.lineTo(...q);}
   if(a.fill&&a.fill!=='none')ctx.fill();if(a.stroke&&a.stroke!=='none')ctx.stroke();
  }ctx.restore();
 }
 ctx.restore();
}
