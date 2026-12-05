'use strict';
const {fail}=require('./domain');
const km=(a,b)=>{
 const rad=Math.PI/180, dLat=(b.latitude-a.latitude)*rad,dLon=(b.longitude-a.longitude)*rad;
 const h=Math.sin(dLat/2)**2+Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin(dLon/2)**2;
 return 12742*Math.asin(Math.sqrt(Math.min(1,h)));
};
const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
function plan(rows,p){
 const sites=new Map(rows.filter(r=>r.kind==='site').map(s=>[s.id,s]));
 const base=sites.get(p.depot)?.pin;
 if(!base||p.tech1===p.tech2||![p.tech1,p.tech2].every(id=>rows.some(r=>r.kind==='account'&&r.id===id&&r.role==='Technician'&&r.active)))fail('Choose a pinned starting property and two different active technicians.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(p.day))fail('Choose a route date.');
 const jobs=rows.filter(j=>j.kind==='job');
 const fleet=[p.tech1,p.tech2].map(id=>({id,runs:jobs.filter(j=>j.tech===id&&j.day===p.day&&j.status!=='Cancelled').map(j=>({start:minutes(j.start),end:minutes(j.start)+j.duration,pin:sites.get(j.site)?.pin,job:j.id})).sort((a,b)=>a.start-b.start)}));
 const awaiting=jobs.filter(j=>j.status==='Requested'&&j.preferred===p.day);
 const pending=awaiting.filter(j=>sites.get(j.site)?.pin),stops=[];
 const drive=(a,b)=>Math.ceil(km(a,b)*1.3/48*60)+5;
 for(;;){
   let best=null;
   for(const job of pending)for(const truck of fleet){
     const pin=sites.get(job.site).pin,duration=job.duration||60;
     for(let i=0;i<=truck.runs.length;i++){
       const prev=truck.runs[i-1]||{end:480,pin:base},next=truck.runs[i]||{start:1020,pin:base};
       if(!prev.pin||!next.pin)continue;
       const start=Math.ceil((Math.max(480,prev.end)+drive(prev.pin,pin))/5)*5;
       if(start+duration+drive(pin,next.pin)>Math.min(1020,next.start))continue;
       const score=km(prev.pin,pin)+km(pin,next.pin)-km(prev.pin,next.pin);
       if(!best||score<best.score-0.001||(Math.abs(score-best.score)<0.001&&start<best.start))best={job,truck,i,start,pin,duration,score};
     }
   }
   if(!best)break;
   const {job,truck,i,start,pin,duration}=best;
   pending.splice(pending.indexOf(job),1);truck.runs.splice(i,0,{start,end:start+duration,pin,job:job.id});
   stops.push({id:job.id,number:job.number,version:job.version,title:job.title,tech:truck.id,day:p.day,start:clock(start),duration});
 }
 stops.sort((a,b)=>a.tech.localeCompare(b.tech)||a.start.localeCompare(b.start));
 return {stops,unrouted:awaiting.length-stops.length};
}
module.exports={plan};
