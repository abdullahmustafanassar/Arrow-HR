const dayMs=86400000;
const columns=['date','checkIns','completed','workedMinutes','approvedLeaveStarts'];
export const analyticsSchema=`
CREATE INDEX IF NOT EXISTS attendance_analytics_window ON records(tenant,json_extract(data,'$.date')) WHERE module='attendance' AND status IN ('checked-in','complete');
CREATE INDEX IF NOT EXISTS leave_analytics_window ON records(tenant,json_extract(data,'$.start')) WHERE module='leave' AND status='approved';
`;
export function workforceAnalytics({u,query,dt,all,one,today,fail}){
 if(!u)fail('Sign in to continue.',401);
 if(u.role!=='admin')fail('Only workspace administrators can view workforce analytics.',403);
 const start=dt(query.get('start')??new Date(Date.parse(today)-6*dayMs).toISOString().slice(0,10));
 const end=dt(query.get('end')??today);
 const length=(Date.parse(end)-Date.parse(start))/dayMs+1;
 if(length<1||length>31)fail('Choose a window of one to 31 days.');
 const format=query.get('format')??'json';
 if(!['json','csv'].includes(format))fail('Choose JSON or CSV.');
 const attendance=all(`SELECT json_extract(data,'$.date') AS day,count(*) AS checkIns,
  SUM(status='complete') AS completed,
  coalesce(SUM(CASE WHEN status='complete' AND json_type(data,'$.workedMinutes')='integer'
    AND json_extract(data,'$.workedMinutes')>=0 THEN json_extract(data,'$.workedMinutes') END),0) AS workedMinutes
  FROM records WHERE tenant=? AND module='attendance' AND status IN ('checked-in','complete')
  AND json_extract(data,'$.date') BETWEEN ? AND ? GROUP BY day`,u.tenant,start,end);
 const leave=all(`SELECT json_extract(data,'$.start') AS day,count(*) AS n FROM records
  WHERE tenant=? AND module='leave' AND status='approved' AND json_extract(data,'$.start') BETWEEN ? AND ? GROUP BY day`,u.tenant,start,end);
 const byDay=new Map(attendance.map(r=>[r.day,r])), approvals=new Map(leave.map(r=>[r.day,r.n]));
 const days=Array.from({length},(_,i)=>{
  const date=new Date(Date.parse(start)+i*dayMs).toISOString().slice(0,10), a=byDay.get(date);
  return {date,checkIns:a?.checkIns??0,completed:a?.completed??0,workedMinutes:a?.workedMinutes??0,approvedLeaveStarts:approvals.get(date)??0};
 });
 const activeHeadcount=one("SELECT count(*) AS n FROM records WHERE tenant=? AND module='employees' AND status='active'",u.tenant).n;
 return format==='csv'?{csv:[columns.join(','),...days.map(r=>columns.map(c=>r[c]).join(','))].join('\r\n')}:{start,end,activeHeadcount,days};
}
