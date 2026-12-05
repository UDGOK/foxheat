'use strict';
// Loaded explicitly by the disposable CI process. The running application never imports this file.
const fs=require('node:fs');
const original=global.fetch;
global.fetch=async (url,...args)=>{
  if(String(url)!=='https://api.resend.com/emails')return original(url,...args);
  const message=JSON.parse(args[0].body);
  fs.writeFileSync(process.env.FOX_TEST_INBOX,JSON.stringify({to:message.to[0],code:message.text.match(/code is (\d{6})/)[1]}),{mode:0o600});
  return Response.json({id:'isolated-ci-mail'});
};

