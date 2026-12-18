const tz='Africa/Cairo', dayMs=86400000;
const cairo=new Intl.DateTimeFormat('en-GB',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const offset=new Intl.DateTimeFormat('en',{timeZone:tz,timeZoneName:'shortOffset'});
const nextDay=(date,n=1)=>new Date(Date.parse(date)+n*dayMs).toISOString().slice(0,10);
const wallStamp=stamp=>{
 const p=Object.fromEntries(cairo.formatToParts(stamp).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute;
};
const timePattern=/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
export function cairoInstant(date,time,fail){
 if(typeof time!=='string'||!timePattern.test(time))fail('Use a valid Cairo time.');
 const wall=date+'T'+time, plain=Date.parse(wall+'Z'), offsets=new Set();
 for(const sample of [plain-36*3600000,plain,plain+36*3600000]){
  const raw=offset.formatToParts(sample).find(p=>p.type==='timeZoneName').value;
  const m=/^GMT([+-])(\d{1,2})(?::(\d\d))?$/.exec(raw);
  if(raw==='GMT')offsets.add(0);
  else if(m)offsets.add((m[1]==='+'?1:-1)*(60*Number(m[2])+Number(m[3]||0))*60000);
 }
 const matches=[...offsets].map(ms=>plain-ms).filter(ms=>wallStamp(ms)===wall);
 if(matches.length!==1)fail('This Cairo time is skipped or repeated by a clock change. Choose another time.',422);
 return matches[0];
}
export const shiftSchema=`
CREATE TABLE IF NOT EXISTS shift_assignments(
 tenant TEXT NOT NULL REFERENCES workspaces(id), id TEXT NOT NULL, employee_id TEXT NOT NULL,
 starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL, start_date TEXT NOT NULL, last_day TEXT NOT NULL,
 start_time TEXT NOT NULL, end_time TEXT NOT NULL, overnight INTEGER NOT NULL,
 cancelled_at TEXT, PRIMARY KEY(tenant,id), CHECK(starts_at<ends_at));
CREATE INDEX IF NOT EXISTS shift_window ON shift_assignments(tenant,start_date,starts_at,id);
CREATE INDEX IF NOT EXISTS shift_employee_active ON shift_assignments(tenant,employee_id,starts_at,ends_at) WHERE cancelled_at IS NULL;
CREATE INDEX IF NOT EXISTS shift_leave_active ON shift_assignments(tenant,employee_id,start_date,last_day) WHERE cancelled_at IS NULL;
`;
export function makeShiftSchedule({all,one,run,access,dt,txt,fail,id,now,localDay,sign,equal}){
 const out=(r,canManage,stamp)=>({id:r.id,employeeId:r.employee_id,employee:r.employee, date:r.start_date,
  startTime:r.start_time,endTime:r.end_time,overnight:!!r.overnight,cancelled:!!r.cancelled_at,
  canCancel:canManage&&!r.cancelled_at&&r.starts_at>stamp});
 const keySig=(u,start,end,raw)=>sign(JSON.stringify(['shift-window-overlap-v2',u.tenant,u.id,u.role,start,end,raw]));
 function list(u,settings,query){
  const stamp=Date.parse(now()),today=localDay(tz,stamp);
  const start=dt(query.get('start')??today),end=dt(query.get('end')??nextDay(start,6));
  if(end<start||Date.parse(end)-Date.parse(start)>30*dayMs)fail('Choose a date range of one to 31 days.');
  // A shift spans at most one local midnight. Keep the indexed start-date scan bounded.
  const f=["s.tenant=?","s.start_date BETWEEN ? AND ?","s.last_day>=?"], p=[u.tenant,nextDay(start,-1),end,start];
  if(u.role==='manager'){f.push("(s.employee_id=? OR (e.status='active' AND json_extract(e.data,'$.managerId')=?))");p.push(u.employee_id??'',u.id);}
  else if(u.role!=='admin'){f.push('s.employee_id=?');p.push(u.employee_id??'');}
  const cursor=query.get('cursor');
  if(cursor!==null){
   const m=/^(\d{4}-\d\d-\d\d:\d{1,15}:[a-f0-9-]{36})\.([a-f0-9]{64})$/.exec(cursor);
   if(!m||!equal(m[2],keySig(u,start,end,m[1])))fail('Invalid shift page cursor.');
   const [day,starts,id]=m[1].split(':');
   f.push('(s.start_date,s.starts_at,s.id)>(?,?,?)');p.push(day,Number(starts),id);
  }
  const rows=all(`SELECT s.*,e.title AS employee FROM shift_assignments s JOIN records e
   ON e.tenant=s.tenant AND e.module='employees' AND e.id=s.employee_id
   WHERE ${f.join(' AND ')} ORDER BY s.start_date,s.starts_at,s.id LIMIT 26`,...p);
  const last=rows[24],key=rows.length>25?last.start_date+':'+last.starts_at+':'+last.id:null;
  const canManage=u.role==='admin'&&Date.parse(settings.trial_ends)>stamp;
  return {start,end,timezone:tz,canAssign:canManage&&JSON.parse(settings.settings).timezone===tz,
   items:rows.slice(0,25).map(r=>out(r,canManage,stamp)),nextCursor:key?key+'.'+keySig(u,start,end,key):null};
 }
 function act(u,w,d){
  access(u,'admin');
  const at=now(),stamp=Date.parse(at);
  if(Date.parse(w.trial_ends)<=stamp)fail('Trial ended. Workspace is read-only.',402);
  if(d.action==='cancel'){
   const r=one('SELECT * FROM shift_assignments WHERE tenant=? AND id=?',u.tenant,txt(d.id,64));
   if(!r)fail('Shift not found.',404);
   if(r.cancelled_at||r.starts_at<=stamp)fail('Only upcoming, scheduled shifts can be cancelled.',409);
   run('UPDATE shift_assignments SET cancelled_at=? WHERE tenant=? AND id=?',at,u.tenant,r.id);return r.id;
  }
  if(d.action!=='assign')fail('Unsupported shift action.');
  if(JSON.parse(w.settings).timezone!==tz)fail('This pilot schedules new shifts only in Africa/Cairo.',422);
  const employee=one("SELECT id FROM records WHERE tenant=? AND module='employees' AND id=? AND status='active'",u.tenant,txt(d.employeeId,64));
  if(!employee)fail('Active employee not found.',404);
  const date=dt(d.date), today=localDay(tz,stamp);
  if(date<today||date>nextDay(today,90))fail('Schedule shifts up to 90 days ahead.',422);
  if(typeof d.overnight!=='boolean')fail('Choose whether the shift ends the following day.');
  const starts=cairoInstant(date,d.startTime,fail), endDate=d.overnight?nextDay(date):date, ends=cairoInstant(endDate,d.endTime,fail);
  if(starts<=stamp||ends<=starts||ends-starts>16*3600000)fail('Choose a future shift lasting more than zero and at most 16 hours.',422);
  const last=localDay(tz,ends-1);
  if(one(`SELECT 1 FROM shift_assignments WHERE tenant=? AND employee_id=? AND cancelled_at IS NULL
    AND starts_at<? AND ends_at>?`,u.tenant,employee.id,ends,starts))fail('This employee already has an overlapping shift.',409);
  if(one(`SELECT 1 FROM records r JOIN users a ON a.tenant=r.tenant AND a.id=r.owner
    WHERE r.tenant=? AND a.employee_id=? AND r.module='leave' AND r.status='approved'
    AND json_extract(r.data,'$.start')<=? AND json_extract(r.data,'$.end')>=? LIMIT 1`,u.tenant,employee.id,last,date))fail('This shift overlaps approved leave.',409);
  const x=id();
  run('INSERT INTO shift_assignments VALUES(?,?,?,?,?,?,?,?,?,?,NULL)',u.tenant,x,employee.id,starts,ends,date,last,d.startTime,d.endTime,Number(d.overnight));
  return x;
 }
 function checkLeaveApproval(u,owner,start,end){
  const employee=one('SELECT employee_id FROM users WHERE tenant=? AND id=?',u.tenant,owner);
  if(!employee?.employee_id)return;
  if(one(`SELECT 1 FROM shift_assignments WHERE tenant=? AND employee_id=? AND cancelled_at IS NULL
    AND start_date<=? AND last_day>=? AND ends_at>? LIMIT 1`,u.tenant,employee.employee_id,end,start,Date.parse(now())))fail('Leave overlaps a scheduled shift. Ask a workspace administrator to resolve the shift first.',409);
 }
 return {list,act,checkLeaveApproval};
}
