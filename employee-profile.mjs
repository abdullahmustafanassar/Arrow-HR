import {Buffer} from 'node:buffer';

export const photoLimit=153600, photoRequestLimit=207000;
export const profileFields=Object.freeze(['nameEn','nameAr','mobile','facebook','instagram','twitter','linkedin','bio']);
const sensitive=['mobile','facebook','instagram','twitter','linkedin','bio'];
const networks=Object.freeze({facebook:['facebook.com','www.facebook.com','m.facebook.com'],instagram:['instagram.com','www.instagram.com'],twitter:['twitter.com','www.twitter.com','x.com','www.x.com'],linkedin:['linkedin.com','www.linkedin.com']});
export function profileValue(key,v,txt,fail){
 if(v===null||v==='')return '';
 if(key==='mobile'){
  const s=txt(v,35),digits=s.replace(/[^\d]/g,'');
  if(!/^\+?[\d ()-]+$/.test(s)||digits.length<7||digits.length>15)fail('Enter a mobile number with 7–15 digits.');
  return (s.startsWith('+')?'+':'')+digits;
 }
 if(key==='bio'){
  if(typeof v!=='string'||v.trim().length>1500||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(v))fail('Bio must contain at most 1,500 characters.');
  return v.trim().replace(/\r\n?/g,'\n');
 }
 if(Object.hasOwn(networks,key)){
  let u;try{u=new URL(txt(v,350));}catch{fail('Enter a valid HTTPS social profile URL.');}
  if(u.protocol!=='https:'||u.port||u.username||u.password||!networks[key].includes(u.hostname)||u.pathname==='/'||u.pathname.length>260)
   fail('Enter a valid HTTPS URL on the selected social network.');
  if(/%(?:2e|2f|5c)|[\\]/i.test(u.pathname)||/^\/(?:l\.php|redirect|share|sharer|intent|login)(?:[/.]|$)/i.test(u.pathname))
   fail('Use a direct social profile URL.');
  const id=key==='facebook'&&u.pathname==='/profile.php'?u.searchParams.get('id'):null;
  if(key==='facebook'&&u.pathname==='/profile.php'&&!/^\d{3,24}$/.test(id??''))fail('Use a Facebook profile URL with a numeric profile ID.');
  return u.origin+u.pathname+(id?'?id='+id:'');
 }
 const s=txt(v,120);
 if(/[\u202a-\u202e\u2066-\u2069]/u.test(s))fail('Use a plain display name.');
 return s;
}

const pixels=(w,h)=>w>=1&&h>=1&&w<=1024&&h<=1024&&w*h<=1048576;
function png(b){
 if(b.length<49||!b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||b.toString('ascii',12,16)!=='IHDR'||b.readUInt32BE(8)!==13)return false;
 if(!pixels(b.readUInt32BE(16),b.readUInt32BE(20)))return false;
 let p=8,header=false,data=false;
 const allowed=new Set(['IHDR','PLTE','IDAT','IEND','tRNS','gAMA','sRGB','cHRM','pHYs','sBIT']);
 while(p+12<=b.length){
  const n=b.readUInt32BE(p),c=b.toString('ascii',p+4,p+8),end=p+12+n;
  if(end>b.length||!allowed.has(c))return false;
  if(c==='IHDR'){if(header)return false;header=true}
  if(c==='IDAT'&&n)data=true;
  if(c==='IEND')return !n&&end===b.length&&header&&data;
  p=end;
 }
 return false;
}
function jpeg(b){
 if(b.length<32||b.readUInt16BE(0)!==0xffd8||b.readUInt16BE(b.length-2)!==0xffd9)return false;
 let p=2,frame=false;
 while(p+4<=b.length){
  if(b[p++]!==255)return false;
  while(b[p]===255)p++;
  const marker=b[p++];if(p+2>b.length)return false;
  const n=b.readUInt16BE(p),e=p+n;if(n<2||e>=b.length)return false;
  if(marker===0xda){
    if(!frame||n<6||e>=b.length-2)return false;
    // Inside entropy-coded scan, accept escaped 0xff and restart markers only.
    for(let j=e;j<b.length-2;j++){
     if(b[j]!==255)continue;
     const code=b[++j];if(code!==0&&(code<0xd0||code>0xd7))return false;
    }
    return true;
  }
  if(marker===0xc0){
   if(frame||n<9||!pixels(b.readUInt16BE(p+5),b.readUInt16BE(p+3)))return false;frame=true;
  }else if(marker===0xe0){
   if(n!==16||b.toString('ascii',p+2,p+7)!=='JFIF\0'||b[p+14]!==0||b[p+15]!==0)return false;
  }else if(![0xdb,0xc4,0xdd].includes(marker))return false;
  p=e;
 }
 return false;
}
function webp(b){
 if(b.length<24||b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WEBP'||b.readUInt32LE(4)!==b.length-8)return false;
 let p=12,frame=false;
 while(p+8<=b.length){
  const c=b.toString('ascii',p,p+4),n=b.readUInt32LE(p+4),payload=p+8,end=payload+n+(n&1);
  if(end>b.length)return false;
  if(c==='VP8X'){
   if(p!==12||n!==10||b[payload]&~0x10||!pixels(1+b.readUIntLE(payload+4,3),1+b.readUIntLE(payload+7,3)))return false;
  }else if(c==='ALPH'){
   if(frame||n<1)return false;
  }else if(c==='VP8 '){
   if(frame||n<10||b[payload]&1||!b.subarray(payload+3,payload+6).equals(Buffer.from([157,1,42]))||!pixels(b.readUInt16LE(payload+6)&16383,b.readUInt16LE(payload+8)&16383))return false;frame=true;
  }else if(c==='VP8L'){
   if(frame||n<5||b[payload]!==47)return false;
   const flags=b.readUInt32LE(payload+1);
   if((flags>>>29)!==0||!pixels(1+(flags&16383),1+((flags>>>14)&16383)))return false;frame=true;
  }else return false;
  p=end;
 }
 return p===b.length&&frame;
}
// Chrome commonly includes an ICC colour profile. Drop it rather than storing
// any image metadata. The baseline JPEG validator rejects everything else.
function withoutJpegICC(b){
 if(b.length<2||b.readUInt16BE(0)!==0xffd8)return b;
 let p=2;const segments=[b.subarray(0,2)];
 while(p+4<=b.length&&b[p]===255){
  const marker=b[p+1],n=b.readUInt16BE(p+2),end=p+2+n;
  if(n<2||end>b.length)return b;
  if(marker===0xda){segments.push(b.subarray(p));return Buffer.concat(segments);}
  if(marker!==0xe2||b.toString('ascii',p+4,p+16)!=='ICC_PROFILE\0')segments.push(b.subarray(p,end));
  p=end;
 }
 return b;
}
function withoutWebpICC(b){
 if(b.length<24||b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WEBP'||b.readUInt32LE(4)!==b.length-8)return b;
 let p=12,removed=false;
 const header=Buffer.from(b.subarray(0,12)),segments=[header];
 while(p+8<=b.length){
  const kind=b.toString('ascii',p,p+4),n=b.readUInt32LE(p+4),end=p+8+n+(n&1);
  if(end>b.length)return b;
  if(kind==='ICCP'){removed=true;}
  else if(kind==='VP8X'&&n===10&&p===12){const x=Buffer.from(b.subarray(p,end));x[8]&=~0x20;segments.push(x);}
  else segments.push(b.subarray(p,end));
  p=end;
 }
 if(!removed||p!==b.length)return b;
 const out=Buffer.concat(segments);out.writeUInt32LE(out.length-8,4);return out;
}
const verify={'image/jpeg':jpeg,'image/png':png,'image/webp':webp};

export function makeEmployeeProfiles({all,one,run,fail,now}){
 function metadata(u,employeeIds=null){
  if(employeeIds&&!employeeIds.length)return new Map();
  const restricted=u.role!=='admin';
  let extra=restricted?' AND u.employee_id=?':'',scope=restricted?[u.employee_id??'']:[];
  if(employeeIds){extra+=' AND u.employee_id IN ('+employeeIds.map(()=>'?').join(',')+')';scope.push(...employeeIds);}
  const info=all("SELECT u.employee_id,u.role,a.disabled_at,u.id,u.email FROM users u LEFT JOIN account_disables a ON a.tenant=u.tenant AND a.user_id=u.id WHERE u.tenant=? AND u.employee_id IS NOT NULL"+extra,u.tenant,...scope);
  const ids=new Map(info.map(x=>[x.id,x]));
  const sessions=all('SELECT s.user,count(*) AS n FROM sessions s JOIN users u ON u.id=s.user WHERE u.tenant=? AND s.expires>?'+extra+' GROUP BY s.user',u.tenant,Date.now(),...scope);
  const devices=all("SELECT d.owner,d.status,count(*) AS n FROM devices d JOIN users u ON u.id=d.owner AND u.tenant=d.tenant WHERE u.tenant=? AND d.status IN ('approved','pending')"+extra+' GROUP BY d.owner,d.status',u.tenant,...scope);
  for(const r of sessions)if(ids.has(r.user))ids.get(r.user).sessionCount=r.n;
  for(const r of devices)if(ids.has(r.owner))ids.get(r.owner)[r.status+'DeviceCount']=r.n;
  return new Map(info.map(x=>[x.employee_id,x]));
 }
 function employee(u,row,visibleRecord,info){
  const p=visibleRecord.data;
  // Authentication details are never profile fields, even if a migrated JSON object contains them.
  for(const k of ['password','passwordHash','remember_token','access_token','device_token','rememberToken','accessToken','deviceToken'])delete p[k];
  if(u.role!=='admin'&&u.employee_id!==row.id){
   for(const k of sensitive)delete p[k];
   return visibleRecord;
  }
  const a=info.get(row.id);
  Object.assign(p,{hasAccount:!!a,accountRole:a?.role??null,accountEmail:a?.email??null,accountActive:a? !a.disabled_at:null,sessionCount:a?.sessionCount??0,approvedDeviceCount:a?.approvedDeviceCount??0,pendingDeviceCount:a?.pendingDeviceCount??0});
  return visibleRecord;
 }
 function accountToReset(u,id){
  const a=one('SELECT id,role FROM users WHERE tenant=? AND employee_id=?',u.tenant,id);
  if(!a)fail('This employee has no login account.',404);
  if(a.id===u.id||a.role==='admin')fail('Administrator passwords cannot be reset from employee records.',409);
  return a.id;
 }
 function putPhoto(u,r,d){
  const p=JSON.parse(r.data);
  if(d.remove===true){
   run('DELETE FROM employee_photos WHERE tenant=? AND employee_id=?',u.tenant,r.id);
   delete p.hasPhoto;delete p.photoUpdatedAt;
  }else{
   if(!Object.hasOwn(verify,d.mime)||typeof d.base64!=='string'||!d.base64||d.base64.length>photoLimit/3*4||d.base64.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(d.base64))fail('Resize the photo and upload a normalized JPEG, PNG or WebP image.',422);
   const raw=Buffer.from(d.base64,'base64');
   const b=d.mime==='image/jpeg'?withoutJpegICC(raw):d.mime==='image/webp'?withoutWebpICC(raw):raw;
   if(!b.length||b.length>photoLimit||raw.toString('base64')!==d.base64||!verify[d.mime](b))fail('Use a normalized JPEG, PNG or WebP photo up to 1024 × 1024 pixels.',422);
   run('INSERT INTO employee_photos(tenant,employee_id,mime,base64) VALUES(?,?,?,?) ON CONFLICT(tenant,employee_id) DO UPDATE SET mime=excluded.mime,base64=excluded.base64',u.tenant,r.id,d.mime,b.toString('base64'));
   p.hasPhoto=true;p.photoUpdatedAt=now();
  }
  return p;
 }
 return {metadata,employee,accountToReset,putPhoto};
}
