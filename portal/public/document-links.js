'use strict';
(function(){
  const kinds=new Set(['invoice','estimate','work-order','closeout','quote','agreement','plan','statement']);
  const idOK=id=>typeof id==='string'&&/^[a-z0-9_-]{1,120}$/i.test(id);
  function key(kind,id){return kinds.has(kind)&&idOK(id)?kind+'/'+id:null;}
  function parse(hash){
    const found=/^#doc\/([^/]+)\/([^/]+)$/.exec(hash);
    return found&&key(found[1],found[2])?{kind:found[1],id:found[2]}:null;
  }
  function path(page,kind,id){const k=key(kind,id);return k?'/'+page+'.html#doc/'+k:null;}
  const portal=(kind,id)=>path('desk',kind,id);
  const view=(kind,id)=>path('document',kind,id);
  function link(kind,id,label='View / print document'){
    const url=view(kind,id);
    return url?'<a class="button document-link" href="'+url+'">'+label+'</a>':'';
  }
  const api={parse,portal,view,link};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else window.FoxDocuments=api;
})();
