'use strict';
window.FoxExport=(()=>{
  const {PDFDocument,StandardFonts,rgb}=PDFLib;
  const ink=rgb(.075,.18,.22),muted=rgb(.29,.39,.41),accent=rgb(.73,.29,.12),line=rgb(.76,.81,.82);
  const W=612,H=792,M=44,edge=H-58,available=W-2*M;
  function download(blob,name){
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  function base64(bytes){
    let binary='';
    for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(binary);
  }
  const folded=s=>s.match(/.{1,76}/g)?.join('\r\n')||'';
  function draft(bytes,tag,name,fileName,portal){
    const marker='fox-'+crypto.randomUUID();
    const body=['MIME-Version: 1.0','X-Unsent: 1','Subject: Fox Heat & Air - '+tag,
      'Content-Type: multipart/mixed; boundary="'+marker+'"','','--'+marker,
      'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',
      folded(base64(new TextEncoder().encode('Attached is the Fox Heat & Air '+name.toLowerCase()+' '+tag+'.\n\nView in the client portal: '+portal))),
      '--'+marker,'Content-Type: application/pdf; name="'+fileName+'"','Content-Disposition: attachment; filename="'+fileName+'"',
      'Content-Transfer-Encoding: base64','',folded(base64(bytes)),'--'+marker+'--',''];
    return new Blob([body.join('\r\n')],{type:'message/rfc822'});
  }
  async function makePDF({root,qr,tag,name,portal}){
    const doc=await PDFDocument.create();
    doc.setTitle(name+' '+tag);doc.setAuthor('Fox Heat & Air');
    const regular=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
    const measure=document.createElement('canvas').getContext('2d');
    const fontCSS=(f,size)=>(f===bold?'bold ':'')+size+'px Arial, sans-serif';
    function native(f,s){try{f.encodeText(s);return true;}catch{return false;}}
    function width(s,f,size){if(native(f,s))return f.widthOfTextAtSize(s,size);measure.font=fontCSS(f,size);return measure.measureText(s).width;}
    let page,y,logo;
    const img=root.querySelector('.brand img');
    try{
      await img.decode();
      const c=document.createElement('canvas');c.width=256;c.height=256;
      const scale=Math.min(256/img.naturalWidth,256/img.naturalHeight),w=img.naturalWidth*scale,h=img.naturalHeight*scale;
      c.getContext('2d').drawImage(img,(256-w)/2,(256-h)/2,w,h);logo=await doc.embedPng(c.toDataURL('image/png'));
    }catch{}
    async function put(value,x,top,size=11,font=regular,color=ink){
      const s=String(value||'').replace(/[\r\n\t]/g,' ');
      if(!s)return;
      if(native(font,s)){page.drawText(s,{x,y:H-top-size,size,font,color});return;}
      // Preserve characters outside the standard PDF font encoding.
      const c=document.createElement('canvas');c.width=Math.ceil((width(s,font,size)+3)*3);c.height=Math.ceil(size*1.6*3);
      const ctx=c.getContext('2d');ctx.scale(3,3);ctx.font=fontCSS(font,size);ctx.textBaseline='top';
      ctx.fillStyle='rgb('+[color.red,color.green,color.blue].map(v=>Math.round(v*255)).join(',')+')';ctx.fillText(s,0,0);
      const image=await doc.embedPng(c.toDataURL('image/png'));
      page.drawImage(image,{x,y:H-top-c.height/3,width:c.width/3,height:c.height/3});
    }
    function wrap(value,font,size,maxWidth){
      const lines=[];
      for(const paragraph of String(value||'').trim().split(/\r?\n/)){
        let current='';
        for(const word of paragraph.split(/\s+/).filter(Boolean)){
          if(current&&width(current+' '+word,font,size)>maxWidth){lines.push(current);current='';}
          if(width(word,font,size)>maxWidth){
            for(const ch of word){if(current&&width(current+ch,font,size)>maxWidth){lines.push(current);current='';}current+=ch;}
          }else current=current?current+' '+word:word;
        }
        if(current)lines.push(current);
      }
      return lines;
    }
    const rule=(top,c=line)=>page.drawLine({start:{x:M,y:H-top},end:{x:W-M,y:H-top},thickness:.65,color:c});
    const license=root.querySelector('[data-invoice-license]')?.textContent;
    async function next(){
      page=doc.addPage([W,H]);y=74;
      page.drawRectangle({x:M,y:H-27,width:83,height:4,color:accent});
      page.drawRectangle({x:M+83,y:H-27,width:available-83,height:4,color:ink});
      if(logo){
        page.drawImage(logo,{x:M,y:H-60,width:28,height:28});
        page.drawImage(logo,{x:W-285,y:310,width:225,height:225,opacity:.048});
      }
      await put('FOX HEAT & AIR',M+(logo?35:0),37,14,bold);
      if(license)await put(license,M+(logo?35:0),55,9,regular,muted);
      await put(tag,W-M-width(tag,bold,10),40,10,bold,muted);
    }
    async function room(n){if(y+n>edge)await next();}
    async function paragraph(s,size=11,font=regular,color=ink){
      for(const str of wrap(s,font,size,available)){await room(size+6);await put(str,M,y,size,font,color);y+=size+4;}
    }
    async function table(el){
      const cells=[0,.48,.65,.81],headers=Array.from(el.querySelectorAll('thead th'),n=>n.textContent);
      async function head(){rule(y);y+=5;for(const [i,s] of headers.entries())await put(s.toUpperCase(),M+available*cells[i],y,8,bold,muted);y+=17;}
      await room(40);await head();
      for(const row of el.querySelectorAll('tbody tr')){
        const columns=Array.from(row.cells,(td,i)=>wrap(td.textContent,regular,10,available*((cells[i+1]??1)-cells[i])-8));
        const count=Math.max(1,...columns.map(c=>c.length));
        if(y+Math.min(count*14+8,90)>edge){await next();await head();}
        for(let j=0;j<count;j++){
          if(y+16>edge){await next();await head();}
          for(let i=0;i<columns.length;i++)if(columns[i][j])await put(columns[i][j],M+available*cells[i],y,10);
          y+=14;
        }
        y+=4;rule(y);y+=5;
      }
    }
    await next();await paragraph(name,29,bold);await paragraph(root.querySelector('.subtitle').textContent,10,regular,muted);y+=13;
    for(const el of root.querySelector('.document-body').children){
      if(el.matches('.meta')){
        for(const group of el.children){await room(40);await paragraph(group.querySelector('.label').textContent.toUpperCase(),8,bold,muted);await paragraph(group.querySelector('strong').textContent,12,bold);await paragraph(group.querySelector('p').textContent,10);y+=5;}
      }else if(el.matches('h2')){await room(43);y+=5;rule(y);y+=5;await paragraph(el.textContent,13,bold);}
      else if(el.matches('table'))await table(el);
      else if(el.matches('.row,.total')){await room(36);for(const n of el.children)await paragraph(n.textContent,el.matches('.total')&&n.matches('b')?20:11,n.matches('strong,b')?bold:regular,n.matches('small,.label')?muted:ink);y+=4;}
      else if(el.matches('.numbers')){for(const n of el.children)await paragraph(n.textContent,10);y+=3;}
      else if(el.matches('p,small'))await paragraph(el.textContent,10,regular,muted);
      else if(el.matches('.media-entry')){
        const img=el.querySelector('.evidence-photo');
        const photo=img?await doc.embedJpg(img.src):null;
        const scale=photo?Math.min(available/photo.width,185/photo.height):0;
        await room(photo?Math.ceil(photo.height*scale)+100:110);
        await paragraph(el.querySelector('figcaption strong').textContent,12,bold);
        await paragraph(el.querySelector('figcaption p').textContent,11);
        if(photo){
          const height=photo.height*scale;
          await room(height+40);page.drawImage(photo,{x:M,y:H-y-height,width:photo.width*scale,height});y+=height+6;
        }else{
          await room(32);const label='Open signed-in portal to play video';
          await put(label,M,y,11,bold,accent);
          const link=doc.context.register(doc.context.obj({Type:'Annot',Subtype:'Link',Rect:[M,H-y-14,M+width(label,bold,11),H-y+2],Border:[0,0,0],A:{S:'URI',URI:PDFLib.PDFString.of(portal)}}));
          page.node.addAnnot(link);y+=18;
        }
        await paragraph(el.querySelector('.media-credit').textContent,9,regular,muted);
        await paragraph(el.querySelector('.geo-stamp').textContent,9,regular,muted);y+=8;
      }
      else if(el.matches('svg.signature')){
        await room(62);
        const coords=el.querySelector('path')?.getAttribute('d')?.matchAll(/([ML])([\d.]+) ([\d.]+)/g)||[];
        let previous;
        for(const [,type,x,v] of coords){const pt={x:M+Number(x)*.20,y:H-y-Number(v)*.05};if(type==='L'&&previous)page.drawLine({start:previous,end:pt,thickness:1,color:ink});previous=pt;}
        y+=56;
      }
    }
    await room(105);y+=9;rule(y);y+=8;
    const size=78,count=qr.getModuleCount(),unit=size/(count+8);
    page.drawRectangle({x:M,y:H-y-size,width:size,height:size,color:rgb(1,1,1)});
    for(let r=0;r<count;r++)for(let c=0;c<count;c++){if(!qr.isDark(r,c))continue;let end=c+1;while(end<count&&qr.isDark(r,end))end++;
      page.drawRectangle({x:M+(c+4)*unit,y:H-y-(r+5)*unit,width:(end-c)*unit+.025,height:unit+.025,color:rgb(0,0,0)});c=end-1;}
    await put(root.querySelector('.qr b').textContent,M+90,y+18,12,bold);
    await put('www.okheatair.com  |  (918) 807-3829',M+90,y+39,10,regular,muted);
    const terms=root.querySelector('.invoice-terms');
    if(terms){
      const clauses=[...terms.querySelectorAll('p')].map(p=>p.textContent);
      y+=size+12;
      const height=32+clauses.reduce((n,s)=>n+wrap(s,regular,10,available).length*14+4,0);
      await room(height);rule(y);y+=7;
      await paragraph(terms.querySelector('h2').textContent,13,bold);
      for(const clause of clauses){await paragraph(clause,10);y+=4;}
    }
    const pages=doc.getPages();for(const [i,p] of pages.entries()){page=p;rule(H-34);await put('Fox Heat & Air  /  '+tag,M,H-29,8,regular,muted);await put((i+1)+' / '+pages.length,W-M-35,H-29,8,regular,muted);}
    return doc.save();
  }
  async function prepare(context){
    const bytes=await makePDF(context),{tag,name,portal}=context;
    const fileName='Fox-'+tag+'.pdf',file=new File([bytes],fileName,{type:'application/pdf'});
    const save=document.querySelector('#download-pdf'),email=document.querySelector('#email-pdf'),status=document.querySelector('#export-status');
    save.disabled=email.disabled=false;
    save.onclick=()=>download(file,fileName);
    email.onclick=async()=>{
      if(navigator.canShare?.({files:[file]})){
        try{status.textContent='Choose Mail in the share sheet to send the attached PDF.';await navigator.share({files:[file],title:'Fox Heat & Air - '+tag});return;}
        catch(err){if(err.name==='AbortError'){status.textContent='';return;}}
      }
      download(draft(bytes,tag,name,fileName,portal),'Fox-'+tag+'.eml');
      status.textContent='Open the downloaded email draft to send the attached PDF. Or ';
      const compose=document.createElement('a');
      compose.href='mailto:?subject='+encodeURIComponent('Fox Heat & Air - '+tag)+'&body='+encodeURIComponent('View '+name.toLowerCase()+' '+tag+' in the Fox portal: '+portal);
      compose.textContent='compose an email with the secure portal link';
      status.append(compose,'.');
    };
  }
  return {prepare};
})();
