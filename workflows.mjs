export function interviewInstant(date,time,timezone,fail){
 if(typeof time!=='string'||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))fail('Use a valid interview time.',422);
 if(typeof timezone!=='string'||timezone.length>70||!/^(?:UTC|[A-Za-z_]+(?:\/[A-Za-z_+-]+[0-9]*)+)$/.test(timezone))fail('Use a valid time zone such as Africa/Cairo.',422);
 let wall,offset;
 try{
  wall=new Intl.DateTimeFormat('en-GB',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  offset=new Intl.DateTimeFormat('en',{timeZone:timezone,timeZoneName:'shortOffset'});
 }catch{fail('Use a valid time zone such as Africa/Cairo.',422);}
 const desired=date+'T'+time, plain=Date.parse(desired+'Z');
 if(!Number.isFinite(plain))fail('Use a valid interview date.',422);
 const offsets=new Set();
 for(const stamp of [plain-129600000,plain,plain+129600000]){
  const label=offset.formatToParts(stamp).find(p=>p.type==='timeZoneName').value;
  if(label==='GMT')offsets.add(0);
  const m=/^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(label);
  if(m)offsets.add((m[1]==='+'?1:-1)*(60*Number(m[2])+Number(m[3]||0))*60000);
 }
 const matching=[...offsets].map(ms=>plain-ms).filter(stamp=>{
  const p=Object.fromEntries(wall.formatToParts(stamp).map(x=>[x.type,x.value]));
  return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute===desired;
 });
 if(matching.length!==1)fail('This time is skipped or repeated by a clock change. Choose another time.',422);
 return matching[0];
}
export const workforceModules=['recruiting','expenses','benefits','relations','performance','succession','engagement'];
export function mayReadWorkforce(u,r,teamUser){
 if(['recruiting','succession'].includes(r.module))return u.role==='admin';
 if(r.module==='benefits'&&r.status==='open'&&JSON.parse(r.data).kind==='plan')return true;
 if(r.module==='performance')return u.role==='admin'||r.owner===u.id||teamUser(u,r.owner);
 if(r.module==='engagement'&&r.status==='open'&&JSON.parse(r.data).kind==='poll')return true;
 return u.role==='admin'||r.owner===u.id;
}
export function buildWorkforce({access,txt,dt,num,em,fail,add,change,find,one,localDay,team,teamUser}){
 const required=(v,max)=>txt(v,max);
 const optional=(v,max)=>v==null||v===''?'':required(v,max);
 const notFound=()=>fail('Record not found.',404);
 function transition(u,m,a,d,flow){const r=find(u,m,d.id);if(!mayReadWorkforce(u,r,teamUser))notFound();const data=JSON.parse(r.data), spec=Object.hasOwn(flow,a)?flow[a]:null;
  if(!spec||!spec.from.includes(r.status)||!spec.test(u,r,data))fail('This transition is not permitted.',409);
  return change(u,r,spec.to,data);
 }
 const admin=u=>u.role==='admin', owner=(u,r)=>r.owner===u.id, rule=(from,to,test=admin)=>({from,to,test});
 return function workforce(u,m,a,d,settings){
  const own=(title,status,data)=>add(u.tenant,m,u.id,title,status,data);
  if(m==='recruiting'){
   access(u,'admin');
   if(a==='open-role')return own(required(d.title,100),'open',{kind:'requisition',department:required(d.department,80),description:optional(d.description,450)});
   if(a==='add-candidate'){
    const role=find(u,m,d.requisitionId);
    if(role.status!=='open'||JSON.parse(role.data).kind!=='requisition')fail('Choose an open requisition.',409);
    const title=required(d.title,100),email=em(d.email);
    if(one("SELECT id FROM records WHERE tenant=? AND module=? AND json_extract(data,'$.requisitionId')=? AND json_extract(data,'$.email')=? LIMIT 1",u.tenant,m,role.id,email))fail('This candidate is already in this requisition.',409);
    return own(title,'applied',{kind:'candidate',requisitionId:role.id,requisitionTitle:role.title,email});
   }
   if(['schedule-interview','reschedule-interview','cancel-interview'].includes(a)){
    const candidate=find(u,m,d.id),data=JSON.parse(candidate.data);
    if(data.kind!=='candidate'||candidate.status!=='interviewing')fail('Only candidates in the interview stage can be scheduled.',409);
    const prior=data.interview??null, history=data.interviewHistory??[];
    const revision=prior?.revision??0;
    if((typeof d.revision!=='number'&&typeof d.revision!=='string')||!/^(?:0|[1-9][0-9]?)$/.test(String(d.revision))||Number(d.revision)!==revision)
     fail('The interview has changed. Reload the record before trying again.',409);
    if(history.length>=20)fail('The interview schedule has reached its change limit.',409);
    const timeNow=Date.now(),changedAt=new Date(timeNow).toISOString();
    const upcoming=prior?.state==='scheduled'&&Date.parse(prior.startsAt)>timeNow;
    let next;
    if(a==='cancel-interview'){
     if(!upcoming)fail('There is no upcoming interview to cancel.',409);
     next={...prior,state:'cancelled',revision:revision+1,changedAt,changedBy:u.id};
    }else{
     if(a==='reschedule-interview'&&!upcoming)fail('There is no upcoming interview to reschedule.',409);
     if(a==='schedule-interview'&&upcoming)fail('Reschedule the existing interview instead.',409);
     const date=dt(d.date),time=d.time,timezone=d.timezone;
     const stamp=interviewInstant(date,time,timezone,fail);
     if(stamp<=timeNow||stamp>timeNow+180*86400000)fail('Choose an interview in the next 180 days.',422);
     const startsAt=new Date(stamp).toISOString();
     if(upcoming&&prior.startsAt===startsAt&&prior.timezone===timezone)fail('Choose a different interview time.',409);
     if(history.length>=19)fail('The interview schedule has reached its change limit.',409);
     next={state:'scheduled',date,time,timezone,startsAt,revision:revision+1,changedAt,changedBy:u.id};
    }
    return change(u,candidate,candidate.status,{...data,interview:next,interviewHistory:[...history,{action:a,...next}]});
   }
   if(a==='submit-scorecard'){
    const candidate=find(u,m,d.id),data=JSON.parse(candidate.data);
    if(data.kind!=='candidate'||candidate.status!=='interviewing')fail('Scorecards are only accepted while the candidate is interviewing.',409);
    const cards=data.scorecards??[];
    if(cards.some(card=>card.reviewer===u.id))fail('You already submitted a scorecard for this interview.',409);
    if(cards.length>=3)fail('This interview has reached its three-scorecard limit.',409);
    const rating=v=>{
     if(!/^[1-5]$/.test(String(v??'')))fail('Choose a whole-number rating from 1 to 5.');
     return Number(v);
    };
    const card={reviewer:u.id,competency:rating(d.competency),communication:rating(d.communication),
     workSample:rating(d.workSample),notes:optional(d.description,450),submittedOn:localDay(settings.timezone)};
    return change(u,candidate,candidate.status,{...data,scorecards:[...cards,card]});
   }
   return transition(u,m,a,d,{'close-role':rule(['open'],'closed'),'screen':rule(['applied'],'screening'),'interview':rule(['screening'],'interviewing'),'offer':rule(['interviewing'],'offered'),'hire':rule(['offered'],'hired'),'decline':rule(['applied','screening','interviewing','offered'],'declined')});
  }
  if(m==='expenses'){
   if(a==='submit-expense'){
    const currency=required(d.currency,3).toUpperCase();
    if(!Intl.supportedValuesOf('currency').includes(currency))fail('Use a supported ISO currency code.');
    const minorUnits=new Intl.NumberFormat('en',{style:'currency',currency}).resolvedOptions().maximumFractionDigits;
    const parts=/^(\d+)(?:\.(\d+))?$/.exec(String(d.amount));
    if(!parts||(parts[2]?.length||0)>minorUnits)fail('Use the currency’s supported decimal precision.');
    num(d.amount,1/(10**minorUnits),1000000);
    const amountMinor=Number(parts[1])*10**minorUnits+Number((parts[2]||'').padEnd(minorUnits,'0'));
    return own(required(d.title,100),'submitted',{kind:'claim',amountMinor,minorUnits,currency,date:dt(d.date),description:optional(d.description,450),claimant:u.name});
   }
   const reviewer=(actor,r)=>admin(actor)&&!owner(actor,r);
   return transition(u,m,a,d,{'approve-expense':rule(['submitted'],'approved',reviewer),'reject-expense':rule(['submitted'],'declined',reviewer),'withdraw-expense':rule(['submitted'],'withdrawn',owner)});
  }
  if(m==='benefits'){
   const isActive=(tenant,user)=>!!one("SELECT r.id FROM users e JOIN records r ON r.tenant=e.tenant AND r.module='employees' AND r.id=e.employee_id AND r.status='active' WHERE e.tenant=? AND e.id=? AND NOT EXISTS (SELECT 1 FROM account_disables b WHERE b.tenant=e.tenant AND b.user_id=e.id)",tenant,user);
   if(a==='open-plan'){
    access(u,'admin');const start=dt(d.start),end=dt(d.end);if(start>end)fail('Enrollment closing date must follow opening date.');
    const effectiveOn=d.effectiveOn==null||d.effectiveOn===''?start:dt(d.effectiveOn);
    if(effectiveOn<start)fail('The effective date cannot precede enrollment opening.');
    return own(required(d.title,100),'open',{kind:'plan',start,end,effectiveOn,eligibility:'active-employee',description:required(d.description,450)});
   }
   if(a==='request-benefit'){
    const plan=find(u,m,d.planId),p=JSON.parse(plan.data),day=localDay(settings.timezone);
    if(plan.status!=='open'||p.kind!=='plan'||day<p.start||day>p.end)fail('This plan is not accepting enrollments.',409);
    if(p.eligibility==='active-employee'&&!isActive(u.tenant,u.id))fail('Only active employees are eligible for this plan.',403);
    if(one("SELECT id FROM records WHERE tenant=? AND module=? AND owner=? AND status IN ('requested','enrolled') AND json_extract(data,'$.planId')=? LIMIT 1",u.tenant,m,u.id,plan.id))fail('You already requested this benefit.',409);
    return own(plan.title,'requested',{kind:'enrollment',planId:plan.id,participant:u.name,effectiveOn:p.effectiveOn??p.start,eligibility:p.eligibility??'legacy',requestedOn:day});
   }
   if(a==='request-benefit-change'){
    const enrollment=find(u,m,d.enrollmentId), enrolled=JSON.parse(enrollment.data);
    if(!owner(u,enrollment)||enrolled.kind!=='enrollment')notFound();
    if(enrollment.status!=='enrolled'||!isActive(u.tenant,u.id))fail('Only active employees with an approved enrollment can request a change.',409);
    const event=required(d.event,30);
    if(!['household-change','coverage-change','other'].includes(event))fail('Select a change category.');
    const eventOn=dt(d.eventOn), day=localDay(settings.timezone);
    if(eventOn>day||eventOn<enrolled.effectiveOn||Date.parse(day)-Date.parse(eventOn)>30*86400000)
     fail('Choose a date during the active enrollment and within the past 30 days.',422);
    const prior=one("SELECT count(*) AS total,coalesce(sum(status='change-requested'),0) AS pending FROM records WHERE tenant=? AND module='benefits' AND owner=? AND json_extract(data,'$.enrollmentId')=?",u.tenant,u.id,enrollment.id);
    if(prior.pending)fail('A change for this enrollment is already pending.',409);
    if(prior.total>=12)fail('This enrollment reached its change request limit. Contact HR.',409);
    return own(enrollment.title,'change-requested',{kind:'benefit-change',enrollmentId:enrollment.id,event,eventOn,requestedOn:day,participant:u.name});
   }
   if(['approve-benefit-change','decline-benefit-change','withdraw-benefit-change'].includes(a)){
    const request=find(u,m,d.id), data=JSON.parse(request.data);
    if(data.kind!=='benefit-change'||!mayReadWorkforce(u,request,teamUser))notFound();
    const withdraw=a==='withdraw-benefit-change', approve=a==='approve-benefit-change';
    if(request.status!=='change-requested'||(withdraw?!owner(u,request):!admin(u)||owner(u,request)))
     fail('This transition is not permitted.',409);
    if(approve){
     const enrollment=find(u,m,data.enrollmentId);
     if(enrollment.owner!==request.owner||enrollment.status!=='enrolled'||!isActive(u.tenant,request.owner))
      fail('The employee is no longer eligible for this change.',409);
    }
    return change(u,request,withdraw?'change-withdrawn':approve?'change-approved':'change-declined',{...data,decidedOn:localDay(settings.timezone)});
   }
   if(a==='enroll'){
    const r=find(u,m,d.id);
    if(!mayReadWorkforce(u,r,teamUser))notFound();
    if(!admin(u)||owner(u,r)||r.status!=='requested')fail('This transition is not permitted.',409);
    const data=JSON.parse(r.data);
    if(data.eligibility==='active-employee'&&!isActive(u.tenant,r.owner))fail('The employee is no longer eligible for this plan.',409);
    return change(u,r,'enrolled',{...data,enrolledOn:localDay(settings.timezone)});
   }
   return transition(u,m,a,d,{'close-plan':rule(['open'],'closed'),'decline-benefit':rule(['requested'],'declined',(actor,r)=>admin(actor)&&!owner(actor,r)),'withdraw-benefit':rule(['requested'],'withdrawn',owner)});
  }
  if(m==='relations'){
   if(a==='open-case'){
    const category=required(d.category,30);
    if(!['policy','workplace','other'].includes(category))fail('Select a case category.');
    return own(required(d.title,100),'submitted',{kind:'case',category,description:required(d.description,450),reporter:u.name});
   }
   return transition(u,m,a,d,{'review-case':rule(['submitted'],'in-review'),'resolve-case':rule(['in-review'],'resolved'),'withdraw-case':rule(['submitted'],'withdrawn',owner)});
  }
  if(m==='performance'){
   if(a==='assign-review'||a==='assign-goal'){
    access(u,'admin','manager');
    const person=find(u,'employees',d.employeeId);
    if(!team(u,person.id))notFound();
    const employee=one('SELECT id FROM users WHERE tenant=? AND employee_id=?',u.tenant,person.id);
    if(!employee||employee.id===u.id)fail('Choose another employee with a portal login.',409);
    if(a==='assign-goal'){
     const due=dt(d.due),title=required(d.title,100);
     if(person.status!=='active'||one('SELECT 1 FROM account_disables WHERE tenant=? AND user_id=?',u.tenant,employee.id))fail('Choose an active employee.',409);
     if(due<localDay(settings.timezone))fail('Choose a current or future due date.');
     if(one("SELECT count(*) AS n FROM records WHERE tenant=? AND module='performance' AND status IN ('goal-open','goal-complete')",u.tenant).n>=250||
        one("SELECT count(*) AS n FROM records WHERE module='performance' AND status IN ('goal-open','goal-complete')").n>=2500)
      fail('The pilot goal record limit has been reached.',409);
     return add(u.tenant,m,employee.id,title,'goal-open',{kind:'goal',employee:person.title,due,progress:0});
    }
    const cycle=required(d.title,100),deadline=dt(d.due);
    if(one("SELECT id FROM records WHERE tenant=? AND module=? AND owner=? AND title=? AND status IN ('review-assigned','self-submitted') LIMIT 1",u.tenant,m,employee.id,cycle))fail('An open review already exists for this cycle.',409);
    return add(u.tenant,m,employee.id,cycle,'review-assigned',{kind:'review',employee:person.title,due:deadline,description:optional(d.description,450)});
   }
   const review=find(u,m,d.id);
   if(!mayReadWorkforce(u,review,teamUser))notFound();
   const data=JSON.parse(review.data),isSubject=owner(u,review);
   if(a==='goal-progress'&&data.kind==='goal'&&review.status==='goal-open'&&isSubject){
    const progress=typeof d.progress==='number'?d.progress:/^(?:0|[1-9][0-9]{0,2})$/.test(d.progress??'')?Number(d.progress):NaN;
    if(!Number.isInteger(progress)||progress<0||progress>100)fail('Enter a whole percentage from 0 to 100.');
    return change(u,review,progress===100?'goal-complete':'goal-open',{...data,progress,progressNote:optional(d.description,450)});
   }
   if(a==='self-review'&&review.status==='review-assigned'&&isSubject)return change(u,review,'self-submitted',{...data,selfAssessment:required(d.description,900)});
   if(a==='finalize-review'&&review.status==='self-submitted'&&!isSubject&&(admin(u)||teamUser(u,review.owner)))return change(u,review,'review-complete',{...data,managerAssessment:required(d.description,900)});
   fail('This review transition is not permitted.',409);
  }
  if(m==='succession'){
   access(u,'admin');
   if(a==='nominate'){
    const person=find(u,'employees',d.employeeId),position=required(d.title,100);
    if(one("SELECT id FROM records WHERE tenant=? AND module=? AND title=? AND status NOT IN ('closed','archived') AND json_extract(data,'$.employeeId')=? LIMIT 1",u.tenant,m,position,person.id))fail('An active nomination already exists.',409);
    return own(position,'nominated',{kind:'nomination',employeeId:person.id,employee:person.title,description:required(d.description,450)});
   }
   return transition(u,m,a,d,{'start-development':rule(['nominated'],'developing'),'mark-ready':rule(['developing'],'ready'),'close-nomination':rule(['nominated','developing','ready'],'closed')});
  }
  if(m==='engagement'){
   if(a==='open-poll'){
    access(u,'admin');
    return own(required(d.title,100),'open',{kind:'poll',description:required(d.description,450)});
   }
   if(a==='answer-poll'){
    const poll=find(u,m,d.pollId), pollData=JSON.parse(poll.data),choice=required(d.choice,12);
    if(pollData.kind!=='poll'||poll.status!=='open')fail('This poll is closed.',409);
    if(!['yes','no','unsure'].includes(choice))fail('Choose a valid answer.');
    if(one("SELECT id FROM records WHERE tenant=? AND module=? AND owner=? AND json_extract(data,'$.pollId')=? LIMIT 1",u.tenant,m,u.id,poll.id))fail('You already responded to this poll.',409);
    return own(poll.title,'answered',{kind:'answer',pollId:poll.id,participant:u.name,choice});
   }
   return transition(u,m,a,d,{'close-poll':rule(['open'],'closed')});
  }
  fail('Unknown module.',404);
 };
}
