// Private internal training. No files or external accreditation.
export const learningSchema = `
CREATE TABLE IF NOT EXISTS learning_assignments(
 tenant TEXT NOT NULL REFERENCES workspaces(id), id TEXT NOT NULL, course_id TEXT NOT NULL,
 learner_id TEXT NOT NULL REFERENCES users(id), learner_name TEXT NOT NULL,
 course_title TEXT NOT NULL, instructions TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('assigned','opened','submitted','completed')),
 evidence TEXT, assigned_at TEXT NOT NULL, opened_at TEXT, submitted_at TEXT, completed_at TEXT,
 PRIMARY KEY(tenant,id), UNIQUE(tenant,course_id,learner_id)
);
CREATE INDEX IF NOT EXISTS learning_page ON learning_assignments(tenant,assigned_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS learning_learner_page ON learning_assignments(tenant,learner_id,assigned_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS learning_learner ON learning_assignments(tenant,learner_id,status,assigned_at);
CREATE INDEX IF NOT EXISTS learning_workspace ON learning_assignments(tenant,status,assigned_at);
`;

const actions = new Set(['assign-course','open-course','submit-course','verify-course']);
export const isLearningAction = action => actions.has(action);

export function makeLearning({all,one,run,fail,txt,id,now,find}) {
 function list(u,page=1){
  if(!Number.isSafeInteger(page)||page<1||page>40)fail('Invalid page.',400);
  const isAdmin=u.role==='admin';
  const scope=isAdmin?'tenant=?':'tenant=? AND learner_id=?';
  const args=isAdmin?[u.tenant]:[u.tenant,u.id];
  const select='SELECT * FROM learning_assignments WHERE '+scope;
  const rows=all(select+' ORDER BY assigned_at DESC,id DESC LIMIT 26 OFFSET ?',...args,(page-1)*25);
  return {page,more:rows.length>25,items:rows.slice(0,25).map(r=>({
   id:r.id,title:r.course_title,status:r.status,...(isAdmin||r.status!=='assigned'?{instructions:r.instructions}:{}),evidence:r.evidence,
   own:r.learner_id===u.id,...(isAdmin?{learner:r.learner_name}:{}),
   assignedAt:r.assigned_at,openedAt:r.opened_at,submittedAt:r.submitted_at,completedAt:r.completed_at,
  }))};
 }
 function eligible(u,employeeId) {
  const rows=all(`SELECT u.id,u.name FROM users u
   JOIN records r ON r.tenant=u.tenant AND r.module='employees' AND r.id=u.employee_id AND r.status='active'
   WHERE u.tenant=? AND u.employee_id=? AND u.role IN ('employee','manager')
   AND NOT EXISTS (SELECT 1 FROM account_disables a WHERE a.tenant=u.tenant AND a.user_id=u.id)
   ORDER BY u.id LIMIT 2`,u.tenant,employeeId);
  return rows.length===1?rows[0]:null;
 }
 function act(u,a,d) {
  if(a==='assign-course'){
   if(u.role!=='admin')fail('Only a workspace administrator can assign courses.',403);
   const course=find(u,'academy',d.courseId);
   const instructions=JSON.parse(course.data).notes||'';
   if(course.status!=='active'||!instructions)fail('Activate the course and give it instructions before assigning.',409);
   const learner=eligible(u,txt(d.employeeId,64));
   if(!learner)fail('No active learner account was found.',404);
   if(one('SELECT 1 FROM learning_assignments WHERE tenant=? AND course_id=? AND learner_id=?',u.tenant,course.id,learner.id))fail('This course was already assigned to this learner.',409);
   const workspaceTotal=one("SELECT COUNT(*) AS n FROM learning_assignments WHERE tenant=?",u.tenant).n;
   if(workspaceTotal>=1000)fail('This workspace has reached its training history limit.',409);
   const reserved=one("UPDATE config SET v=CAST(CAST(v AS INTEGER)+1 AS TEXT) WHERE k='learning-ever-assigned' AND CAST(v AS INTEGER)<50000 RETURNING v");
   if(!reserved){
    const initial=one("INSERT OR IGNORE INTO config(k,v) VALUES('learning-ever-assigned','1') RETURNING v");
    if(!initial)fail('This pilot has reached its training history limit.',409);
   }
   const workspaceOpen=one("SELECT COUNT(*) AS n FROM learning_assignments WHERE tenant=? AND status!='completed'",u.tenant).n;
   const learnerOpen=one("SELECT COUNT(*) AS n FROM learning_assignments WHERE tenant=? AND learner_id=? AND status!='completed'",u.tenant,learner.id).n;
   if(workspaceOpen>=200||learnerOpen>=50)fail('Complete an open assignment before adding another in this pilot.',409);
   const x=id();
   run("INSERT INTO learning_assignments(tenant,id,course_id,learner_id,learner_name,course_title,instructions,status,assigned_at) VALUES(?,?,?,?,?,?,?,'assigned',?)",u.tenant,x,course.id,learner.id,learner.name,course.title,instructions,now());
   return x;
  }
  if(!isLearningAction(a))fail('Unknown training action.',404);
  if(a==='verify-course'&&u.role!=='admin')fail('Only a workspace administrator can verify completion.',403);
  const x=txt(d.id,64);
  const r=one('SELECT * FROM learning_assignments WHERE tenant=? AND id=?',u.tenant,x);
  if(!r||(a!=='verify-course'&&r.learner_id!==u.id))fail('Course assignment not found.',404);
  if(a==='verify-course'&&r.learner_id===u.id)fail('You cannot verify your own evidence.',403);
  if(a==='open-course'&&r.status==='assigned'){
   run("UPDATE learning_assignments SET status='opened',opened_at=? WHERE tenant=? AND id=?",now(),u.tenant,x);
  }else if(a==='submit-course'&&r.status==='opened'){
   const evidence=txt(typeof d.evidence==='string'?d.evidence.replace(/\r\n?/g,'\n').replace(/\n/g,' '):d.evidence,600);
   run("UPDATE learning_assignments SET status='submitted',evidence=?,submitted_at=? WHERE tenant=? AND id=?",evidence,now(),u.tenant,x);
  }else if(a==='verify-course'&&r.status==='submitted'){
   run("UPDATE learning_assignments SET status='completed',completed_at=? WHERE tenant=? AND id=?",now(),u.tenant,x);
  }else fail('This course action is not available in the current state.',409);
  return x;
 }
 return {list,act};
}
