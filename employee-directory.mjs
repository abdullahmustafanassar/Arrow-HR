import {Buffer} from 'node:buffer';

export const employeeDirectorySchema=`
CREATE INDEX IF NOT EXISTS employee_directory_name ON records(tenant,title COLLATE NOCASE,id) WHERE module='employees' AND status!='archived';
CREATE INDEX IF NOT EXISTS employee_directory_status ON records(tenant,status,title COLLATE NOCASE,id) WHERE module='employees' AND status!='archived';
CREATE INDEX IF NOT EXISTS employee_directory_manager ON records(tenant,json_extract(data,'$.managerId'),title COLLATE NOCASE,id) WHERE module='employees' AND status!='archived';
`;
const keys=['nameEn','nameAr','email','position','department'];
export function makeEmployeeDirectory({all,fail,sign,equal,map,profiles}){
 const cursorSignature=(u,filter,raw)=>sign(JSON.stringify(['employee-directory-v1',u.tenant,u.id,u.role,filter,raw]));
 return function list(u,search){
  const q=(search.get('q')??'').trim().normalize('NFKC'),status=search.get('status')||'all',size=search.get('limit')??'25',limit=Number(size);
  if(q.length>120||/[\u0000-\u001f\u007f]/u.test(q)||!['all','active','inactive'].includes(status)||!/^\d{1,2}$/.test(size)||limit<1||limit>50)fail('Invalid directory filters.');
  const where=["r.tenant=?","r.module='employees'","r.status!='archived'"],params=[u.tenant];
  if(u.role==='manager'){where.push("(r.id=? OR json_extract(r.data,'$.managerId')=?)");params.push(u.employee_id??'',u.id);}
  else if(u.role!=='admin'){where.push('r.id=?');params.push(u.employee_id??'');}
  if(status!=='all'){where.push('r.status=?');params.push(status);}
  if(q){
   const match='%'+q.replaceAll('!','!!').replaceAll('%','!%').replaceAll('_','!_')+'%';
   where.push("(r.title LIKE ? ESCAPE '!' OR "+keys.map(k=>"json_extract(r.data,'$."+k+"') LIKE ? ESCAPE '!'").join(' OR ')+')');
   params.push(...Array(keys.length+1).fill(match));
  }
  const cursor=search.get('cursor');
  if(cursor){
   if(cursor.length>2048||!/^[\w-]+\.[a-f0-9]{64}$/.test(cursor))fail('Invalid employee page cursor.');
   const [raw,sig]=cursor.split('.');
   if(!equal(sig,cursorSignature(u,[q,status],raw)))fail('Invalid employee page cursor.');
   let key;try{key=JSON.parse(Buffer.from(raw,'base64url').toString('utf8'));}catch{fail('Invalid employee page cursor.');}
   if(!Array.isArray(key)||key.length!==2||key.some(x=>typeof x!=='string'))fail('Invalid employee page cursor.');
   where.push('(r.title COLLATE NOCASE,r.id)>(?,?)');
   params.push(key[0],key[1]);
  }
  const found=all('SELECT r.* FROM records r WHERE '+where.join(' AND ')+' ORDER BY r.title COLLATE NOCASE,r.id LIMIT ?',...params,limit+1);
  const rows=found.slice(0,limit),last=rows.at(-1);
  const next=found.length>limit?Buffer.from(JSON.stringify([last.title,last.id])).toString('base64url'):null;
  const meta=profiles.metadata(u,rows.map(r=>r.id));
  return {items:rows.map(r=>profiles.employee(u,r,map(r),meta)),nextCursor:next?next+'.'+cursorSignature(u,[q,status],next):null};
 };
}
