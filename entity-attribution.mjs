// Frozen server-side reporting metadata. Positive mixed-entity evidence can route leave to HR; never computes pay or broadens access.
export const attributionSchema=`
CREATE TABLE IF NOT EXISTS source_entity_attribution(
 tenant TEXT NOT NULL REFERENCES workspaces(id), module TEXT NOT NULL CHECK(module IN ('attendance','leave')),
 source_id TEXT NOT NULL, snapshot TEXT NOT NULL, PRIMARY KEY(tenant,module,source_id)
);
`;

export function sourceAttribution(tenant,employeeId,start,end,all){
 if(!employeeId)return {status:'unassigned'};
 const rows=all(`SELECT a.effective_from,a.effective_to,a.entity_id,e.name,e.code,e.country
 FROM employment_assignments a
 LEFT JOIN legal_entities e ON e.tenant=a.tenant AND e.id=a.entity_id
 WHERE a.tenant=? AND a.employee_id=? AND a.cancelled_at IS NULL
 AND a.effective_from<=? AND (a.effective_to IS NULL OR a.effective_to>=?)`,tenant,employeeId,end,start);
 if(!rows.length)return {status:'unassigned'};
 if(new Set(rows.map(r=>r.entity_id)).size>1)return {status:'mixed'};
 if(rows.length!==1)return {status:'unresolved'};
 const row=rows[0];
 if(!row.name||row.effective_from>start||(row.effective_to&&row.effective_to<end))return {status:'unresolved'};
 return {status:'attributed',entityId:row.entity_id,name:row.name,code:row.code,country:row.country};
}
export const reportableSource=module=>module==='attendance'||module==='leave';
export function displayAttribution(snapshot){
 if(!snapshot)return {status:'legacy'};
 const {attendanceReview,...attribution}=JSON.parse(snapshot);
 return attribution;
}

export function crossesEntityOnAttendance(tenant,employeeId,submittedDay,workDay,all,atDate=(tenant,employeeId,day)=>sourceAttribution(tenant,employeeId,day,day,all)){
 if(!employeeId||!workDay||workDay<=submittedDay)return false;
 const atSubmission=atDate(tenant,employeeId,submittedDay);
 const atWork=atDate(tenant,employeeId,workDay);
 return atSubmission.status==='attributed'&&atWork.status==='attributed'&&atSubmission.entityId!==atWork.entityId;
}

export function holdsAttendanceForHr(r,employeeForOwner,all,atDate){
 if(r.status!=='exception-requested'||!r.entity_attribution)return false;
 const review=JSON.parse(r.entity_attribution).attendanceReview;
 if(!review?.submittedDay)return false;
 return review.crossesEntity||crossesEntityOnAttendance(r.tenant,employeeForOwner(r.tenant,r.owner),review.submittedDay,JSON.parse(r.data).date,all,atDate);
}

export const holdsLeaveForHr=snapshot=>displayAttribution(snapshot).status==='mixed';
