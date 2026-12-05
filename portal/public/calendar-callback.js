(async function(){
  const query=new URLSearchParams(location.search);
  history.replaceState(null,'',location.pathname);
  const message=document.getElementById('result');
  if (query.has('error') || !query.get('code') || !query.get('state')) {
    message.textContent='Google Calendar was not connected. Return to Schedule to try again.';
    return;
  }
  try {
    const response=await fetch('/api/fox/calendar/finish',{method:'POST',credentials:'same-origin',
      headers:{'Content-Type':'application/json','X-Fox-Portal':'service-desk'},
      body:JSON.stringify({code:query.get('code'),state:query.get('state')})});
    const result=await response.json();
    if (!response.ok) throw new Error(result.error || 'Google Calendar could not connect.');
    location.replace('/desk.html?entry=owner&calendar=1');
  } catch (err) { message.textContent=err.message; }
})();
