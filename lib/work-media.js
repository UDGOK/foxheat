'use strict';
const {fail,required}=require('./domain');
const CHUNK=384*1024,MAX_VIDEO=24*1024*1024,MAX_PHOTO=900*1024,MAX_ITEMS=40;
const phases=['Before service','Diagnosis','Work performed','After service','Test results'];
const types=['image/jpeg','video/mp4','video/quicktime','video/webm'];
const normalizeId=id=>typeof id==='string'&&/^[a-z0-9_-]{1,100}$/i.test(id);
function scope(actor,p){
  if(!normalizeId(p.job))fail('Choose a work order.');
  if(p.action!=='list'&&!(typeof p.id==='string'&&/^wm-[a-f0-9-]{36}$/.test(p.id)))fail('Choose a valid attachment.');
  if(['part','read'].includes(p.action)&&(!Number.isInteger(p.index)||p.index<0||p.index>=Math.ceil(MAX_VIDEO/CHUNK)))fail('Invalid media part.');
  return {action:'work-media',actor,job:p.job,id:p.id,index:p.index,op:p.action};
}
function stamp(g){
  if(g==null)return null;
  if(!Number.isFinite(g.lat)||Math.abs(g.lat)>90||!Number.isFinite(g.lon)||Math.abs(g.lon)>180||!Number.isFinite(g.accuracy)||g.accuracy<0||
     !Number.isFinite(Date.parse(g.at))||Date.parse(g.at)>Date.now()+60000)fail('Request a new device location.');
  return {lat:g.lat,lon:g.lon,accuracy:Math.round(g.accuracy),at:new Date(g.at).toISOString()};
}
function signature(bytes,type){
  if(type==='image/jpeg')return bytes.subarray(0,3).toString('hex')==='ffd8ff';
  if(type==='video/webm')return bytes.subarray(0,4).toString('hex')==='1a45dfa3';
  return bytes.subarray(4,8).toString('ascii')==='ftyp'||(type==='video/quicktime'&&['moov','mdat','wide'].includes(bytes.subarray(4,8).toString('ascii')));
}
function run(rows,actor,p){
  const job=rows.find(r=>r.kind==='job'&&r.id===p.job);
  const staff=actor.active&&(actor.role==='Manager'||actor.role==='Technician'&&job?.tech===actor.id);
  if(!job||!(staff||actor.active&&actor.role==='Client'&&job.client===actor.id))fail('Work order unavailable.',403);
  const items=rows.filter(r=>r.kind==='workMedia'&&r.job===job.id);
  const canView=m=>m.ready&&(staff||m.closeout||m.invoice);
  if(p.action==='list'){
    const visible=items.filter(m=>canView(m)&&(p.for==='invoice'?m.invoice:p.for==='closeout'?m.closeout:true));
    return {items:visible.sort((a,b)=>phases.indexOf(a.phase)-phases.indexOf(b.phase)||a.added.localeCompare(b.added))};
  }
  const m=items.find(r=>r.id===p.id),partId=p.id+'-'+p.index;
  const part=rows.find(r=>r.kind==='photoData'&&r.id===partId);
  if(p.action==='read'){
    if(!m||!canView(m)||!part)fail('Attachment unavailable.',404);
    return {bytes:part.bytes};
  }
  if(!staff)fail('Assigned technician or manager access required.',403);
  if(p.action==='begin'){
    if(m){if(m.author!==actor.id)fail('Choose the file again.',409);return {next:m.next,ready:m.ready};}
    if(items.length>=MAX_ITEMS)fail('This work order has reached its attachment limit.');
    if(!types.includes(p.mime)||!Number.isInteger(p.size)||p.size<=0||p.size>(p.mime==='image/jpeg'?MAX_PHOTO:MAX_VIDEO))fail('Choose a supported photo or a clip up to 24 MB.');
    if(!phases.includes(p.phase))fail('Choose a service stage.');
    rows.push({kind:'workMedia',id:p.id,job:job.id,author:actor.id,by:actor.name,added:new Date().toISOString(),caption:required(p.caption,'caption',500),area:required(p.area,'equipment or area',180),phase:p.phase,gps:stamp(p.gps),mime:p.mime,size:p.size,next:0,ready:false,invoice:p.invoice===true,closeout:p.closeout===true,version:1});
    return {next:0};
  }
  if(!m)fail('Attachment unavailable.',404);
  if(p.action==='share'){
    if(!m.ready||m.version!==p.version)fail('Reopen the attachment and retry.',409);
    m.invoice=p.invoice===true;m.closeout=p.closeout===true;m.version++;return {ok:true};
  }
  if(m.author!==actor.id)fail('Only the uploader may finish this upload.',403);
  if(p.action==='cancel'){if(m.ready)fail('Upload already saved.',409);return {discard:[m.id]};}
  if(p.action==='finish'){
    if(m.next!==Math.ceil(m.size/CHUNK))fail('The upload is incomplete.',409);
    m.ready=true;return {ok:true};
  }
  if(p.action!=='part'||m.ready||p.index>m.next)fail('Unexpected upload step.',409);
  const length=Math.min(CHUNK,m.size-p.index*CHUNK);
  if(length<=0||typeof p.bytes!=='string'||p.bytes.length!==4*Math.ceil(length/3))fail('Incomplete media part.');
  const buf=Buffer.from(p.bytes,'base64');
  if(buf.length!==length||buf.toString('base64')!==p.bytes||p.index===0&&!signature(buf,m.mime))fail('Unsupported or damaged media file.');
  if(part){if(part.bytes!==p.bytes)fail('Part differs. Choose the file again.',409);return {next:m.next};}
  if(p.index!==m.next)fail('Retry the upload.',409);
  rows.push({kind:'photoData',id:partId,upload:m.id,bytes:p.bytes});
  m.next++;return {next:m.next};
}
module.exports={scope,run};
