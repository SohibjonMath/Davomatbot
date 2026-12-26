import {drawGeometryBoard} from './course-geometry.js?v=1';
import {drawPlot,drawRevolution,drawNumberLine} from './reels-diagrams.js?v=20261214-geometry-v1&lessonState=1';
import {drawStereo} from './reels-stereo.js?v=20261127-notation-v41';
import {drawCartoon} from './reels-cartoon.js?v=4';
import {assertRewrittenQuestion,chapterEnd,VISUAL_STYLE} from './reels-model.js?v=20261214-geometry-v1&lessonState=1';
// Persistent blackboard. All educational text and MathJax glyphs share one fixed reference em.
export const BOARD=Object.freeze({background:'#101110',ink:'#f4f4ed',accent:'#ffde76',hint:'#82d9dc',answer:'#f1a098',em:60});
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const key=o=>o.type==='formula'||o.type==='text'?o.type+':'+o.value:o.type==='image'?'image:'+o.asset:'diagram:'+JSON.stringify(o);
const formulaKey=o=>o.color+'\0'+o.value;
const plans=new WeakMap();
function linesFor(ctx,value,maxW){
 const result=[];
 for(const part of String(value).split('\n')){
  let line='';
  for(const word of part.split(/\s+/).filter(Boolean)){
   if(ctx.measureText(word).width>maxW)throw Error('Doskadagi uzun sözni alohida qatorga böling.');
   if(line&&ctx.measureText(line+' '+word).width>maxW){result.push(line);line=word;}else line+=(line?' ':'')+word;
  }
  if(line)result.push(line);
 }
 return result;
}
export function boardBounds(width,height){
 const scale=Math.min(width,height)/1080,W=width/scale,H=height/scale;
 // Keep only a modest lower and right safe margin for social-video controls.
 const left=W*.055,right=W*(W<H?.87:.945),top=H*.04,bottom=H*(W<H?.90:.92);
 return {scale,W,H,left,right,top,bottom,maxW:right-left};
}

const lessonGraphic=r=>['image','vector','plot','revolution','stereo','numberline','geometry'].includes(r.kind);
const lessonScales=[1.45,1.30,1.15,1,.9,.8];
// Measure actual formula and text widths. Keep the legacy short-video paginator.
export function composeLessonRows(rows,ctx,bounds,factor,split){
 const {maxW,top,bottom}=bounds,capacity=bottom-top,gap=12,gutter=38;
 const graphics=rows.filter(lessonGraphic),words=rows.filter(r=>!lessonGraphic(r));
 const textColumns=split==='text';
 if(textColumns?(graphics.length||rows.length<4):split&&(!graphics.length||!words.length))return null;
 const large=graphics.filter(r=>r.kind!=='numberline');
 const lw=split?Math.floor((maxW-gutter)*.53):maxW,rw=maxW-gutter-lw;
 function lane(items,width,columnX){
  const result=[];let fixed=0;const charts=[];
  for(const r of items){
   const o=r.o;let item;
   if(r.kind==='text'){
    const em=BOARD.em*factor;ctx.font=em+'px Arial, sans-serif';
    let lines;try{lines=linesFor(ctx,o.value,width-18);}catch{return null;}
    item={...r,em,lines,height:lines.length*em*1.27+12};
   }else if(r.kind==='formula'){
    const w=r.w*factor,h=r.h*factor;if(w+18>width)return null;
    item={...r,w,h,height:Math.max(BOARD.em*1.30*factor,h+20)};
   }else{
    const ratio=r.kind==='numberline'?.18:r.kind==='plot'?.72:r.kind==='geometry'||r.kind==='stereo'?.85:r.kind==='revolution'?.70:r.kind==='image'?r.h/r.w:.64;
    const chartW=Math.min(width-12,(capacity-12)/ratio),desired=chartW*ratio;
    const minH=r.kind==='numberline'?130:Math.min(desired,r.kind==='plot'?380:340);
    item={...r,w:chartW,h:desired,height:desired+12,minH,ratio};charts.push(item);
   }
   result.push(item);if(!lessonGraphic(item))fixed+=item.height;
  }
  const available=capacity-fixed-gap*Math.max(0,result.length-1)-12*charts.length;
  if(available<charts.reduce((s,r)=>s+r.minH,0))return null;
  const desired=charts.reduce((s,r)=>s+r.h,0);
  if(desired>available&&charts.length){
   const floor=charts.reduce((s,r)=>s+r.minH,0),room=Math.max(0,available-floor),extra=desired-floor;
   for(const r of charts){r.h=r.minH+(r.h-r.minH)*(extra?room/extra:0);r.height=r.h+12;
    if(r.kind==='image'||r.kind==='vector')r.w=Math.min(r.w,r.h/r.ratio);
   }
  }
  let y=0;
  for(const r of result){r.y=y;r.columnX=columnX;r.columnW=width;y+=r.height+gap;}
  if(y-gap>capacity+.01)return null;
  return {rows:result,used:Math.max(0,y-gap)};
 }
 let chosen=null;
 const left=split?rows.filter(r=>!lessonGraphic(r)||(r.kind==='numberline'&&large.length)):rows;
 const partitions=textColumns?rows.slice(1).map((_,i)=>[rows.slice(0,i+1),rows.slice(i+1)]):[[left,split?rows.filter(r=>!left.includes(r)):[]]];
 for(const [aRows,bRows] of partitions){
  if(split&&(!aRows.length||!bRows.length))continue;
  const a=lane(aRows,lw,0),b=split?lane(bRows,rw,lw+gutter):{rows:[],used:0};if(!a||!b)continue;
  const used=Math.max(a.used,b.used),placed=[...a.rows,...b.rows];
  if(!chosen||used<chosen.used)chosen={rows:placed,used};
 }
 if(!chosen)return null;
 const displayShift=Math.max(0,Math.min(capacity*.07,(capacity-chosen.used)*.12));
 return {...chosen,displayShift,sideBySide:!!split,factor};
}
function adaptiveLessonFrame(distinct,previous,scene,prevScene,ctx,bounds,index,project,notes){
 const newChapter=!!scene.chapterId&&scene.chapterId!==prevScene?.chapterId;
 const cleanAnswer=scene.type==='answer'&&chapterEnd(project,index)&&prevScene?.type!=='quiz';
 const fresh=!previous||newChapter||scene.type==='problem'||scene.type==='quiz'||cleanAnswer;
 const current=new Map(distinct.map(r=>[r.key,r]));
 const past=fresh?[]:previous.rows.filter(r=>!r.note);
 // Graphical scenes are complete snapshots, not additions to a scrolling derivation.
 // No previous relation or answer may leak into a different graph or sign case.
 const snapshot=scene.boardMode==='snapshot'||distinct.some(lessonGraphic)||past.some(lessonGraphic)||prevScene?.type==='answer';
 const old=snapshot?[]:past.filter(r=>!current.has(r.key)&&!lessonGraphic(r)&&r.o.color!=='answer').slice(scene.boardMode==='continue'?-12:-5).map(r=>r.base??r);
 const ordered=distinct.map(r=>({...r,base:r,current:r,prior:past.some(v=>v.key===r.key&&v.o.color===r.o.color)&&!fresh}));
 const anchor=ordered.find(r=>r.o.id===scene.boardAnchor)??ordered.find(r=>r.kind==='formula'&&r.o.color!=='answer')??ordered.find(r=>r.kind==='text'&&r.o.color!=='answer');
 const result=scene.type==='quiz'?null:ordered.find(r=>r.o.id===scene.boardResult)??ordered.slice().reverse().find(r=>r.kind==='formula'&&r.o.color==='answer');
 // Even identical solution diagrams must wait for a changed relation or result.
 if(previous?.anchorKey!==anchor?.key||previous?.resultKey!==result?.key)for(const r of ordered)if(r.kind==='numberline'||r===result)r.prior=false;
 let best=null;
 // Only already taught, topic-wide rules enter the separate reference column.
 // No earlier example answers or notes appear during independent assessment.
 const areas=[{bounds,notes:[],shift:0}];
 if(scene.type!=='quiz'&&notes.length){
  const gutter=40;
  for(const ratio of [.34,.38,.42]){
   const width=Math.floor(bounds.maxW*ratio);
   for(const factor of [.76,.70,.65]){
    const rail=composeLessonRows(notes,ctx,{...bounds,maxW:width,top:bounds.top+46},factor,false);
    if(!rail)continue;
    areas.push({bounds:{...bounds,maxW:bounds.maxW-width-gutter},notes:rail.rows.map(r=>({...r,y:r.y+46,prior:true,current:null,note:true})),shift:width+gutter,noteWidth:width,noteFactor:factor});
    break;
   }
  }
 }
 for(const area of areas){
  for(let n=old.length;n>=0;n--){
   const rows=[...old.slice(old.length-n).map(r=>({...r,base:r,current:null,prior:true})),...ordered];
   for(const factor of (area.notes.length?[1.15,1,.9,.8,.7,.65]:lessonScales))for(const split of [true,'text',false]){
    const c=composeLessonRows(rows,ctx,area.bounds,factor,split);if(!c)continue;
    const visualArea=c.rows.filter(lessonGraphic).reduce((sum,r)=>sum+r.w*r.h,0)/(bounds.maxW*(bounds.bottom-bounds.top));
    const score=factor*2.5+n*(scene.boardMode==='continue'?1.1:.55)+(split===true?2.2:split==='text'?1.1:0)+visualArea*3.5+(previous?.factor===factor ? .15 : 0)+area.notes.length*3+(area.noteFactor??0);
    if(!best||score>best.score){
     best=area.notes.length?{...c,rows:[...area.notes,...c.rows.map(r=>({...r,columnX:r.columnX+area.shift,y:r.y+c.displayShift}))],displayShift:0,noteWidth:area.noteWidth,score}:{...c,score};
    }
   }
  }
 }
 if(!best)throw Error((index+1)+'-sahna adaptiv doskaga sig‘madi. Mazmunni ikki izchil sahnaga ajrating.');
 // Smooth only a common vertical displacement. Never move rows through one
 // another, across columns, or outside the safe rectangle.
 let transitionShift=0;
 if(!fresh&&!best.noteWidth&&!previous.noteWidth&&previous.factor===best.factor&&previous.sideBySide===best.sideBySide){
  const matches=best.rows.filter(r=>r.prior).map(r=>[r,previous.rows.find(v=>v.key===r.key)]).filter(([,v])=>v);
  if(matches.length&&matches.every(([r,v])=>r.columnX===v.columnX&&r.columnW===v.columnW&&r.w===v.w&&r.height===v.height)){
   const shifts=matches.map(([r,v])=>v.y+previous.displayShift-r.y-best.displayShift),delta=shifts[0];
   if(shifts.every(s=>Math.abs(s-delta)<.1)&&best.rows.every(r=>r.y+best.displayShift+delta>=0&&r.y+r.height+best.displayShift+delta<=bounds.bottom-bounds.top+.01))transitionShift=delta;
  }
 }
 return {...best,anchorKey:anchor?.key,resultKey:result?.key,transitionShift,page:(previous?.page??0)+(fresh?1:0),offset:0,fromOffset:0,cleanAnswer,question:scene.type==='problem'||scene.type==='quiz',answer:scene.type==='answer',adaptive:true};
}
export function paginateBoard(project,images,ctx,width,height){
 const bounds=boardBounds(width,height),adaptive=project.mode==='lesson'&&bounds.W>bounds.H;
 if(adaptive)bounds.top=bounds.H*.085;
 const {scale,W,H,left,right,top,bottom,maxW}=bounds,gap=20,capacity=bottom-top;
 ctx.save();ctx.font=BOARD.em+'px Arial, sans-serif';
 try{
 const frames=[],pinned=new Map();let history=[],cursor=0,offset=0,section=1;
 const total=rows=>rows.reduce((n,r)=>n+r.height+gap,0);
 const rowFor=(o,availableWidth=maxW)=>{
  if(o.type==='text'){const lines=adaptive?[]:linesFor(ctx,o.value,availableWidth);return {key:key(o),kind:'text',o,lines,height:lines.length*BOARD.em*1.27+10};}
  if(o.type==='formula'){
   const im=images.get(formulaKey(o));if(!im)throw Error('Doska formulasi tayyorlanmagan.');
   const ratio=images.get('pixelRatio:'+formulaKey(o))?.[0]??1,w=im.width/ratio,h=im.height/ratio;
   if(!adaptive&&w>maxW+1)throw Error('Formula bir qatorga siğmaydi: '+o.value.slice(0,90));
   return {key:key(o),kind:'formula',o,w,h,height:Math.max(BOARD.em*1.35,h+18)};
  }
  if(['plot','revolution','stereo','numberline','geometry'].includes(o.type)){
   const h=Math.min(H*(o.type==='numberline'?.19:o.type==='stereo'||o.type==='geometry'?.55:.45),maxW*(o.type==='stereo'?1.15:1.02),capacity-18);
   return {key:key(o),kind:o.type,o,w:maxW,h,height:h+12};
  }
  const im=images.get('asset:'+o.asset);if(!im)throw Error('Çizma topilmadi.');
  const w=Math.min(maxW,(o.source?(capacity-18):H*.43)*im.width/im.height),h=w*im.height/im.width;
  return {key:key(o),kind:'image',o,w,h,height:h+12};
 };
 function append(r){const placed={...r,y:cursor};history.push(placed);cursor+=r.height+gap;return placed;}
 for(const [index,scene] of project.scenes.entries()){
  const question=scene.type==='problem',answer=scene.type==='answer';
  const original=question&&scene.objects.find(o=>o.type==='image'&&o.source===true);
  const ordered=(original?[original]:scene.objects.slice()).sort((a,b)=>a.position.y-b.position.y||a.position.x-b.position.x);
  const drawings=ordered.filter(o=>['graph','polyline','circle'].includes(o.type));
  const candidates=ordered.filter(o=>!drawings.includes(o)).map(o=>rowFor(o));
  if(drawings.length){
   const first=drawings[0],h=Math.min(H*.42,maxW*.90);
   const row={key:'vector:'+drawings.map(key).join('|'),kind:'vector',o:first,objects:drawings,w:maxW,h,height:h+12};
   const idx=candidates.findIndex(r=>r.o.position.y>first.position.y);
   candidates.splice(idx<0?candidates.length:idx,0,row);
  }
  // A question is its authored mathematical objects, never a copy of spoken narration.
  const distinct=candidates.filter((r,i,a)=>a.findIndex(x=>x.key===r.key)===i);
  if(adaptive){const frame=adaptiveLessonFrame(distinct,frames.at(-1),scene,project.scenes[index-1],ctx,bounds,index,project,[...pinned.values()]);frames.push(frame);section=frame.page;
   if(scene.type!=='quiz')for(const r of distinct)if(r.o.boardNote===true&&['text','formula'].includes(r.kind)&&r.o.color!=='answer')pinned.set(r.key,r);
   continue;}
  // Wide-screen composition: diagram on the right, fixed-size mathematics on the left.
  if(W>H&&!original){
   const graphics=distinct.filter(r=>['image','vector','plot','revolution','stereo','numberline','geometry'].includes(r.kind));
   const words=distinct.filter(r=>!graphics.includes(r)),gapX=44,leftW=Math.floor((maxW-gapX)*.54),rightW=maxW-gapX-leftW;
   if(graphics.length&&words.length&&words.every(r=>r.kind==='text'||r.w<=leftW)){
    let a;try{a=words.map(r=>r.kind==='text'?rowFor(r.o,leftW):r);}catch{a=null;}
    if(a){
     const b=graphics.map(r=>{
      if(r.kind!=='image'&&graphics.length===1){const h=Math.min(capacity-12,rightW*(r.kind==='numberline'?.35:1.12));return {...r,w:rightW,h,height:h+12};}
      const s=Math.min(rightW/r.w,(capacity-graphics.length*(gap+12))/graphics.reduce((n,g)=>n+g.h,0)),w=r.w*s,h=r.h*s;return {...r,w,h,height:h+12};
     });
     if(total(a)<=capacity+gap&&total(b)<=capacity+gap&&b.every(r=>r.h>100)){
      let yl=0,yr=0;if(index>0)section++;
      const placed=[...a.map(r=>{const p={...r,y:yl,columnX:0,columnW:leftW};yl+=r.height+gap;return p;}),...b.map(r=>{const p={...r,y:yr,columnX:leftW+gapX,columnW:rightW};yr+=r.height+gap;return p;})];
      placed.sort((u,v)=>distinct.findIndex(r=>r.key===u.key)-distinct.findIndex(r=>r.key===v.key));
      const cleanAnswer=answer&&chapterEnd(project,index);
      frames.push({page:section,offset:0,fromOffset:0,displayShift:cleanAnswer?Math.max(0,(capacity-Math.max(yl,yr)+gap)*.35):0,cleanAnswer,sideBySide:true,rows:placed.map(r=>({...r,current:r,prior:false,question})),question,answer});
      history=[];cursor=0;offset=0;continue;
     }
    }
   }
  }
  const adjustable=distinct.filter(r=>['image','vector','plot','revolution','stereo','numberline','geometry'].includes(r.kind)&&!r.o.source);
  const excess=total(distinct)-capacity-gap;
  if(excess>0&&adjustable.length){
   const available=adjustable.reduce((sum,r)=>sum+r.h,0),ratio=(available-excess)/available;
   if(ratio>0&&adjustable.every(r=>r.h*ratio>=Math.min(r.h,180)))for(const r of adjustable){r.w*=ratio;r.h*=ratio;r.height=r.h+12;}
  }
  if(total(distinct)>capacity+gap+.01)throw Error((index+1)+'-sahna doskaga siğmaydi. Uni ikki mazmuniy qadamga böling; şrift küçraytirilmaydi.');
  const previous=frames.at(-1),oldOffset=offset;
  const newDiagram=distinct.some(r=>['image','vector','plot','revolution','stereo','numberline','geometry'].includes(r.kind)&&!history.some(x=>x.key===r.key&&x.y+x.height>offset));
  const oldDiagram=history.some(x=>['image','vector','plot','revolution','stereo','numberline','geometry'].includes(x.kind)&&x.y+x.height>offset);
  // A changed diagram opens a fresh section. Normal algebra scrolls continuously.
  const cleanAnswer=answer&&chapterEnd(project,index);
  const reset=index>0&&(question||cleanAnswer||frames.at(-1)?.sideBySide||project.scenes[index-1]?.type==='problem'||(scene.chapterId&&scene.chapterId!==project.scenes[index-1]?.chapterId)||(newDiagram&&oldDiagram));
  if(reset){
   const carry=history.slice().reverse().find(r=>r.kind==='formula');
   history=[];cursor=0;offset=0;section++;
   if(!question&&!answer&&project.scenes[index-1]?.type!=='problem'&&carry&&!distinct.some(r=>r.key===carry.key)&&total(distinct)+carry.height+gap<=capacity)append({...carry,carry:true});
  }
  // A repeated formula that has scrolled out is deliberately written again.
  const visible=()=>history.filter(r=>r.y>=offset-1);
  let pending=distinct.filter(r=>!visible().some(x=>x.key===r.key));
  const before=new Set(visible().map(r=>r.key));for(const r of pending)append(r);
  const current=new Map(distinct.map(r=>[r.key,r]));
  // Advance only by whole rows, retaining as much preceding calculation as fits.
  const requiredEnd=Math.max(0,...history.filter(r=>current.has(r.key)&&r.y>=offset-1).map(r=>r.y+r.height),cursor-gap);
  if(requiredEnd-offset>capacity){
   const minOffset=requiredEnd-capacity;
   const next=history.find(r=>r.y>=minOffset-1);
   offset=next?.y??minOffset;
   // If a current item would be lost, replay the entire current step as one intact block.
   const missing=distinct.some(r=>!history.some(x=>x.key===r.key&&x.y>=offset-1));
   if(missing){
    const carry=history.slice().reverse().find(r=>r.kind==='formula'&&!current.has(r.key));
    history=[];cursor=0;offset=0;section++;
    if(carry&&total(distinct)+carry.height+gap<=capacity)append({...carry,carry:true});
    pending=distinct;before.clear();for(const r of pending)append(r);
   }
  }
  const canScroll=!!previous&&!reset&&section===previous.page&&offset>oldOffset;
  const low=canScroll?oldOffset:offset;
  const selected=history.filter(r=>r.y+r.height>=low&&r.y<offset+capacity);
  const used=Math.max(0,...selected.map(r=>r.y+r.height-offset));
  const displayShift=cleanAnswer?Math.max(0,(capacity-used)*.45):0;
  frames.push({page:section,offset,displayShift,cleanAnswer,fromOffset:canScroll?oldOffset:offset,rows:selected.map(r=>({...r,current:current.get(r.key)||null,prior:before.has(r.key)&&!pending.some(p=>p.key===r.key),question})),question,answer});
  // Prune rows no longer visible once the transition has completed.
  history=history.filter(r=>r.y>=offset-1);
 }
 return {frames,pageCount:section,scale,W,H,left,right,top,bottom,maxW};
 }finally{ctx.restore();}
}
function planFor(canvas,project,images){
 let byProject=plans.get(images);if(!byProject){byProject=new WeakMap();plans.set(images,byProject);}
 let entries=byProject.get(project);if(!entries){entries=new Map();byProject.set(project,entries);}
 const k=canvas.width+'x'+canvas.height;
 if(!entries.has(k))entries.set(k,paginateBoard(project,images,canvas.getContext('2d'),canvas.width,canvas.height));
 return entries.get(k);
}
export function checkBoard(canvas,project,images){assertRewrittenQuestion(project);if(project.mode==='visual'){for(const scene of project.scenes)for(const o of scene.objects)if(o.type==='formula'&&!images.has(formulaKey(o)))throw Error('Formula tayyorlanmagan.');return {pageCount:project.scenes.length};}return planFor(canvas,project,images);}
function writeText(ctx,lines,x,y,progress,color,em=BOARD.em){
 ctx.font=em+'px Arial, sans-serif';ctx.fillStyle=color;ctx.textAlign='left';ctx.textBaseline='top';
 const count=lines.reduce((n,s)=>n+Array.from(s).length,0);let remaining=Math.ceil(count*progress);
 for(const [i,line] of lines.entries()){
  const chars=Array.from(line);ctx.fillText(chars.slice(0,Math.max(0,remaining)).join(''),x,y+i*em*1.27);remaining-=chars.length;if(remaining<=0)break;
 }
}
function vector(ctx,r,states,x,y){
 const items=r.objects,active=items.map(o=>states.get(o.id)||o),axes=new Set();
 const bounds=items.map(o=>({x:o.position.x,y:o.position.y,size:o.size}));
 const minX=Math.min(...bounds.map(o=>o.x-o.size/2)),maxX=Math.max(...bounds.map(o=>o.x+o.size/2));
 const minY=Math.min(...bounds.map(o=>o.y-o.size/2)),maxY=Math.max(...bounds.map(o=>o.y+o.size/2));
 const unit=Math.min(r.w/Math.max(.1,maxX-minX),r.h/Math.max(.1,maxY-minY));
 for(const o of active.slice().sort((a,b)=>Number(Boolean(b.fill))-Number(Boolean(a.fill)))){
  if(o.alpha===0)continue;
  const extent=o.size*unit,c=BOARD[o.color]||BOARD.ink,p=clamp(o.progress??1);
  ctx.save();ctx.globalAlpha=clamp(o.alpha??1);ctx.translate(x+r.w/2+(o.position.x-(minX+maxX)/2)*unit,y+r.h/2+(o.position.y-(minY+maxY)/2)*unit);
  ctx.strokeStyle=c;ctx.fillStyle=c;ctx.lineWidth=3.4;ctx.lineCap='round';ctx.lineJoin='round';
  if(o.type==='circle'){ctx.beginPath();ctx.arc(0,0,extent*o.radius,0,2*Math.PI*p);if(o.fill&&p>=.999){ctx.save();ctx.globalAlpha*=.22;ctx.fill();ctx.restore();}ctx.stroke();}
  else{
   const axisKey=[o.position.x,o.position.y,o.size].join(':');
   if(o.type==='graph'&&!axes.has(axisKey)){axes.add(axisKey);ctx.save();ctx.globalAlpha=.55;ctx.strokeStyle=BOARD.ink;ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(-extent/2,0);ctx.lineTo(extent/2,0);ctx.moveTo(0,-extent/2);ctx.lineTo(0,extent/2);ctx.stroke();ctx.restore();}
   const pts=o.closed?[...o.points,o.points[0]]:o.points,n=(pts.length-1)*p;ctx.beginPath();ctx.moveTo(pts[0][0]*extent/2,-pts[0][1]*extent/2);
   for(let i=1;i<=Math.ceil(n);i++){const a=pts[i-1],b=pts[i],f=clamp(n-i+1);ctx.lineTo((a[0]+(b[0]-a[0])*f)*extent/2,-(a[1]+(b[1]-a[1])*f)*extent/2);}
   if(o.fill&&o.closed&&p>=.999){ctx.save();ctx.globalAlpha=.22;ctx.fill();ctx.restore();}
   if(o.dashed)ctx.setLineDash([12,8]);ctx.stroke();
  }
  ctx.restore();
 }
}
function reveal(scene,o,local,order,count,adaptive=false){
 const a=scene.animations.find(a=>a.target===o.id&&['write','appear','draw'].includes(a.action));
 if(a){if(a.action==='appear'&&a.durationMs===0)return Number(local>=a.startMs);
  const duration=!adaptive&&(o.type==='formula'||o.type==='text')?Math.max(a.durationMs,Math.min(2400,scene.durationMs-a.startMs)):Math.max(1,a.durationMs);return clamp((local-a.startMs)/Math.max(1,duration));}
 const start=order*scene.durationMs/Math.max(1,count+1);
 const duration=o.type==='stereo'?Math.min(9000,scene.durationMs-start):Math.max(350,Math.min(2400,scene.durationMs/Math.max(2,count+1)*.75));
 return clamp((local-start)/Math.max(1,duration));
}
// Keep complete mathematical statements visible; never briefly display a
// different inequality by masking its sign or half of a fraction.
export function lessonRowProgress(scene,layout,row,local){
 const current=layout.rows.filter(r=>r.current&&!r.prior),o=row.current?.o??row.o;
 if(row.prior||!row.current||o.source===true||row.key===layout.anchorKey)return 1;
 const schedule=r=>{
  const anim=scene.animations.find(a=>a.target===r.o.id&&['write','appear','draw'].includes(a.action));
  return anim?.startMs??Math.max(0,current.indexOf(r))*scene.durationMs/Math.max(1,current.length+1);
 };
 const start=Math.min(scene.durationMs-1,schedule(row));
 if(row.kind==='formula')return Number(local>=start);
 if(row.kind==='numberline'){
  const result=layout.rows.find(r=>r.key===layout.resultKey);
  return Number(local>=Math.max(start,result&&!result.prior&&result.key!==layout.anchorKey?Math.min(scene.durationMs-1,schedule(result)):0));
 }
 if(row.kind==='plot'){
  const a=scene.animations.find(a=>a.target===o.id&&['appear','draw','write'].includes(a.action));
  // A highlighted solution is a complete set, not a sweep across selected roots.
  if(a?.action==='appear'||o.regions?.length||o.marks?.length)return Number(local>=start);
 }
 if(row.kind==='vector')return Math.max(...row.objects.map(v=>reveal(scene,v,local,current.indexOf(row),current.length,true)));
 return reveal(scene,o,local,current.indexOf(row),current.length,true);
}
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
// Choose a visible, already-written object using explicit animation timing when provided.
// Question reading and unscripted explanations distribute attention across their current objects.
export function focusRow(scene,layout,local){
 const current=layout.rows.filter(r=>r.current&&r.y>=layout.offset-1);
 if(!current.length)return null;
 const anchors=current.map(r=>{
  const a=scene.animations.find(a=>a.target===r.current.o.id&&['write','draw','appear','highlight'].includes(a.action));
  return {r,start:a?.startMs};
 });
 if(!scene.animations.length||layout.question){
  return current[Math.min(current.length-1,Math.floor(clamp(local/scene.durationMs)*current.length))];
 }
 const written=anchors.filter(a=>a.start!=null&&a.start<=local).sort((a,b)=>a.start-b.start);
 if(written.length)return written.at(-1).r;
 const prior=current.find(r=>r.prior||['image','vector','plot','revolution','stereo','numberline','geometry'].includes(r.kind));
 return prior||null;
}
// Full authentic picture at both ends; use otherwise empty board space to scan
// horizontally or vertically. A zoom is useful only when at least 50% more fits.
export function sourceCamera(width,height,maxW,maxH,progress){
 const base=Math.min(maxW/width,maxH/height),bw=width*base,bh=height*base;
 const horizontal=maxH/bh>=1.5,vertical=!horizontal&&maxW/bw>=1.5;
 const limit=horizontal?maxH/bh:vertical?maxW/bw:1;
 const t=clamp(progress),envelope=smooth(Math.min((t-.08)/.14,(.95-t)/.14));
 const zoom=1+envelope*(Math.min(2.5,limit)-1),pan=smooth(clamp((t-.22)/.59));
 const sw=horizontal?width/zoom:width,sh=vertical?height/zoom:height;
 return {sx:(width-sw)*pan,sy:(height-sh)*pan,sw,sh,w:sw*base*zoom,h:sh*base*zoom};
}
function chalkTip(ctx,x,y,p){
 if(p<=0||p>=.999)return;
 ctx.save();ctx.fillStyle=BOARD.ink;ctx.translate(x,y);ctx.rotate(-.68);
 ctx.fillRect(-3,-15,6,18);ctx.restore();
}
function focusMark(ctx,x,y,w,h){
 ctx.save();ctx.strokeStyle=BOARD.hint;ctx.lineWidth=4;ctx.lineCap='round';ctx.beginPath();
 ctx.moveTo(x-12,y+6);ctx.lineTo(x-12,y+Math.min(h-4,64));ctx.stroke();ctx.restore();
}
export function drawBoard(canvas,project,images,frame,index){
 if(project.mode==='visual')return drawVisual(canvas,images,frame);
 const ctx=canvas.getContext('2d',{alpha:false}),plan=planFor(canvas,project,images),layout=plan.frames[index],scene=frame.row.scene;
 const {scale,W,H,left,right,top,bottom,maxW}=plan;
 ctx.save();ctx.setTransform(scale,0,0,scale,0,0);ctx.fillStyle=BOARD.background;ctx.fillRect(0,0,W,H);
 if(layout.adaptive){ctx.font='500 27px Arial, sans-serif';ctx.fillStyle='#9aa9b1';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(project.title||'',left,H*.041,scene.chapterTitle&&scene.chapterTitle!==project.title?maxW*.54:maxW);if(scene.chapterTitle&&scene.chapterTitle!==project.title){ctx.textAlign='right';ctx.fillText(scene.chapterTitle,right,H*.041,maxW*.40);}ctx.strokeStyle='#263034';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left,H*.066);ctx.lineTo(right,H*.066);ctx.stroke();}
 const states=new Map(frame.states.map(o=>[o.id,o])),active=focusRow(scene,layout,frame.local);
 const current=layout.rows.filter(r=>r.current&&!r.prior);
 const offset=layout.fromOffset+(layout.offset-layout.fromOffset)*smooth(frame.local/850);
 const transition=(layout.transitionShift||0)*(1-smooth(frame.local/480));
 ctx.save();ctx.beginPath();ctx.rect(left-20,top-4,maxW+24,bottom-top+8);ctx.clip();
 if(layout.noteWidth){ctx.font='500 26px Arial, sans-serif';ctx.fillStyle=BOARD.hint;ctx.textAlign='left';ctx.textBaseline='top';ctx.fillText('Tayanch qoidalar',left,top+3,layout.noteWidth);ctx.strokeStyle='#35464a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(left+layout.noteWidth+19,top);ctx.lineTo(left+layout.noteWidth+19,bottom);ctx.stroke();}
 for(const row of layout.rows){
  const o=row.current?.o||row.o,state=states.get(o.id);
  const retained=row.prior||!row.current||o.source===true;
  const p=layout.adaptive?lessonRowProgress(scene,layout,row,frame.local):retained?1:row.kind==='vector'?Math.max(...row.objects.map(v=>reveal(scene,v,frame.local,current.indexOf(row),current.length,layout.adaptive))):reveal(scene,o,frame.local,current.indexOf(row),current.length,layout.adaptive);
  if(p<=0)continue;
  const color=BOARD[o.color]||BOARD.ink,x=left+(row.columnX||0),rowW=row.columnW??maxW,y=top+row.y-offset+(layout.displayShift||0)+transition;
  if(row===active&&p>=.98&&!layout.cleanAnswer&&!(o.source&&layout.question))focusMark(ctx,x,y,rowW,row.height);
  if((layout.answer||layout.adaptive)&&row.current&&p>=.999&&o.color==='answer'&&row.kind==='formula'){
   ctx.save();ctx.strokeStyle=BOARD.answer;ctx.globalAlpha=.65;ctx.lineWidth=2.5;ctx.strokeRect(x-8,y+2,row.w+16,row.height-4);ctx.restore();
  }
  if(row.kind==='text'){
   const em=row.em??BOARD.em;writeText(ctx,row.lines,x,y+4,p,color,em);
   if(p<1){const n=Math.ceil(row.lines.reduce((s,t)=>s+Array.from(t).length,0)*p);let rem=n,li=0;while(li<row.lines.length-1&&rem>Array.from(row.lines[li]).length){rem-=Array.from(row.lines[li]).length;li++;}ctx.font=em+'px Arial,sans-serif';chalkTip(ctx,x+ctx.measureText(Array.from(row.lines[li]).slice(0,rem).join('')).width,y+li*em*1.27+em*.65,p);}
  }else if(row.kind==='formula'){
   const im=images.get(formulaKey(o))||images.get(formulaKey(row.o));
   const yy=y+(row.height-row.h)/2;
   // Use precomputed ink-column boundaries; a glyph becomes visible as a whole.
   const stops=images.get('strokes:'+formulaKey(row.o));
   if(p>=1){ctx.drawImage(im,x,yy,row.w,row.h);}
   else if(Array.isArray(stops)&&stops.length){
    const total=stops.reduce((n,l)=>n+Math.max(1,l.stops.length-1),0);let budget=p*total;
    for(const l of stops){
     const units=Math.max(1,l.stops.length-1),portion=clamp(budget/units);
     if(portion>0){
      const edge=portion>=1?l.w:l.stops[Math.min(l.stops.length-1,Math.floor(portion*(l.stops.length-1)))];
      const inset=l.x??0,sx=row.w/im.width,sy=row.h/im.height;
      if(edge>0)ctx.drawImage(im,inset,l.y,edge,l.h,x+inset*sx,yy+l.y*sy,edge*sx,l.h*sy);
      if(portion<1)chalkTip(ctx,x+(inset+edge)*sx,yy+(l.y+l.h*.75)*sy,portion);
     }
     budget-=units;if(budget<=0)break;
    }
   }else{ctx.save();ctx.beginPath();ctx.rect(x,yy,row.w*p,row.h);ctx.clip();ctx.drawImage(im,x,yy,row.w,row.h);ctx.restore();chalkTip(ctx,x+row.w*p,yy+row.h*.75,p);}
   if((state?.mark||state?.highlight)&&row.current&&p>=.999){
    ctx.strokeStyle=BOARD.accent;ctx.lineWidth=3;ctx.beginPath();
    if(state.mark==='strike'){ctx.moveTo(x,yy+row.h/2);ctx.lineTo(x+row.w,yy+row.h/2);}
    else if(state.mark==='cancel'){ctx.moveTo(x,yy+row.h);ctx.lineTo(x+row.w,yy);}
    else{ctx.moveTo(x,yy+row.h+5);ctx.lineTo(x+row.w,yy+row.h+5);}
    ctx.stroke();
   }
  }else if(row.kind==='image'){
   const im=images.get('asset:'+o.asset);ctx.globalAlpha=p;
   if(o.source&&layout.question){const available=bottom-top-12,c=sourceCamera(im.width,im.height,maxW,available,frame.local/scene.durationMs);ctx.drawImage(im,c.sx,c.sy,c.sw,c.sh,left+(maxW-c.w)/2,top+Math.max(0,(available-c.h)*.18),c.w,c.h);}
   else ctx.drawImage(im,x+(rowW-row.w)/2,y,row.w,row.h);ctx.globalAlpha=1;
  }else if(['plot','revolution','stereo','numberline','geometry'].includes(row.kind)){
   const draw=row.kind==='plot'?drawPlot:row.kind==='stereo'?drawStereo:row.kind==='numberline'?drawNumberLine:row.kind==='geometry'?drawGeometryBoard:drawRevolution;
   draw(ctx,o,x+(rowW-row.w)/2,y,row.w,row.h,p,BOARD,...(layout.adaptive&&row.kind==='plot'?[{fitAxes:true}]:[]));
  }else{
   const drawingStates=retained?new Map():new Map(row.objects.map(v=>{
    const q=reveal(scene,v,frame.local,current.indexOf(row),current.length,layout.adaptive),s=states.get(v.id)||v;
    const appear=scene.animations.some(a=>a.target===v.id&&a.action==='appear');
    return [v.id,{...s,alpha:Math.min(s.alpha??1,q),progress:appear?1:q}];
   }));
   vector(ctx,row,drawingStates,x+(rowW-row.w)/2,y);
  }
 }
 ctx.restore();
 ctx.restore();
}

 // Free-positioned mathematical animation: one common coordinate scale for every shape.
 // Identical coordinates in successive scenes preserve continuity; no automatic board scroll.
export function drawVisual(canvas,images,frame){
 const ctx=canvas.getContext('2d',{alpha:false}),unit=Math.min(canvas.width,canvas.height)/1080,W=canvas.width/unit,H=canvas.height/unit;
 ctx.save();ctx.setTransform(unit,0,0,unit,0,0);ctx.fillStyle=VISUAL_STYLE.background;ctx.fillRect(0,0,W,H);
 ctx.beginPath();ctx.rect(W*.035,H*.035,W*.895,H*.88);ctx.clip();
 if(frame.view){const {x,y,zoom}=frame.view;ctx.translate(W*.4825,H*.475);ctx.scale(zoom,zoom);ctx.translate(-x*W,-y*H);}
 for(const o of [...frame.states.filter(o=>o.type!=='formula'&&!o.attachTo),...frame.states.filter(o=>o.attachTo),...frame.states.filter(o=>o.type==='formula')]){
  if(o.alpha<=0)continue;
  const p=clamp(o.progress),extent=o.size*W,c=VISUAL_STYLE[o.color]||VISUAL_STYLE.ink;
  ctx.save();ctx.globalAlpha=clamp(o.alpha);ctx.translate((o.position.x+o.dx)*W,(o.position.y+o.dy)*H);ctx.rotate(o.angle);ctx.scale(o.zoom,o.zoom);
  ctx.strokeStyle=c;ctx.fillStyle=c;ctx.lineWidth=o.lineWidth??5;ctx.lineJoin='round';ctx.lineCap='round';
  if(o.type==='formula'){
   const im=images.get(formulaKey(o));if(!im)throw Error('Formula tayyorlanmagan.');
   const factor=Math.min((o.fontSize??96)/(VISUAL_STYLE.em*2),extent/im.width),w=im.width*factor,h=im.height*factor;
   ctx.save();ctx.beginPath();ctx.rect(-w/2,-h/2,w*p,h);ctx.clip();ctx.drawImage(im,-w/2,-h/2,w,h);ctx.restore();
   if(o.boxed&&p>=.999){ctx.save();ctx.lineWidth=3;ctx.strokeStyle=c;ctx.strokeRect(-w/2-16,-h/2-14,w+32,h+28);ctx.restore();}
   if(o.mark){ctx.strokeStyle=VISUAL_STYLE.accent;ctx.beginPath();ctx.moveTo(-w/2,o.mark==='strike'?0:h/2+6);ctx.lineTo(w/2,o.mark==='cancel'?-h/2:o.mark==='strike'?0:h/2+6);ctx.stroke();}
   if(o.highlight){ctx.save();ctx.strokeStyle=VISUAL_STYLE.accent;ctx.lineWidth=3;ctx.strokeRect(-w/2-10,-h/2-8,w+20,h+16);ctx.restore();}
  }else if(o.type==='text'){
   const font=o.fontSize??58;ctx.font='500 '+font+'px Arial, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
   const lines=linesFor(ctx,o.value,extent),count=lines.reduce((n,line)=>n+Array.from(line).length,0);let remaining=Math.ceil(count*p);
   for(let i=0;i<lines.length;i++){const chars=Array.from(lines[i]);ctx.fillText(chars.slice(0,Math.max(0,remaining)).join(''),0,(i-(lines.length-1)/2)*font*1.24);remaining-=chars.length;if(remaining<=0)break;}
  }else if(o.type==='cartoon'){
   if(p>0)drawCartoon(ctx,o,extent);
  }else if(o.type==='circle'){
   ctx.beginPath();ctx.arc(0,0,extent*o.radius,-Math.PI/2,-Math.PI/2+2*Math.PI*p);if(o.fill&&p>=.999){ctx.closePath();ctx.save();ctx.globalAlpha*=o.fillOpacity??.86;ctx.fill();ctx.restore();}ctx.stroke();if(o.highlight){ctx.save();ctx.globalAlpha*=.55;ctx.lineWidth+=4;ctx.strokeStyle=VISUAL_STYLE.ink;ctx.stroke();ctx.restore();}
  }else if(['plot','revolution','stereo','numberline','geometry'].includes(o.type)){
   const draw=o.type==='plot'?drawPlot:o.type==='stereo'?drawStereo:o.type==='numberline'?drawNumberLine:o.type==='geometry'?drawGeometryBoard:drawRevolution;
   const h=o.type==='numberline'?extent*.35:extent;draw(ctx,o,-extent/2,-h/2,extent,h,p,VISUAL_STYLE);
  }else if(o.type==='polyline'||o.type==='graph'){
   if(o.type==='graph'){ctx.save();ctx.globalAlpha*=.55;ctx.strokeStyle=VISUAL_STYLE.ink;ctx.beginPath();ctx.moveTo(-extent/2,0);ctx.lineTo(extent/2,0);ctx.moveTo(0,-extent/2);ctx.lineTo(0,extent/2);ctx.stroke();ctx.restore();}
   const pts=o.closed?[...o.points,o.points[0]]:o.points,n=(pts.length-1)*p;
   ctx.beginPath();ctx.moveTo(pts[0][0]*extent/2,-pts[0][1]*extent/2);
   for(let i=1;i<=Math.ceil(n);i++){const a=pts[i-1],v=pts[i],q=clamp(n-i+1);ctx.lineTo((a[0]+(v[0]-a[0])*q)*extent/2,-(a[1]+(v[1]-a[1])*q)*extent/2);}
   if(o.closed&&p>=.999){ctx.closePath();if(o.fill){ctx.save();ctx.globalAlpha*=o.fillOpacity??.86;ctx.fill();ctx.restore();}}
   if(o.dashed)ctx.setLineDash([12,8]);ctx.stroke();
   if(o.highlight){ctx.save();ctx.globalAlpha*=.55;ctx.lineWidth+=4;ctx.strokeStyle=VISUAL_STYLE.ink;ctx.stroke();ctx.restore();}
  }
  ctx.restore();
 }
 ctx.restore();
}
