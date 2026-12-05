const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
process.chdir(path.join(__dirname,'..'));
const email=process.argv[2];
if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {console.error('Usage: node scripts/setup.js your-manager@example.com');process.exit(1);}
const key=()=>crypto.randomBytes(32).toString('hex'), password=crypto.randomBytes(18).toString('base64url');
const vars={APP_KEYS:[key(),key(),key(),key()].join(','),ADMIN_JWT_SECRET:key(),API_TOKEN_SALT:key(),TRANSFER_TOKEN_SALT:key(),ENCRYPTION_KEY:key(),FOX_SESSION_SECRET:key(),FOX_MANAGER_EMAIL:email,FOX_MANAGER_PASSWORD:password,FOX_MANAGER_NAME:'Fox dispatch',DATABASE_CLIENT:'sqlite'};
fs.writeFileSync('.env',Object.entries(vars).map(([k,v])=>k+'='+v).join('\n')+'\n',{flag:'wx',mode:0o600});
fs.mkdirSync('.tmp',{recursive:true});
console.log('Local configuration created. Your initial manager password is '+password+'\nKeep this password private. Change it under Account after signing in.');

