// Original, deterministic Canvas vector art, shared by preview and export.
export const CARTOON_RENDERER_VERSION='Hand V7';
export const CARTOON_ASSETS=Object.freeze(['boy','fridge','shop','can','bottle','hand','ice','metal','wood','puddle','table','house','tree','car','apple','pizza','soap','plant']);
export const CARTOON_SETTINGS=Object.freeze(['shop','kitchen','street','lab','nature']);
export const CARTOON_POSES=Object.freeze(['boy','fridge','hand','ice']);
const clamp=n=>Math.max(0,Math.min(1,n)),mix=(a,b,t)=>a+(b-a)*t;
const ink='#26354a',skin='#f5b981',shadow='#c98655';
function box(c,x,y,w,h,r,fill,stroke){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1.1;c.stroke();}}
function oval(c,x,y,rx,ry,fill,stroke){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}}
function poly(c,pts,fill,stroke){c.beginPath();c.moveTo(...pts[0]);for(const p of pts.slice(1))c.lineTo(...p);c.closePath();c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}}
function line(c,pts,color,width=1){c.beginPath();c.moveTo(...pts[0]);for(const p of pts.slice(1))c.lineTo(...p);c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.stroke();}
function grad(c,x1,y1,x2,y2,colors){const g=c.createLinearGradient(x1,y1,x2,y2);colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g;}
function floor(c,y=45){oval(c,0,y,34,3,'#00000025');}
function arms(pose=0,gait=0,leftPose=0){const p=clamp(pose),l=clamp(leftPose),s=Math.sin(gait);return {left:[[-10,-6],[mix(-18-3*s,-22,l),mix(5,-9,l)],[mix(-16-3*s,-30,l),mix(18,-22,l)]],right:[[10,-6],[mix(19+3*s,23,p),mix(5,-8,p)],[mix(17+3*s,37,p),mix(18,-10,p)]]};}
export function cartoonBob(o){return o.gait===undefined?Math.sin((o.lifeMs??0)/850)*.65:-Math.abs(Math.sin(o.gait))*2.6;}
export function cartoonLife(ms){const t=Math.max(0,ms)%4600;return {blink:t>2700&&t<2920?1-Math.abs(t-2810)/110:0};}
export function cartoonSocket(o,socket){if(o.rig!=='boy'||!['leftHand','rightHand'].includes(socket))throw Error('Personaj qo‘l nuqtasi xato.');const a=arms(o.pose,o.gait??0,o.leftPose)[socket==='leftHand'?'left':'right'].at(-1);return {x:a[0]*(o.facing??1)/100,y:(a[1]+cartoonBob(o))/100};}
function boy(c,o){
 const gait=o.gait??0,step=Math.sin(gait),a=arms(o.pose,gait,o.leftPose),bob=cartoonBob(o),expression=o.expression??'curious',blink=cartoonLife(o.lifeMs??0).blink;
 floor(c);c.save();c.translate(0,bob);
 for(const side of [-1,1]){const s=step*side,hip=[side*7,17],knee=[side*8+s*8,30],foot=[side*9+s*13,42-Math.max(0,s)*5-bob];line(c,[hip,knee,foot],'#263c62',9);line(c,[hip,knee],'#48658c',5);box(c,foot[0]-5,foot[1]-2,13,5,2,'#f0f5ff',ink);line(c,[[foot[0]-4,foot[1]+2],[foot[0]+7,foot[1]+2]],'#4d7899',1);}
 box(c,-13,-14,26,34,7,grad(c,-13,0,13,0,['#125b9e','#50c6ed','#1680bb']),ink);
 line(c,[[-10,11],[10,11]],'#95ddf5',1);box(c,-5,-20,10,10,3,skin,shadow);
 for(const side of ['left','right']){const pts=a[side];line(c,pts.slice(0,2),'#176da8',9);line(c,[pts[1],pts[2]],shadow,7);line(c,[pts[1],pts[2]],skin,5.4);oval(c,...pts[2],3.7,3.3,skin,shadow);}
 oval(c,-15,-28,3,4,skin,shadow);oval(c,15,-28,3,4,skin,shadow);oval(c,0,-30,15.5,16,grad(c,-14,-40,14,-18,['#ffe0b4','#f4b77d','#dc9361']),shadow);
 poly(c,[[-15,-30],[-17,-39],[-11,-45],[-2,-48],[9,-46],[16,-40],[16,-29],[10,-36],[4,-32],[-2,-37],[-8,-33]],'#3d2925',ink);line(c,[[-11,-42],[-3,-45],[6,-44]],'#76503a',1.7);
 const eyeY=-29,wide=expression==='surprised'?1.25:1,eyeH=Math.max(.35,3.7*(1-blink)*wide),look=expression==='curious'?1:0;
 for(const x of [-6,6]){oval(c,x,eyeY,3.4,eyeH,'#fff6ec');oval(c,x+look,eyeY,1.65,Math.max(.3,eyeH*.65),ink);if(blink<.5)oval(c,x+look-.5,eyeY-.8,.45,.55,'#fff');line(c,[[x-3.3,eyeY-6-(expression==='surprised'?2:0)],[x,eyeY-7-(expression==='surprised'?2:0)],[x+3,eyeY-6]],'#694133',1.2);}
 oval(c,0,-24,1.7,1.3,'#db935f');oval(c,-10,-23,2.6,1.3,'#e99375');oval(c,10,-23,2.6,1.3,'#e99375');
 if(expression==='surprised')oval(c,0,-19,2.5,3.1,'#914c40');else if(expression==='thinking')line(c,[[-4,-19],[0,-20],[4,-19]],'#914c40',1.4);else{oval(c,0,-19,4.5,2.6,'#914c40');box(c,-3,-21,6,1.6,.7,'#fff6ec');}
 c.restore();
}
function can(c){floor(c,43);box(c,-23,-39,46,78,8,grad(c,-23,0,23,0,['#8296a8','#f9fcff','#b5c7d4','#6e8597']),ink);box(c,-23,-25,46,49,2,grad(c,-23,0,23,0,['#1675a5','#38c9ed','#1d8fc0']));oval(c,0,-39,22,6,'#dce8ee','#728799');oval(c,0,-39,14,3,'#aebfcd');oval(c,4,-39,5,2,'#eef6fa','#637b8c');oval(c,0,38,21,4,'#c4d1da');line(c,[[-16,-21],[-16,19]],'#effcff',2);poly(c,[[-2,-12],[7,-12],[1,0],[8,0],[-5,15],[-1,3],[-8,3]],'#f9dd77');}
function bottle(c){floor(c,43);poly(c,[[-10,-40],[10,-40],[10,-27],[19,-16],[21,27],[17,39],[-17,39],[-21,27],[-19,-16],[-10,-27]],grad(c,-20,0,21,0,['#80d1e7','#dff7ff','#72b4d2']),ink);box(c,-11,-47,22,10,2,'#21589e',ink);box(c,-18,-8,36,31,3,'#f4f8fb');box(c,-18,2,36,10,0,'#2babc9');for(const y of [26,30,34])line(c,[[-14,y],[14,y]],'#5dabc2',1.4);line(c,[[-13,-15],[-15,23]],'#f5ffff',2);}
function fridge(c,o){
 const p=clamp(o.pose??0);floor(c,46);box(c,-32,-47,64,92,5,'#56788d',ink);box(c,-28,-43,56,83,3,'#d9f4ff',ink);box(c,-25,-39,50,74,2,grad(c,-25,0,25,0,['#789fb7','#d3ecf4']));
 box(c,-28,-44,56,5,1,'#f0fdff');for(const y of [-15,10,34])box(c,-25,y,50,2.7,1,'#eef8ff');
 for(const x of [-16,0,16]){c.save();c.translate(x,-27);c.scale(.19,.19);can(c);c.restore();c.save();c.translate(x,-1);c.scale(.21,.21);bottle(c);c.restore();c.save();c.translate(x,23);c.scale(.18,.18);can(c);c.restore();}
 // Glass remains transparent at the start: drinks are recognizable before opening.
 const width=mix(56,9,p);box(c,-28,-43,width,83,3,'#83c3e735','#e1f0fc');box(c,-28,-43,width,4,1,'#c9dfed');box(c,-28,36,width,4,1,'#a8c4d5');
 if(width>15){poly(c,[[-25,-39],[-20,-39],[-28+width-4,17],[-28+width-4,25]],'#ffffff40');}
 box(c,-28+width-5,-9,3,19,1,'#e7f5fa',ink);box(c,-30,41,60,4,1,'#486578');
}
function shop(c){floor(c,38);box(c,-43,-27,86,66,4,'#f2d9a6',ink);box(c,-44,-46,88,18,4,'#237e95',ink);box(c,-28,-42,56,10,3,'#9be3e8');for(let i=0;i<7;i++)box(c,-45+i*13,-28,13,13,2,i%2?'#f6f1dc':'#eb6e69',ink);box(c,-35,-10,25,40,2,'#86d6ed',ink);line(c,[[-22,-10],[-22,30]],'#d7f5ff',1.5);box(c,0,-10,32,30,2,'#87c3d7',ink);line(c,[[0,5],[32,5]],'#e4f7ff',2);line(c,[[16,-10],[16,20]],'#e4f7ff',2);}
// Dorsal view of a reaching hand: a continuous wrist/palm silhouette, four
// staggered fingertips and a separate opposing thumb. Fingers point right.
export function handTips(pose=0){
 const p=clamp(pose);
 return [{x:mix(43,30,p),y:-18},{x:mix(48,35,p),y:-6},{x:mix(43,30,p),y:6},{x:mix(33,23,p),y:17}];
}
function hand(c,o){
 const p=clamp(o.pose??0),tips=handTips(p),thumbX=mix(14,25,p),thumbY=mix(34,26,p);
 c.beginPath();c.moveTo(-48,-10);
 c.bezierCurveTo(-38,-11,-31,-10,-24,-15);
 c.bezierCurveTo(-16,-23,-4,-25,9,-23);
 // Rounded tips with shallow webbing, rather than disconnected finger strokes.
 for(let i=0;i<4;i++){
  const {x,y}=tips[i],h=i===3?4.6:5.5;
  c.bezierCurveTo(x-17,y-h,x-7,y-h,x-4,y-h);
  c.bezierCurveTo(x+2,y-h,x+2,y+h,x-4,y+h);
  c.quadraticCurveTo(x-13,y+h,12,y+h);
 }
 // Thumb branches naturally from the lower palm.
 c.bezierCurveTo(10,23,thumbX+5,thumbY-7,thumbX+3,thumbY-2);
 c.bezierCurveTo(thumbX,thumbY+4,thumbX-6,thumbY+3,thumbX-11,thumbY-2);
 c.bezierCurveTo(-6,25,-15,22,-24,17);
 c.bezierCurveTo(-31,13,-40,14,-48,15);
 c.quadraticCurveTo(-51,2,-48,-10);c.closePath();
 c.fillStyle=grad(c,0,-27,0,35,['#ffe1bb','#f6bd8b','#d99a69']);c.fill();
 c.strokeStyle='#ab744f';c.lineWidth=1.4;c.stroke();
 // Fine joint folds and short nails establish the back-of-hand orientation.
 for(let i=0;i<4;i++){
  const {x,y}=tips[i];
  line(c,[[x-22,y-2],[x-20,y+1],[x-22,y+3]],'#ca916b',.8);
  box(c,x-9,y-3.1,6,6.2,2.1,'#f8d4b3','#d9a581');
 }
 line(c,[[-15,11],[-6,15],[1,15]],'#d29a71',1);
 line(c,[[-20,-10],[-9,-14],[2,-14]],'#ffe5c4',1.3);
}
function ice(c,o){const p=clamp(o.pose??0);c.translate(0,30*p);c.scale(1-.65*p,1-.78*p);poly(c,[[-34,-23],[13,-35],[35,-17],[-12,-4]],'#d1f7ff','#93e2f5');poly(c,[[-34,-23],[-12,-4],[-12,34],[-34,15]],'#6ccbe7','#a7e9f5');poly(c,[[-12,-4],[35,-17],[35,20],[-12,34]],'#8ddcf0','#b5f1ff');line(c,[[-27,-14],[-27,10]],'#e8ffff',2);}
function block(c,wood){poly(c,[[-45,-10],[-17,-25],[45,-25],[18,-10]],wood?'#d9a369':'#e2edf4',ink);poly(c,[[-45,-10],[18,-10],[18,23],[-45,23]],wood?'#a86b3b':'#93aabb',ink);poly(c,[[18,-10],[45,-25],[45,8],[18,23]],wood?'#7e4b2d':'#607f97',ink);for(let j=0;j<3;j++)line(c,wood?[[-40,-4+j*9],[-20,-7+j*9],[1,-2+j*9],[14,-5+j*9]]:[[-39,-5+j*9],[-2,-5+j*9]],wood?'#85532f':'#d5e8f3',1);}
export function drawCartoon(c,o,extent){c.save();c.scale(extent/100,extent/100);c.scale(o.facing??1,1);c.lineJoin='round';c.lineCap='round';
 switch(o.rig){
 case 'boy':boy(c,o);break;case 'fridge':fridge(c,o);break;case 'shop':shop(c);break;case 'can':can(c);break;case 'bottle':bottle(c);break;case 'hand':hand(c,o);break;case 'ice':ice(c,o);break;case 'metal':block(c,false);break;case 'wood':block(c,true);break;
 case 'puddle':oval(c,0,0,44,13,'#56c9ef88','#a8edff');oval(c,-11,-4,15,3,'#b8f4ff99');break;
 case 'table':box(c,-40,-5,7,43,2,'#976b4e',ink);box(c,33,-5,7,43,2,'#976b4e',ink);box(c,-46,-14,92,11,3,'#d4a56e',ink);break;
 case 'house':box(c,-35,-7,70,49,2,'#f4dca5',ink);poly(c,[[-43,-6],[0,-44],[43,-6]],'#d46a55',ink);box(c,-7,16,14,26,2,'#865f47');for(const x of [-27,13])box(c,x,3,14,14,1,'#a2dcf5',ink);break;
 case 'tree':floor(c);box(c,-5,-4,10,46,3,'#916140',ink);for(const [x,y,rx,ry] of [[-19,-9,22,23],[17,-12,24,25],[0,-27,25,23]])oval(c,x,y,rx,ry,'#39965d','#246c48');oval(c,-6,-28,19,17,'#6fc887');break;
 case 'car':floor(c,31);box(c,-45,-8,90,30,8,'#338fcf',ink);poly(c,[[-27,-8],[-15,-28],[17,-28],[33,-8]],'#69c6ec',ink);poly(c,[[-20,-10],[-12,-24],[2,-24],[2,-10]],'#c8f1ff');poly(c,[[6,-24],[15,-24],[26,-10],[6,-10]],'#c8f1ff');for(const x of [-27,27]){oval(c,x,23,10,10,ink);oval(c,x,23,4,4,'#b9cbd9');}box(c,38,-4,6,7,2,'#ffe3a1');break;
 case 'apple':oval(c,-12,3,23,28,'#e65a57',ink);oval(c,12,3,23,28,'#ed7061',ink);line(c,[[0,-20],[5,-37]],'#8c5a3c',4);oval(c,15,-31,13,6,'#4bb67d');oval(c,-15,-8,5,10,'#ffb3a8');break;
 case 'pizza':oval(c,0,0,44,44,'#d88b42',ink);oval(c,0,0,38,38,'#f5d074');for(const [x,y] of [[-16,-19],[18,-15],[-19,15],[18,19],[0,0]])oval(c,x,y,6,6,'#c64d42');for(let k=0;k<6;k++)line(c,[[0,0],[38*Math.cos(k*Math.PI/3),38*Math.sin(k*Math.PI/3)]],'#c38b43',1);break;
 case 'soap':box(c,-38,-19,76,38,15,grad(c,0,-19,0,19,['#e9c5f8','#aa7dd4']),'#785aa3');for(const [x,y,s] of [[-22,-29,9],[4,-36,7],[26,-24,11]])oval(c,x,y,s,s,'#b5e6ff77','#e5f6ff');break;
 case 'plant':poly(c,[[-22,16],[22,16],[15,43],[-15,43]],'#cb875a',ink);line(c,[[0,18],[0,-38]],'#3b9259',4);oval(c,-13,-14,17,9,'#63bf7d','#378c57');oval(c,13,-27,17,9,'#53b576','#378c57');break;
 default:throw Error('Multfilm obyekti topilmadi: '+o.rig);
 }c.restore();}
