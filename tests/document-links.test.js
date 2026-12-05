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

test('invoice terms follow the issued edition and preserve earlier invoices',()=>{
 const terms=require('../portal/public/invoice-terms');
 const {add}=require('../lib/domain'),rows=[];
 const fresh=add(rows,'bill',{type:'Invoice'}),estimate=add(rows,'bill',{type:'Estimate'});
 assert.equal(fresh.termsEdition,terms.edition);
 assert.ok(terms.html(fresh).includes('Oklahoma customer rights'));
 assert.equal(terms.html(estimate),'');
 assert.equal(terms.html({type:'Invoice',created:'2026-12-04T18:00:00Z',due:'2027-01-01'}),'');
 assert.equal(terms.html({type:'Invoice'}),'');
 assert.equal(terms.html({type:'Invoice',created:fresh.created,termsEdition:'unknown'}),'');
 assert.ok(terms.applies({type:'Invoice',created:'2027-01-01T00:00:00Z'}));
});
