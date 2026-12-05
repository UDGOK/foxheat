const UID = 'api::field-record.field-record';
const LOCK = '__workspace_lock__';
function strapiStore(strapi) {
  const records = strapi.db.query(UID);
  return {
    async open() {
      if (await records.findOne({where:{recordKey:LOCK}})) return;
      try { await records.create({data:{recordKey:LOCK,documentId:crypto.randomUUID().replaceAll('-',''),payload:{}}}); }
      catch (err) { if (!await records.findOne({where:{recordKey:LOCK}})) throw err; }
    },
    async transaction(fn) {
      return strapi.db.transaction(async ({trx}) => {
        // The first write acquires a row lock on PostgreSQL and a write lock on SQLite.
        await trx('fox_field_records').where({record_key:LOCK}).update({updated_at:new Date()});
        const found = await records.findMany({where:{recordKey:{$ne:LOCK}}});
        const before = new Map(found.map(r=>[r.recordKey,JSON.stringify(r.payload)]));
        const rows=found.map(r=>r.payload);
        const result=await fn(rows);
        for(const row of rows) {
          if(before.get(row.id)===JSON.stringify(row))continue;
          if(before.has(row.id))await records.update({where:{recordKey:row.id},data:{payload:row}});
          else await records.create({data:{recordKey:row.id,documentId:crypto.randomUUID().replaceAll('-',''),payload:row}});
        }
        return result;
      });
    }
  };
}
module.exports={strapiStore};

