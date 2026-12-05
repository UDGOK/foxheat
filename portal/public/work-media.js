'use strict';
window.FoxMedia=(()=>{
  const chunk=384*1024, phases=['Before service','Diagnosis','Work performed','After service','Test results'];
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date=s=>new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Chicago'}).format(new Date(s))+' CT';
  async function call(action,job,options={}){
    const reply=await fetch('/api/fox/field',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Fox-Portal':'service-desk'},body:JSON.stringify({operation:'work-media',data:{action,job,...options}})});
    const data=await reply.json();
    if(!reply.ok)throw Error(data.error?.message||data.error||'Unable to load work order media.');
    return data;
  }
  async function materialize(m,progress){
    const parts=[],count=Math.ceil(m.size/chunk);
    for(let index=0;index<count;index++){
      const {bytes}=await call('read',m.job,{id:m.id,index});
      parts.push(Uint8Array.from(atob(bytes),s=>s.charCodeAt(0)));progress?.(index+1,count);
    }
    return new Blob(parts,{type:m.mime});
  }
  function dataURL(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('Could not read the file.'));r.readAsDataURL(blob);});}
  async function jpeg(file){
    const url=URL.createObjectURL(file),img=new Image();
    try{
      img.src=url;await img.decode();
      const scale=Math.min(1,1440/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
      for(const q of [.81,.65,.47]){
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',q));
        if(blob&&blob.size<=900*1024)return blob;
      }
      throw Error();
    }catch{throw Error('This photo could not be converted. Choose a JPEG or PNG photo.');}
    finally{URL.revokeObjectURL(url);}
  }
  function credit(m){return 'Added '+date(m.added)+' by '+m.by;}
  function stamp(m){const g=m.gps;return g?'Device location at upload: '+g.lat.toFixed(5)+', '+g.lon.toFixed(5)+' (±'+g.accuracy+' m) · '+date(g.at):'Location not recorded';}
  async function evidence(job,destination){
    const {items}=await call('list',job,{'for':destination});
    const sections=[];
    for(const phase of phases){
      const entries=items.filter(m=>m.phase===phase);
      if(!entries.length)continue;
      sections.push('<h2>'+esc(phase)+'</h2>');
      for(const m of entries){
        const video=m.mime.startsWith('video/');
        const visual=video?'<button type="button" data-play-media="'+esc(m.id)+'">Play service video</button><small class="print-video">Video available in your signed-in portal.</small>':'<img class="evidence-photo" alt="'+esc(m.caption)+'" src="'+await dataURL(await materialize(m))+'">';
        sections.push('<figure class="media-entry" data-kind="'+(video?'video':'photo')+'"><figcaption><strong>'+esc(m.area)+'</strong><p>'+esc(m.caption)+'</p></figcaption>'+visual+'<p class="media-credit">'+esc(credit(m))+'</p><p class="geo-stamp">'+esc(stamp(m))+'</p></figure>');
      }
    }
    return {html:sections.join(''),items};
  }
  function bindPlayers(container,items){
    const urls=[];
    window.addEventListener('pagehide',()=>urls.forEach(url=>URL.revokeObjectURL(url)),{once:true});
    for(const btn of container.querySelectorAll('[data-play-media]')){
      btn.onclick=async()=>{
        const m=items.find(x=>x.id===btn.dataset.playMedia);btn.disabled=true;
        try{const blob=await materialize(m,(n,t)=>btn.textContent='Loading video '+Math.round(100*n/t)+'%');
          const url=URL.createObjectURL(blob);urls.push(url);
          const video=document.createElement('video');video.controls=true;video.playsInline=true;video.src=url;
          const dl=document.createElement('a');dl.href=url;dl.download='Fox-service-video.'+({'video/mp4':'mp4','video/quicktime':'mov','video/webm':'webm'}[m.mime]);dl.textContent='Download video';
          btn.replaceWith(video,dl);video.play().catch(()=>{});
        }catch{btn.disabled=false;btn.textContent='Retry video';}
      };
    }
  }
  function locationStamp(){
    return new Promise((resolve,reject)=>{
      if(!navigator.geolocation)return reject(Error('Location is unavailable on this device.'));
      navigator.geolocation.getCurrentPosition(p=>resolve({lat:p.coords.latitude,lon:p.coords.longitude,accuracy:p.coords.accuracy,at:new Date(p.timestamp).toISOString()}),
        ()=>reject(Error('Location was unavailable. Retry or upload without a location stamp.')),{enableHighAccuracy:true,timeout:12000,maximumAge:0});
    });
  }
  function mount(box,job,staff){
    let gps=null;
    box.innerHTML=(staff?'<form class="media-form"><label>Photo or video<input type="file" name="file" accept="image/*,video/mp4,video/quicktime,video/webm" required></label><small>Photos are resized for reports. Video clips can be up to 24 MB and retain their original file metadata.</small><label>Service stage<select name="phase">'+phases.map(p=>'<option>'+p+'</option>').join('')+'</select></label><label>Equipment or area<input name="area" placeholder="Rooftop unit 2" maxlength="180" required></label><label>Findings or work completed<textarea name="caption" placeholder="What does the photo or clip show?" maxlength="500" required></textarea></label><div><button type="button" data-geo>Add device location stamp</button> <small data-location>No location recorded</small></div><label><input type="checkbox" name="closeout"> Include in customer closeout</label><label><input type="checkbox" name="invoice"> Include with invoices for this work order</label><button type="submit">Upload attachment</button></form>':'')+'<p role="status" data-status></p><section data-gallery></section>';
    const status=box.querySelector('[data-status]'),gallery=box.querySelector('[data-gallery]'),f=box.querySelector('form');
    async function refresh(){
      const {items}=await call('list',job);
      gallery.innerHTML=items.length?items.map(m=>'<article class="media-record"><b>'+esc(m.phase)+' · '+esc(m.area)+'</b><p>'+esc(m.caption)+'</p><small>'+esc(credit(m))+'<br>'+esc(stamp(m))+'</small><div data-preview></div>'+
        (m.mime==='image/jpeg'?'<button type="button" data-show="'+esc(m.id)+'">View photo</button>':'<button type="button" data-play-media="'+esc(m.id)+'">Play service video</button>')+
        (staff?'<div data-sharing="'+esc(m.id)+'"><label><input type="checkbox" name="closeout" '+(m.closeout?'checked':'')+'> Customer closeout</label><label><input type="checkbox" name="invoice" '+(m.invoice?'checked':'')+'> Invoice</label><button type="button">Save sharing</button></div>':'')+'</article>').join(''):'<p>No service media to show.</p>';
      bindPlayers(gallery,items);
      for(const b of gallery.querySelectorAll('[data-show]'))b.onclick=async()=>{
        b.disabled=true;try{const img=new Image();img.className='evidence-photo';const m=items.find(x=>x.id===b.dataset.show);img.alt=m.caption;img.src=await dataURL(await materialize(m));b.previousElementSibling.replaceChildren(img);b.remove();}catch(err){b.disabled=false;status.textContent=err.message;}
      };
      for(const el of gallery.querySelectorAll('[data-sharing]'))el.querySelector('button').onclick=async ev=>{
        ev.target.disabled=true;const m=items.find(x=>x.id===el.dataset.sharing);
        try{await call('share',job,{id:m.id,version:m.version,invoice:el.querySelector('[name=invoice]').checked,closeout:el.querySelector('[name=closeout]').checked});await refresh();status.textContent='Sharing updated.';}catch(err){ev.target.disabled=false;status.textContent=err.message;}
      };
    }
    refresh().catch(err=>status.textContent=err.message);
    if(!f)return;
    f.querySelector('[data-geo]').onclick=async ev=>{
      const b=ev.target;b.disabled=true;
      try{if(gps){gps=null;b.textContent='Add device location stamp';}else{gps=await locationStamp();b.textContent='Remove location stamp';}
        f.querySelector('[data-location]').textContent=gps?stamp({gps}):'No location recorded';
      }catch(err){status.textContent=err.message;}finally{b.disabled=false;}
    };
    f.onsubmit=async ev=>{
      ev.preventDefault();const b=f.querySelector('[type=submit]');if(b.disabled)return;b.disabled=true;
      const id='wm-'+crypto.randomUUID();let begun=false,finished=false;
      try{
        const file=f.elements.file.files[0];if(!file)throw Error('Select a photo or video.');
        const photo=file.type.startsWith('image/')||/\.(heic|heif|jpe?g|png|webp)$/i.test(file.name);
        if(file.size>(photo?40:24)*1024*1024)throw Error('Choose a smaller file (40 MB source photo or 24 MB video).');
        status.textContent='Preparing attachment…';
        const blob=photo?await jpeg(file):file;
        const mime=photo?'image/jpeg':({'mov':'video/quicktime','mp4':'video/mp4','m4v':'video/mp4','webm':'video/webm'}[file.name.split('.').pop().toLowerCase()]||file.type);
        await call('begin',job,{id,mime,size:blob.size,area:f.elements.area.value,phase:f.elements.phase.value,caption:f.elements.caption.value,gps,invoice:f.elements.invoice.checked,closeout:f.elements.closeout.checked});begun=true;
        for(let i=0;i*chunk<blob.size;i++){
          const bytes=(await dataURL(blob.slice(i*chunk,(i+1)*chunk))).split(',')[1];
          try{await call('part',job,{id,index:i,bytes});}catch{await call('part',job,{id,index:i,bytes});}
          status.textContent='Uploading '+Math.min(100,Math.round((i+1)*chunk*100/blob.size))+'%';
        }
        await call('finish',job,{id});finished=true;f.reset();gps=null;f.querySelector('[data-location]').textContent='No location recorded';f.querySelector('[data-geo]').textContent='Add device location stamp';
        await refresh();status.textContent='Attachment saved.';
      }catch(err){if(begun&&!finished)await call('cancel',job,{id}).catch(()=>{});status.textContent=err.message;}
      finally{b.disabled=false;}
    };
  }
  return {mount,evidence,bindPlayers};
})();
