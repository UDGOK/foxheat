'use strict';
(function(){
  // Keep issued editions immutable. Older API versions store issue timestamps but no edition.
  const edition='OK-HVAC-2026-12-05';
  const effective=Date.parse('2026-12-05T15:42:00Z');
  const clauses=[
    ['Authorized work','This invoice covers the service and materials itemized for the listed property. The approved estimate, work order, maintenance agreement, and authorized changes define the scope and price. Additional repairs or replacement equipment require customer authorization.'],
    ['Payment','Pay the balance by the due date shown, subject to any payment schedule agreed to in writing. Diagnostic, after-hours, refrigerant, and disposal charges apply only as authorized. When paying or asking about a charge, reference the invoice number.'],
    ['Parts and workmanship','Equipment and replacement parts may carry a manufacturer’s warranty. Refer to the applicable warranty for coverage, registration, and exclusions. Any written Fox workmanship warranty applies according to its terms. For a service concern, call (918) 807-3829 with the invoice number and equipment location.'],
    ['Oklahoma customer rights','Applicable Oklahoma and federal law protect your warranty, cancellation, and other consumer rights. Keep this invoice with your service agreement and any cancellation notice provided at the time of sale.']
  ];
  const heading='Oklahoma service terms and conditions';
  function applies(b){
    if(b?.type!=='Invoice')return false;
    if(b.termsEdition!=null)return b.termsEdition===edition;
    return Date.parse(b.created)>=effective;
  }
  function html(b){
    if(!applies(b))return '';
    return '<section class="invoice-terms"><h2>'+heading+'</h2>'+clauses.map(([title,body])=>'<p><strong>'+title+'.</strong> '+body+'</p>').join('')+'</section>';
  }
  function licenseLabel(invoice){
    return applies(invoice)?'Oklahoma mechanical contractor license #048099':'';
  }
  const api={edition,html,applies,licenseLabel};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else window.FoxInvoiceTerms=api;
})();
