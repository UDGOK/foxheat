'use strict';
const {randomUUID}=require('node:crypto');
const TABLE='fox_field_records',LOCK='__workspace_lock__';
function makeStore(db,{createTable=false,sharedRecords=false}={}){
  // Strapi owns its CMS schema. Fox operations stay in the existing public table.
  const table=sharedRecords?'public.'+TABLE:TABLE;
  const pg=db.client.dialect==='postgresql'||['pg','postgres','postgresql'].includes(db.client.config.client);
  const expr=k=>pg?"payload->>'"+k+"'":"json_extract(payload,'$."+k+"')";
  const query=(client=db)=>client(table).whereNot('record_key',LOCK).whereNotIn(client.raw(expr('kind')),['photoData','fieldreceipt']);
  const decode=v=>typeof v==='string'?JSON.parse(v):v;
  const payloads=list=>list.map(x=>decode(x.payload));
  const marked=(q,k,v)=>q.whereRaw(expr(k)+' = ?',[v]);
  const byIds=(client,ids)=>ids.length?query(client).select('payload').whereIn('record_key',[...new Set(ids)]):[];
  const newRow=(key,payload)=>({record_key:key,document_id:randomUUID().replaceAll('-','').slice(0,24),payload:JSON.stringify(payload),created_at:new Date(),updated_at:new Date()});
  async function open(){
    if(createTable&&!await db.schema.hasTable(TABLE)){
      // Provisioning can also run in parallel cold starts on Vercel.
      try{await db.schema.createTable(TABLE,t=>{t.increments('id');t.string('record_key').unique().notNullable();t.string('document_id');t.jsonb('payload').notNullable();t.timestamp('created_at');t.timestamp('updated_at');});}
      catch(err){if(!await db.schema.hasTable(TABLE))throw err;}
    }
    await db.raw('CREATE UNIQUE INDEX IF NOT EXISTS fox_record_identity ON '+table+' (record_key)');
    await db(table).insert(newRow(LOCK,{})).onConflict('record_key').ignore();
    for(const k of ['kind','email','client','tech','site','occurrence']){
      await db.raw('CREATE INDEX IF NOT EXISTS fox_lookup_'+k+' ON '+table+' (('+expr(k)+'))');
    }
  }
  async function selected(trx,scope){
    if(!scope)return payloads(await query(trx).select('payload'));
    if(scope.action==='work-media'){
      const base=payloads(await byIds(trx,[scope.actor,scope.job]));
      const allItems=scope.op==='list'||scope.op==='begin';
      const items=allItems?await marked(marked(query(trx),'kind','workMedia'),'job',scope.job).select('payload'):await byIds(trx,[scope.id]);
      const part=['read','part'].includes(scope.op)?await trx(table).where({record_key:scope.id+'-'+scope.index}).first('payload'):null;
      return [...base,...payloads(items),...payloads(part?[part]:[])];
    }
    if(scope.action==='delete-property'){
      const base=payloads(await byIds(trx,[scope.actor,scope.site]));
      const children=await marked(query(trx),'site',scope.site).select('payload');
      const receipt=await trx(table).where({record_key:scope.receipt}).first('payload');
      return [...base,...payloads(children),...payloads(receipt?[receipt]:[])];
    }
    if(scope.action==='pricing'){
      const pricing=require('./customer-pricing');
      const base=payloads(await byIds(trx,[scope.actor,pricing.settingsId,scope.bill,scope.job].filter(Boolean)));
      const bill=base.find(r=>r.kind==='bill'&&r.id===scope.bill);
      if(bill&&!base.some(r=>r.id===bill.job))base.push(...payloads(await byIds(trx,[bill.job])));
      const client=base.find(r=>r.kind==='job'&&r.id===(bill?.job||scope.job))?.client||scope.client;
      if(client)base.push(...payloads(await byIds(trx,[client,pricing.profileId(client)])));
      const receipt=await trx(table).where({record_key:scope.receipt}).first('payload');
      if(receipt)base.push(decode(receipt.payload));
      return [...new Map(base.map(r=>[r.id,r])).values()];
    }
    if(scope.action==='link-property-email'){
      const accounts=payloads(await marked(marked(query(trx),'kind','account'),'email',scope.emailKey).select('payload'));
      const base=payloads(await byIds(trx,[scope.actor,scope.source,...(scope.sources||[])].filter(Boolean)));
      const sites=accounts.length?payloads(await marked(marked(query(trx),'kind','site'),'client',accounts[0].id).select('payload')):[];
      const child=scope.source?await marked(query(trx),'site',scope.source).first('payload'):null;
      const previous=await trx(table).where({record_key:scope.receipt}).first('payload');
      return [...new Map([...accounts,...base,...sites,...payloads([child,previous].filter(Boolean))].map(r=>[r.id,r])).values()];
    }
    if(scope.action==='field'){
      const rows=await query(trx).whereIn(trx.raw(expr('kind')),['site','job','account','equipment','repair','offer','price','part','stockmove','agreement','inquiry','leadroute']).select('payload');
      if(scope.receipt){const receipt=await trx(table).where({record_key:scope.receipt}).first('payload');if(receipt)rows.push(receipt);}
      return payloads(rows);
    }
    if(scope.action==='agreements'){
      const agreements=payloads(await marked(query(trx),'kind','agreement').select('payload')).filter(a=>a.active);
      if(!agreements.length)return [];
      return [...agreements,...payloads(await query(trx).whereIn(trx.raw(expr('kind')),['site','job','account']).select('payload'))];
    }
    if(scope.action==='publicContact'){
      const q=marked(query(trx),'kind','inquiry').where(function(){
        this.where('record_key',scope.id).orWhere(function(){
          this.where('created_at','>=',scope.since).where(function(){
            this.whereRaw(expr('replyEmail')+' = ?',[scope.replyEmail]).orWhereRaw(expr('contactSource')+' = ?',[scope.contactSource]);
          });
        });
      });
      const routing=await marked(marked(query(trx),'kind','leadroute'),'topic',scope.topic||'').first('payload');
      const list=payloads(await q.select('payload'));
      if(routing){const rule=decode(routing.payload);const people=await byIds(trx,[rule.assignee]);if(people[0]?.active&&people[0].role!=='Client')list.push(rule);}
      return list;
    }
    if(scope.email)return payloads(await marked(query(trx),'email',scope.email).select('payload'));
    if(scope.only)return payloads(await byIds(trx,[scope.only]));
    const {actor,action,p={}}=scope;
    const ids=[actor,p.id,p.client,p.tech,p.job,p.site].filter(Boolean);
    const base=payloads(await byIds(trx,ids));
    const refs=base.flatMap(r=>[r.client,r.site,r.job]).filter(Boolean);
    const related=payloads(await byIds(trx,refs));
    let extra=[];
    if(action==='dispatch'&&p.tech)extra=payloads(await marked(marked(query(trx),'tech',p.tech),'day',p.day||'').select('payload'));
    if(action==='account')extra=payloads(await marked(query(trx),'kind','account').select('payload'));
    if(action==='generate'){
      const plans=payloads(await marked(query(trx),'kind','plan').whereRaw(expr('due')+' <= ?',[require('./domain').today()]).select('payload')).filter(r=>r.active);
      const sites=payloads(await byIds(trx,plans.map(p=>p.site)));
      const visits=plans.length?payloads(await query(trx).whereIn(trx.raw(expr('occurrence')),plans.map(p=>p.id+'/'+p.due)).select('payload')):[];
      extra=[...plans,...sites,...visits];
    }
    return [...new Map([...base,...related,...extra].map(x=>[x.id,x])).values()];
  }
  async function transaction(fn,scope){
    return db.transaction(async trx=>{
      await trx(table).where({record_key:LOCK}).update({updated_at:new Date()});
      const rows=await selected(trx,scope),before=new Map(rows.map(r=>[r.id,JSON.stringify(r)]));
      if(scope?.action==='work-media'&&scope.op==='begin'){
        const expired=rows.filter(r=>r.kind==='workMedia'&&!r.ready&&Date.parse(r.added)<Date.now()-86400000).map(r=>r.id);
        if(expired.length){await trx(table).whereIn('record_key',expired).orWhereIn(trx.raw(expr('upload')),expired).del();
          for(let i=rows.length-1;i>=0;i--)if(expired.includes(rows[i].id))rows.splice(i,1);}
      }
      const result=await fn(rows);
      if(scope?.action==='work-media'&&scope.op==='cancel'&&result.discard){
        await trx(table).where('record_key',scope.id).orWhereRaw(expr('upload')+' = ?',[scope.id]).del();
      }
      if(scope?.action==='delete-property'&&before.has(scope.site)&&!rows.some(r=>r.id===scope.site)){
        await marked(trx(table).where({record_key:scope.site}),'kind','site').del();
      }
      const counters={};
      for(const row of rows){
        if(before.get(row.id)===JSON.stringify(row))continue;
        if(before.has(row.id)){await trx(table).where({record_key:row.id}).update({payload:JSON.stringify(row),updated_at:new Date()});continue;}
        if(['job','bill'].includes(row.kind)){
          if(counters[row.kind]===undefined){
            const c=await marked(query(trx),'kind',row.kind).max({n:trx.raw('CAST('+expr('number')+' AS INTEGER)')}).first();
            counters[row.kind]=Number(c?.n||1000);
          }
          row.number=++counters[row.kind];
        }
        await trx(table).insert(newRow(row.id,row));
      }
      return result;
    });
  }
  async function snapshot(id){
    const a=payloads(await byIds(db,[id]))[0];if(!a?.active)return [];
    if(a.role==='Manager')return payloads(await query().select('payload').orderBy('id'));
    if(a.role==='Client'){
      const owned=payloads(await marked(query(),'client',id).select('payload').orderBy('id'));
      const people=payloads(await byIds(db,owned.filter(r=>r.kind==='job').map(r=>r.tech).filter(Boolean)));
      return [a,...owned,...people];
    }
    const jobs=payloads(await marked(query(),'tech',id).select('payload').orderBy('id'));
    const related=payloads(await byIds(db,jobs.flatMap(j=>[j.site,j.client]).filter(Boolean)));return [a,...jobs,...related];
  }
  async function lookup(field,value){const q=query();const row=await (field==='id'?q.where('record_key',value):marked(q,'email',value)).first('payload');return row?decode(row.payload):null;}
  const hasManager=async()=>!!await marked(marked(query(),'kind','account'),'role','Manager').first('record_key');
  async function fieldView(actorId){
    const [actor]=payloads(await byIds(db,[actorId]));
    if(!actor?.active)return [];
    if(actor.role==='Manager')return selected(db,{action:'field'});
    const tech=actor.role==='Technician',owned=key=>marked(query(),key,actorId);
    const jobs=payloads(await marked(owned(tech?'tech':'client'),'kind','job').select('payload'));
    const sites=tech?payloads(await byIds(db,jobs.map(j=>j.site))):payloads(await marked(owned('client'),'kind','site').select('payload'));
    const related=sites.length?payloads(await query().whereIn(db.raw(expr('site')),sites.map(s=>s.id))
      .whereIn(db.raw(expr('kind')),['equipment','repair','offer','agreement']).select('payload')):[];
    if(!tech)return [actor,...jobs,...sites,...related];
    const stock=payloads(await query().whereIn(db.raw(expr('kind')),['price','part','stockmove']).select('payload'));
    const leads=payloads(await marked(owned('assignee'),'kind','inquiry').select('payload'));
    const crew=await marked(query(),'kind','account').whereIn(db.raw(expr('role')),['Technician','Manager'])
      .select(db.raw('record_key AS id'),...['name','role','active'].map(k=>db.raw(expr(k)+' AS '+k)));
    return [actor,...jobs,...sites,...related,...stock,...leads,...crew.filter(c=>c.id!==actor.id).map(c=>({...c,kind:'account',active:c.active===true||c.active==='true'||c.active===1}))];
  }
  async function photo(id){const row=await db(table).where({record_key:id}).first('payload');const data=row&&decode(row.payload);return data?.kind==='photoData'?data.image:null;}
  return {open,transaction,snapshot,lookup,hasManager,fieldView,photo,readMedia:scope=>selected(db,scope)};
}
function strapiStore(strapi){
  const sharedRecords=process.env.FOX_RECORD_SCHEMA==='public';
  if(sharedRecords&&(!process.env.DATABASE_SCHEMA||process.env.DATABASE_SCHEMA==='public'))throw new Error('Choose a separate schema for Strapi CMS tables.');
  return makeStore(strapi.db.connection,{sharedRecords});
}
module.exports={strapiStore,makeStore};
