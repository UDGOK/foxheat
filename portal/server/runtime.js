let ready;
async function start(){
  const knex=require('knex');
  const {createService}=require('../../lib/service');
  const {makeStore}=require('../../lib/store');
  if(!process.env.DATABASE_URL)throw new Error('Configure the Fox PostgreSQL connection.');
  const db=knex({client:'pg',connection:process.env.DATABASE_URL,pool:{min:0,max:2,idleTimeoutMillis:15000},acquireConnectionTimeout:15000});
  const service=createService(makeStore(db,{createTable:true}),process.env);
  try{await service.init();return service;}catch(err){await db.destroy();throw err;}
}
module.exports=()=>{if(!ready)ready=start().catch(err=>{ready=undefined;throw err;});return ready;};

