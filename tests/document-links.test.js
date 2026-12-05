const test=require('node:test');
const assert=require('node:assert/strict');
const doc=require('../portal/public/document-links');
test('all printable record types retain their exact destination through sign-in',()=>{
 for(const kind of ['invoice','estimate','work-order','agreement','plan','quote']){
   const id='ee5241e7-ddbf-4c79-8892-e760a109389e';
   const entry=new URL(doc.portal(kind,id),'https://www.okheatair.com');
   assert.equal(entry.pathname,'/desk.html');assert.equal(entry.search,'');
   assert.deepEqual(doc.parse(entry.hash),{kind,id});assert.equal(doc.view(kind,id),'/document.html'+entry.hash);
 }
});
test('document routing accepts only known local types and safe record identifiers',()=>{
 for(const hash of ['#doc/invoice/../../abc','#doc/pay/x','#doc/invoice/a?x=y','#doc//x','#doc/invoice/%2F','https://evil.invalid/'])assert.equal(doc.parse(hash),null);
 assert.equal(doc.link('unknown','123'),'');assert.equal(doc.view('invoice','a"b'),null);
});
