let ready;
async function start(){
  const knex=require('knex');
  const {createService}=require('../../lib/service');
  const {makeStore}=require('../../lib/store');
  const external=Boolean(process.env.STRAPI_URL);
  const connection=external?(process.env.FOX_RECORD_DATABASE_URL||process.env.DATABASE_URL):process.env.DATABASE_URL;
  if(!connection)throw new Error('Configure the Fox PostgreSQL connection.');
  const db=knex({client:'pg',connection,pool:{min:0,max:2,idleTimeoutMillis:15000},acquireConnectionTimeout:15000});
  const store=makeStore(db,{createTable:!external,sharedRecords:external});
  const service=createService(store,process.env);
  try{
    if(external){
      if(!await store.hasManager())throw new Error('The Fox records database has no manager accounts.');
    }else await service.init();
    return service;
  }catch(err){await db.destroy();throw err;}
}
module.exports=()=>{if(!ready)ready=start().catch(err=>{ready=undefined;throw err;});return ready;};

