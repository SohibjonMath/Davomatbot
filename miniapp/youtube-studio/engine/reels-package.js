import {JSON_LIMITS,readImportJSON,importInteger} from './universal-json.js?v=1';
import {MUSIC_KEY,validateReel} from './reels-model.js?v=20261201-json-compat-v1&lessonState=1';
export const PACKAGE_FORMAT='ustozone-reels';
const MB=1024*1024,MAX_ZIP=100*MB,MAX_TOTAL=160*MB,MAX_ENTRIES=1000;
const fail=m=>{throw Error(m)};
export const safeAssetPath=s=>typeof s==='string'&&s.length<=200&&s.split('/').every(p=>/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(p)&&p!=='.'&&p!=='..');
const decoder=new TextDecoder('utf-8',{fatal:true});
const json=b=>readImportJSON(decoder.decode(b),{max:JSON_LIMITS.reelBytes,label:'Video ssenariysi'});
const crcTable=Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i&1)?0xedb88320^(i>>>1):i>>>1;return i>>>0});
function crc32(bytes){let c=0xffffffff;for(const x of bytes)c=crcTable[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0}
async function inflate(data,size){
 if(typeof DecompressionStream==='undefined')fail('ZIP uchun zamonaviy Chrome yoki Edge kerak.');
 const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
 const out=new Uint8Array(size);let at=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;if(at+value.length>size)fail('ZIP ochilgan hajmi xato.');out.set(value,at);at+=value.length;}}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
 if(at!==size)fail('ZIP hajmi mos emas.');return out;
}
// Central directory first; reject encrypted, multi-disk, ZIP64, unsafe names,
// duplicate names, malformed entries and oversized decompression before reading.
export function readZip(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<22||bytes.length>MAX_ZIP)fail('ZIP hajmi xato (100 MB gacha).');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true);
 let end=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===bytes.length){end=i;break}
 if(end<0||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))fail('ZIP katalogi xato.');
 const count=u16(end+10),start=u32(end+16),length=u32(end+12);
 if(!count||count>MAX_ENTRIES||start+length!==end)fail('ZIP katalogi yoki fayllar soni xato.');
 const entries=new Map();let pos=start,total=0;
 for(let i=0;i<count;i++){
  if(pos+46>end||u32(pos)!==0x02014b50)fail('ZIP yozuvi xato.');
  const flags=u16(pos+8),method=u16(pos+10),crc=u32(pos+16),packed=u32(pos+20),size=u32(pos+24);
  const n=u16(pos+28),extra=u16(pos+30),comment=u16(pos+32),offset=u32(pos+42),next=pos+46+n+extra+comment;
  if(next>end||flags&~0x080e||![0,8].includes(method)||u16(pos+34)||size>12*MB||packed>MAX_ZIP)fail('ZIP fayli formati yoki hajmi xato.');
  const name=decoder.decode(bytes.subarray(pos+46,pos+46+n)),dir=name.endsWith('/');
  if(!safeAssetPath(dir?name.slice(0,-1):name)||entries.has(name))fail('ZIP ichida xavfsiz bo‘lmagan yoki takroriy fayl nomi.');
  if(offset+30>start||u32(offset)!==0x04034b50||u16(offset+6)!==flags||u16(offset+8)!==method)fail('ZIP lokal sarlavhasi xato.');
  const ln=u16(offset+26),le=u16(offset+28),dataStart=offset+30+ln+le;
  if(dataStart+packed>start||decoder.decode(bytes.subarray(offset+30,offset+30+ln))!==name)fail('ZIP fayl chegarasi xato.');
  total+=size;if(total>MAX_TOTAL)fail('ZIP ochilganda 160 MB dan oshadi.');
  entries.set(name,{dir,size,async get(){
   const data=bytes.subarray(dataStart,dataStart+packed);
   const raw=method===0?data:await inflate(data,size);
   if(raw.length!==size||crc32(raw)!==crc)fail('ZIP fayli buzilgan: '+name);return raw;
  }});pos=next;
 }
 if(pos!==end)fail('ZIP katalogi to‘liq emas.');return entries;
}
const mediaType=p=>({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',wav:'audio/wav',mp3:'audio/mpeg',m4a:'audio/mp4',ogg:'audio/ogg',webm:'audio/webm'}[p.split('.').pop().toLowerCase()]);
function checkImage(raw,type){
 if(type==='image/png'&&!(raw.length>=24&&[137,80,78,71,13,10,26,10].every((n,i)=>raw[i]===n)))fail('PNG formati xato.');
 if(type==='image/jpeg'&&!(raw.length>=4&&raw[0]===255&&raw[1]===216))fail('JPEG formati xato.');
}
export function assertPackageMode(rows,{mode,visualStyle}={}){
 if(!mode)return rows;
 for(const {project:p} of rows){
  if(p.mode!==mode)throw Error('Paket '+p.mode+' turida. Tanlangan '+mode+' turiga mos emas. Yangi promptni alohida chatga yuboring.');
  if(mode==='visual'&&visualStyle!=='voice'&&(p.universal!==true||p.silent!==true))throw Error('Universal paketda mode=visual, universal=true, silent=true shart. Eski ovozli paketni qayta yarating.');
  if(mode==='visual'&&visualStyle==='voice'&&p.silent!==false)throw Error('Bu paket ovozsiz. Universal uslubni tanlang yoki ovozli prompt bilan qayta yarating.');
 }return rows;
}
export function isMusicMetadataOnly(audio,project,entries=null,prefix=''){
 if(project.mode!=='visual'||!(project.universal===true&&project.silent===true||project.scienceSubject&&project.universal!==true&&project.silent===false)||!audio||typeof audio!=='object'||Array.isArray(audio))return false;
 const keys=Object.keys(audio),allowed=new Set(['name','durationSeconds','duration','volume']);
 if(!keys.length||!keys.includes('name')||keys.some(k=>!allowed.has(k)||project.scenes.some(s=>s.id===k)))return false;
 // Gemini sometimes copies empty music placeholders into the scene audio map.
 // Only discard known descriptive metadata for silent universal projects, never real media.
 const name=audio.name;
 if(name!==null&&(typeof name!=='string'||name.length>240||/[\\/:\u0000-\u001f\u007f]/.test(name)))return false;
 if(typeof name==='string'&&name.trim()&&entries?.has(prefix+name))return false;
 return keys.every(k=>k==='name'||audio[k]===null||typeof audio[k]==='number'&&Number.isFinite(audio[k])&&audio[k]>=0&&(k!=='volume'||audio[k]<=1));
}
export async function parseReelPackage(file){
 if(file.size>MAX_ZIP)fail('Paket 100 MB dan katta.');
 const bytes=new Uint8Array(await file.arrayBuffer());let root,entries=null,prefix='';
 if(bytes[0]===80&&bytes[1]===75){
  entries=readZip(bytes);
  const manifests=[...entries.keys()].filter(n=>/(^|\/)manifest\.json$/.test(n));
  if(manifests.length!==1)fail('ZIP ichida bitta manifest.json bo‘lishi kerak.');
  const path=manifests[0];prefix=path.slice(0,-'manifest.json'.length);
  if(entries.get(path).size>JSON_LIMITS.reelBytes)fail('Manifest juda katta.');
  root=json(await entries.get(path).get());
 }else{
  if(bytes.length>JSON_LIMITS.reelBytes)fail('JSON 2 MB dan katta.');root=json(bytes);
 }
 if(root?.format==='ustozone-weekly-ideas')fail('Bu haftalik g‘oyalar fayli. Haftalik reja bo‘limida 7 ta g‘oya JSON yuklash tugmasidan foydalaning.');
 if(importInteger(root?.schemaVersion)===1&&Array.isArray(root.scenes))root={format:PACKAGE_FORMAT,version:1,projects:[{id:'video-1',project:root}]};
 if(root?.format!==PACKAGE_FORMAT||importInteger(root.version)!==1||!Array.isArray(root.projects)||root.projects.length<1||root.projects.length>60)fail('Paket formati: ustozone-reels, version 1, 1–60 ta loyiha.');
 const ids=new Set(),result=[],mediaCache=new Map();
 const getMedia=async(path,kind)=>{
  if(!safeAssetPath(path)||!entries)fail('Media uchun ZIP kerak: '+path);
  const entry=entries.get(prefix+path),type=mediaType(path);
  if(!entry||entry.dir||!type?.startsWith(kind+'/'))fail('Media topilmadi yoki formati xato: '+path);
  if(kind==='image'&&entry.size>5*MB)fail('Rasm 5 MB dan katta.');
  if(mediaCache.has(path))return mediaCache.get(path);
  const raw=await entry.get();if(kind==='image')checkImage(raw,type);
  const blob=new Blob([raw],{type});mediaCache.set(path,blob);return blob;
 };
 for(const row of root.projects){
  if(!row||typeof row.id!=='string'||!/^[A-Za-z0-9_-]{1,48}$/.test(row.id)||ids.has(row.id))fail('Loyiha ID xato yoki takrorlangan.');
  ids.add(row.id);
  let project=row.project;
  if(!project&&row.path){
   if(!safeAssetPath(row.path)||!entries?.has(prefix+row.path)||entries.get(prefix+row.path).size>JSON_LIMITS.reelBytes)fail('Loyiha JSON topilmadi.');
   project=json(await entries.get(prefix+row.path).get());
  }
  project=validateReel(project);
  const audio=Object.create(null),assets=Object.create(null),sceneIds=new Set(project.scenes.map(s=>s.id));
  if(row.audio!=null&&(typeof row.audio!=='object'||Array.isArray(row.audio)))fail('Audio xaritasi xato.');
  const audioMetadataRemoved=isMusicMetadataOnly(row.audio,project,entries,prefix);
  for(const [id,path] of Object.entries(audioMetadataRemoved?{}:row.audio??{})){
   if(!sceneIds.has(id)&&!(id===MUSIC_KEY&&project.musicTrack))fail('Audio sahnasi topilmadi: '+id);audio[id]=await getMedia(path,'audio');
  }
  for(const o of project.scenes.flatMap(s=>s.objects).filter(o=>o.type==='image')){
   if(!Object.hasOwn(assets,o.asset))assets[o.asset]=await getMedia(o.asset,'image');
  }
  const youtube=row.youtube;
  result.push({id:row.id,project,audio,assets,...(youtube&&typeof youtube==='object'&&!Array.isArray(youtube)?{youtube}:{}),...(audioMetadataRemoved?{audioMetadataRemoved:true}:{})});
 }
 return result;
}
