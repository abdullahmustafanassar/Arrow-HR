'use strict';
const workforceUI=(()=>{
 const definitions={
 performance:['Performance reviews','مراجعات الأداء','Assign a review, collect the employee’s reflection, and record feedback.','عيّن مراجعة واجمع التقييم الذاتي وسجّل الملاحظات.'],
 succession:['Succession planning','تخطيط التعاقب','Track candidates for critical roles and readiness decisions.','تابع المرشحين للأدوار الحرجة وقرارات الجاهزية.'],
 engagement:['Engagement polls','استطلاعات المشاركة','Individual answers are identified and visible to workspace administrators.','الإجابات مرتبطة بأصحابها ويمكن لمديري مساحة العمل الاطلاع عليها.'],
 recruiting:['Recruiting','التوظيف','Manage internal requisitions and move candidates through the hiring pipeline.','أدر طلبات التوظيف ومراحل تقييم المرشحين.'],
 expenses:['Expenses','المصروفات','Submit reimbursements and track internal decisions. No payment is made here.','قدّم طلبات استرداد المصروفات وتابع القرارات الداخلية. لا تُدفع المبالغ هنا.'],
 benefits:['Benefits','المزايا','Active employees can request enrollment during the window. The effective date is for internal records and does not activate external coverage.','يمكن للموظفين النشطين طلب التسجيل خلال الفترة المحددة. تاريخ السريان للسجلات الداخلية ولا يفعّل التغطية الخارجية.'],
 relations:['Employee relations','علاقات الموظفين','Submit a case and track it privately with workspace administrators. This is not an anonymous channel.','قدّم حالة وتابعها بسرية مع مديري مساحة العمل. هذه القناة ليست مجهولة الهوية.']
 };
 const f=(key,en,ar,type='text')=>[key,en,ar,type];
 const title=f('title','Title or name','العنوان أو الاسم'), note=f('description','Description','الوصف','textarea');
 const config={
 performance:{forms:[['assign-review','Assign review','تعيين مراجعة',f('title','Cycle name','اسم الدورة'),f('employeeId','Employee','الموظف','employees'),f('due','Due date','الموعد النهائي','date')],['assign-goal','Assign goal','تعيين هدف',f('title','Goal','الهدف'),f('employeeId','Employee','الموظف','employees'),f('due','Due date','الموعد النهائي','date')]],steps:{}},
 succession:{forms:[['nominate','Nominate employee','ترشيح موظف',f('title','Critical role','الدور الحرج'),f('employeeId','Employee','الموظف','employees'),note]],steps:{nominated:[['start-development','Start development','بدء التطوير'],['close-nomination','Close','إغلاق']],developing:[['mark-ready','Mark ready','تسجيل الجاهزية'],['close-nomination','Close','إغلاق']],ready:[['close-nomination','Close','إغلاق']]}},
 engagement:{forms:[['open-poll','Open poll','فتح استطلاع',f('title','Poll title','عنوان الاستطلاع'),f('description','Question','السؤال','textarea')]],steps:{open:[['close-poll','Close poll','إغلاق الاستطلاع']]}},
 recruiting:{forms:[['open-role','Open requisition','فتح طلب توظيف',title,f('department','Department','القسم'),f('description','Description (optional)','الوصف (اختياري)','optional')],['add-candidate','Add candidate','إضافة مرشح',title,f('email','Candidate email','بريد المرشح','email'),f('requisitionId','Requisition','طلب التوظيف','requisitions')]],steps:{open:[['close-role','Close requisition','إغلاق الطلب']],applied:[['screen','Screen','فرز'],['decline','Decline','رفض']],screening:[['interview','Move to interview','نقل للمقابلة'],['decline','Decline','رفض']],interviewing:[['offer','Mark offer','تسجيل العرض'],['decline','Decline','رفض']],offered:[['hire','Mark hired','تسجيل التعيين'],['decline','Decline','رفض']]}},
 expenses:{forms:[['submit-expense','Submit expense','تقديم مصروف',title,f('amount','Amount','المبلغ','number'),f('currency','Currency (three letters)','العملة (ثلاثة أحرف)'),f('date','Expense date','تاريخ المصروف','date'),f('description','Description (optional)','الوصف (اختياري)','optional')]],steps:{submitted:[['approve-expense','Approve','اعتماد','review'],['reject-expense','Decline','رفض','review'],['withdraw-expense','Withdraw','سحب','own']]}},
 benefits:{forms:[['open-plan','Open benefit plan','فتح خطة مزايا',title,f('start','Enrollment opens','بداية التسجيل','date'),f('end','Enrollment closes','نهاية التسجيل','date'),f('effectiveOn','Effective date (optional)','تاريخ السريان (اختياري)','optional-date'),note]],steps:{open:[['request-benefit','Request enrollment','طلب التسجيل','any'],['close-plan','Close plan','إغلاق الخطة']],requested:[['enroll','Enroll','تسجيل','review'],['decline-benefit','Decline','رفض','review'],['withdraw-benefit','Withdraw','سحب','own']],'change-requested':[['approve-benefit-change','Approve change','اعتماد التغيير','review'],['decline-benefit-change','Decline change','رفض التغيير','review'],['withdraw-benefit-change','Withdraw change','سحب التغيير','own']]}},
 relations:{forms:[['open-case','Open private case','فتح حالة خاصة',title,f('category','Category','الفئة','categories'),note]],steps:{submitted:[['review-case','Start review','بدء المراجعة'],['withdraw-case','Withdraw','سحب','own']], 'in-review':[['resolve-case','Resolve','إغلاق الحالة']]}}
 };
 const status={'change-requested':['Change requested','تم طلب التغيير'],'change-approved':['Change approved internally','تم اعتماد التغيير داخليًا'],'change-declined':['Change declined','تم رفض التغيير'],'change-withdrawn':['Change withdrawn','تم سحب التغيير'],'goal-open':['Goal in progress','الهدف قيد التنفيذ'],'goal-complete':['Goal complete','الهدف مكتمل'],'review-assigned':['Assigned','تم التعيين'],'self-submitted':['Reflection submitted','تم إرسال التقييم الذاتي'],'review-complete':['Complete','مكتمل'],nominated:['Nominated','مرشّح'],developing:['Developing','قيد التطوير'],ready:['Ready','جاهز'],answered:['Answered','تمت الإجابة'],open:['Open','مفتوح'],closed:['Closed','مغلق'],applied:['Applied','تم التقديم'],screening:['Screening','الفرز'],interviewing:['Interview','المقابلة'],offered:['Offer','عرض'],hired:['Hired','تم التعيين'],declined:['Declined','مرفوض'],submitted:['Submitted','تم الإرسال'],approved:['Approved','معتمد'],withdrawn:['Withdrawn','مسحوب'],requested:['Requested','تم الطلب'],enrolled:['Enrolled','تم التسجيل'],'in-review':['In review','قيد المراجعة'],resolved:['Resolved','مغلق']};
 const choices={yes:['Yes','نعم'],no:['No','لا'],unsure:['Unsure','غير متأكد']};
 const benefitEvents={'household-change':['Household change','تغيير في الأسرة'],'coverage-change':['Coverage change','تغيير في التغطية'],other:['Other','أخرى']};
 const cat={policy:['Policy','السياسات'],workplace:['Workplace','بيئة العمل'],other:['Other','أخرى']};
 function dataLine(r,L,esc){
  const d=r.data;
  const labels={employee:['Employee','الموظف'],due:['Due date','الموعد النهائي'],selfAssessment:['Employee reflection','التقييم الذاتي'],managerAssessment:['Manager feedback','ملاحظات المدير'],department:['Department','القسم'],email:['Email','البريد الإلكتروني'],requisitionTitle:['Requisition','طلب التوظيف'],claimant:['Claimant','مقدّم الطلب'],date:['Expense date','تاريخ المصروف'],start:['Enrollment opens','بداية التسجيل'],end:['Enrollment closes','نهاية التسجيل'],effectiveOn:['Effective date','تاريخ السريان'],requestedOn:['Requested on','تاريخ الطلب'],enrolledOn:['Approved on','تاريخ الاعتماد'],eventOn:['Event date','تاريخ الحدث'],decidedOn:['Decision date','تاريخ القرار'],participant:['Participant','المشارك'],reporter:['Reporter','مقدّم الحالة'],description:['Description','الوصف']};
  const data=Object.entries(labels).filter(([key])=>d[key]).map(([key,label])=>[L(...label),d[key]]);
  if(choices[d.choice])data.push([L('Answer','الإجابة'),L(...choices[d.choice])]);
  if(benefitEvents[d.event])data.push([L('Change category','فئة التغيير'),L(...benefitEvents[d.event])]);
  if(cat[d.category])data.push([L('Category','الفئة'),L(...cat[d.category])]);
  if(d.amountMinor)data.push([L('Amount','المبلغ'),new Intl.NumberFormat(L('en','ar'),{style:'currency',currency:d.currency,currencyDisplay:'code'}).format(d.amountMinor/(10**(d.minorUnits??2)))]);
  return data.map(([label,value])=>'<p><strong>'+esc(label)+':</strong> '+esc(value)+'</p>').join('');
 }
 function render(m,{L,esc,rows,admin,elevated,heading,info,card,btn}){
  const isAdmin=admin(),rs=rows(m),c=config[m];
  if(['recruiting','succession'].includes(m)&&!isAdmin)return heading(m)+info(L('Only administrators can open this module.','هذه الوحدة متاحة للمديرين فقط.'));
  const fields=(spec)=>{const [name,en,ar,type]=spec;
   const wrapped=(input)=>'<label class="field'+(type==='textarea'?' wf-wide':'')+'">'+esc(L(en,ar))+input+'</label>';
   if(['categories','requisitions','employees'].includes(type)){const opts=type==='employees'?rows('employees').map(r=>[r.id,r.title]):type==='categories'?Object.entries(cat).map(([key,val])=>[key,L(...val)]):rs.filter(r=>r.data.kind==='requisition'&&r.status==='open').map(r=>[r.id,r.title]);
    return wrapped('<select name="'+name+'" required><option value="">'+esc(L('Select one','اختر خيارًا'))+'</option>'+opts.map(([v,s])=>'<option value="'+esc(v)+'">'+esc(s)+'</option>').join('')+'</select>');
   }
   if(type==='textarea')return wrapped('<textarea name="'+name+'" maxlength="450" required></textarea>');
   return wrapped('<input name="'+name+'" type="'+(type==='optional'?'text':type==='optional-date'?'date':type)+'" '+(type.startsWith('optional')?'':'required ') +(type==='number'?'min="0.001" max="1000000" step="any"':'maxlength="'+(name==='description'?450:name==='email'?180:name==='currency'?3:100)+'"')+'>');
  };
  const forms=c.forms.filter(([a])=>!['open-plan','open-poll'].includes(a)||isAdmin).filter(([a])=>!['assign-review','assign-goal'].includes(a)||elevated()).filter(([a])=>a!=='add-candidate'||rs.some(r=>r.status==='open'&&r.data.kind==='requisition')).map(([action,en,ar,...specs])=>card(L(en,ar),'<form class="form" data-workforce-module="'+m+'" data-workforce-action="'+action+'">'+specs.map(fields).join('')+'<p class="msg-error" role="alert"></p><button class="btn primary" type="submit">'+esc(L(en,ar))+'</button></form>')).join('');
  const recordForm=(r,a,k,field,label)=>'<form class="form" data-workforce-module="'+m+'" data-workforce-action="'+a+'"><input type="hidden" name="'+k+'" value="'+esc(r.id)+'">'+field+'<p class="msg-error" role="alert"></p><button class="btn primary" type="submit">'+esc(label)+'</button></form>';
  const inline=r=>{
   if(m==='recruiting'&&r.data.kind==='candidate'){
    const metrics=[['competency','Role competency','كفاءة الدور'],['communication','Communication','التواصل'],['workSample','Work sample','عينة العمل']];
    const cards=r.data.scorecards??[];
    const completed=cards.map((c,i)=>'<div><strong>'+esc(L('Scorecard','بطاقة تقييم'))+' '+(i+1)+'</strong> · '+esc(c.submittedOn)+'<p>'+metrics.map(([k,en,ar])=>esc(L(en,ar))+': '+esc(String(c[k]))+'/5').join(' · ')+'</p>'+(c.notes?'<p>'+esc(c.notes)+'</p>':'')+'</div>').join('');
    const fields=metrics.map(([k,en,ar])=>'<label>'+esc(L(en,ar))+'<select name="'+k+'" required><option value="">'+esc(L('Choose 1–5','اختر ١–٥'))+'</option>'+[1,2,3,4,5].map(n=>'<option value="'+n+'">'+n+'</option>').join('')+'</select></label>').join('');
    const saved=r.data.interview, history=r.data.interviewHistory??[];
    const upcoming=saved?.state==='scheduled'&&Date.parse(saved.startsAt)>Date.now();
    const interviewLabels={
     'schedule-interview':L('Scheduled','تمت الجدولة'),
     'reschedule-interview':L('Rescheduled','تم تعديل الموعد'),
     'cancel-interview':L('Cancelled','تم الإلغاء')
    };
    const slot=s=>'<bdi>'+esc(s.date)+' '+esc(s.time)+' · '+esc(s.timezone)+'</bdi>';
    const revision='<input type="hidden" name="revision" value="'+esc(String(saved?.revision??0))+'">';
    const active=isAdmin&&r.status==='interviewing';
    const scheduleFields=revision+
     '<label>'+esc(L('Interview date','تاريخ المقابلة'))+'<input name="date" type="date" required value="'+esc(upcoming?saved.date:'')+'"></label>'+
     '<label>'+esc(L('Interview time','وقت المقابلة'))+'<input name="time" type="time" required value="'+esc(upcoming?saved.time:'')+'"></label>'+
     '<label>'+esc(L('Time zone (e.g. Africa/Cairo)','المنطقة الزمنية (مثل Africa/Cairo)'))+'<input name="timezone" dir="ltr" required maxlength="70" value="'+esc(saved?.timezone??'Africa/Cairo')+'"></label>';
    const schedulePanel=(saved||active?'<section class="interview-plan"><h4>'+esc(L('Interview schedule','موعد المقابلة'))+'</h4>'+
     (saved?'<p>'+esc(saved.state==='cancelled'?L('Cancelled','تم الإلغاء'):upcoming&&active?L('Upcoming','قادم'):L('Last recorded time','آخر موعد مسجل'))+' · '+slot(saved)+'</p>':'')+
     (active?'<p>'+esc(L('Internal record only. No invitation is sent.','سجل داخلي فقط. لا يتم إرسال دعوة.'))+'</p>':'')+
     (active&&history.length<19?recordForm(r,upcoming?'reschedule-interview':'schedule-interview','id',scheduleFields,upcoming?L('Reschedule interview','تعديل موعد المقابلة'):L('Schedule interview','جدولة المقابلة')):'')+
     (active&&upcoming&&history.length<20?recordForm(r,'cancel-interview','id',revision+'<label><input type="checkbox" required> '+esc(L('Confirm cancellation','تأكيد إلغاء الموعد'))+'</label>',L('Cancel interview','إلغاء المقابلة')):'')+
     (history.length?'<details><summary>'+esc(L('Schedule history','سجل المواعيد'))+'</summary><ul>'+[...history].reverse().map(h=>'<li>'+esc(interviewLabels[h.action]||h.action)+' · '+slot(h)+'</li>').join('')+'</ul></details>':'')+
     '</section>':'');
    return schedulePanel+completed+(isAdmin&&r.status==='interviewing'&&cards.length<3?recordForm(r,'submit-scorecard','id',fields+'<label>'+esc(L('Interview notes (optional)','ملاحظات المقابلة (اختياري)'))+'<textarea name="description" maxlength="450"></textarea></label>',L('Submit interview scorecard','إرسال تقييم المقابلة')):'');
   }
   if(m==='benefits'&&r.data.kind==='enrollment'&&r.status==='enrolled'&&r.own){
    if(rs.some(x=>x.data.enrollmentId===r.id&&x.status==='change-requested'))return '<p>'+esc(L('A change is awaiting HR review.','يوجد تغيير في انتظار مراجعة الموارد البشرية.'))+'</p>';
    const eventField='<label>'+esc(L('Change category','فئة التغيير'))+'<select name="event" required><option value="">'+esc(L('Select one','اختر خيارًا'))+'</option>'+Object.entries(benefitEvents).map(([key,label])=>'<option value="'+key+'">'+esc(L(...label))+'</option>').join('')+'</select></label>'+
     '<label>'+esc(L('Event date','تاريخ الحدث'))+'<input name="eventOn" type="date" required></label><p>'+esc(L('Internal review only. An approval does not change coverage. Do not submit names or documents.','للمراجعة الداخلية فقط. لا يغيّر الاعتماد التغطية. لا ترسل أسماء أو مستندات.'))+'</p>';
    return recordForm(r,'request-benefit-change','enrollmentId',eventField,L('Request a benefit change','طلب تغيير المزايا'));
   }
   if(m==='performance'){
    if(r.data.kind==='goal'){
     const progress='<p>'+esc(L('Progress','التقدم'))+': '+esc(String(r.data.progress))+'%'+(r.data.progressNote?' · '+esc(r.data.progressNote):'')+'</p>';
     return progress+(r.own&&r.status==='goal-open'?recordForm(r,'goal-progress','id','<label>'+esc(L('Progress (0–100%)','التقدم (٠–١٠٠٪)'))+'<input type="number" name="progress" min="0" max="100" step="1" value="'+esc(String(r.data.progress))+'" required></label><label>'+esc(L('Progress note','ملاحظة التقدم'))+'<textarea name="description" maxlength="450"></textarea></label>',L('Save progress','حفظ التقدم')):'');
    }
    const self=r.own&&r.status==='review-assigned', reviewer=!r.own&&elevated()&&r.status==='self-submitted';
    if(!self&&!reviewer)return '';
    const label=self?L('Submit reflection','إرسال التقييم'):L('Complete review','إكمال المراجعة');
    return recordForm(r,self?'self-review':'finalize-review','id','<label>'+esc(self?L('Your reflection','تقييمك الذاتي'):L('Manager feedback','ملاحظات المدير'))+'<textarea name="description" maxlength="900" required></textarea></label>',label);
   }
   if(m==='engagement'&&r.data.kind==='poll'&&r.status==='open'){
    if(rs.some(x=>x.own&&x.data.pollId===r.id))return '<p>'+esc(L('You responded to this poll.','لقد أجبت عن هذا الاستطلاع.'))+'</p>';
    return recordForm(r,'answer-poll','pollId','<label>'+esc(L('Your answer (identified)','إجابتك (مرتبطة باسمك)'))+'<select name="choice" required><option value="">'+esc(L('Select one','اختر خيارًا'))+'</option>'+Object.entries(choices).map(([k,v])=>'<option value="'+k+'">'+esc(L(...v))+'</option>').join('')+'</select></label>',L('Submit answer','إرسال الإجابة'));
   }
   return '';
  };
  const records=rs.map(r=>'<article class="tile"><h3>'+esc(r.title)+'</h3><p class="wf-state">'+esc(L(...(status[r.status]||[r.status,r.status])))+'</p>'+dataLine(r,L,esc)+inline(r)+'<div class="row">'+(c.steps[r.status]||[]).filter(([, , ,permissions])=>permissions==='any'||(permissions==='review'?isAdmin&&!r.own:permissions==='own'?r.own:isAdmin)).map(([action,en,ar])=>btn(L(en,ar),'workforce:'+action+'@'+m,{id:r.id,cls:'sm'})).join('')+'</div></article>').join('');
  return heading(m)+'<div class="workforce-page">'+(forms?'<div class="wf-forms">'+forms+'</div>':'')+card(L('Records','السجلات'),records||'<p>'+esc(L('No records yet.','لا توجد سجلات بعد.'))+'</p>')+'</div>';
 }
 return {definitions,render};
})();
