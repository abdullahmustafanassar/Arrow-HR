'use strict';
const learningUI=(()=>{
 const states={assigned:['Assigned','مُعيّنة'],opened:['In progress','قيد التنفيذ'],submitted:['Evidence submitted','تم تقديم إثبات الإكمال'],completed:['Completion verified','تم التحقق من الإكمال']};
 function render({L,esc,field,card,info,btn,data,courses,employees,isAdmin,date}){
  const eligible=courses.filter(x=>x.status==='active'&&x.data.notes);
  const choices=items=>[['',L('Select one','اختر خيارًا')],...items];
  const message=info(L('Internal training only. Completion is confirmed by your workspace, not by an external accreditor.','هذا تدريب داخلي فقط. تعتمد مساحة العمل الإكمال، وليس جهة اعتماد خارجية.'));
  const fields=(action,record,inputs,label)=>'<form class="form" data-workforce-module="academy" data-workforce-action="'+action+'">'+(record?'<input type="hidden" name="id" value="'+esc(record.id)+'">':'')+inputs+'<p class="msg-error" role="alert"></p><button class="btn primary" type="submit">'+esc(label)+'</button></form>';
  const assignment=isAdmin?card(L('Assign a course','تعيين دورة'),eligible.length?
   fields('assign-course',null,field('courseId',L('Course','الدورة'),{options:choices(eligible.map(x=>[x.id,x.title])),required:true})+
    field('employeeId',L('Employee','الموظف'),{options:choices(employees.filter(x=>x.status==='active').map(x=>[x.id,x.title])),required:true}),L('Assign course','تعيين الدورة')):
   '<p>'+esc(L('Add an active course with instructions first. Only active employee or manager accounts can receive an assignment.','أضف أولاً دورة نشطة تتضمن تعليمات. يمكن تعيين الدورات لحسابات الموظفين أو المديرين النشطة فقط.'))+'</p>'):'';
  const rows=data.items.map(r=>{
   const status=states[r.status];
   let action='';
   if(r.own&&r.status==='assigned')action=fields('open-course',r,'',L('Open course','فتح الدورة'));
   if(r.own&&r.status==='opened')action=fields('submit-course',r,
    field('evidence',L('What did you complete? Use text only.','ما الذي أكملته؟ استخدم النص فقط.'),{type:'textarea',max:600,required:true})+
    '<p class="fine">'+esc(L('Do not include private records, passwords, or links. Your workspace administrator can read your evidence.','لا تكتب سجلات خاصة أو كلمات مرور أو روابط. يمكن لمسؤول مساحة العمل قراءة إثبات الإكمال.'))+'</p>',L('Submit completion evidence','إرسال إثبات الإكمال'));
   if(isAdmin&&!r.own&&r.status==='submitted')action=fields('verify-course',r,'',L('Verify completion','تأكيد الإكمال'));
   return '<article class="tile"><h3>'+esc(r.title)+'</h3><p class="wf-state">'+esc(L(...status))+'</p>'+
    (r.learner?'<p><strong>'+esc(L('Learner','المتدرّب'))+':</strong> '+esc(r.learner)+'</p>':'')+
    (r.instructions?'<p><strong>'+esc(L('Instructions','التعليمات'))+':</strong> '+esc(r.instructions)+'</p>':'')+
    (r.evidence?'<p><strong>'+esc(L('Completion evidence','إثبات الإكمال'))+':</strong> '+esc(r.evidence)+'</p>':'')+
    (r.completedAt?'<p><strong>'+esc(L('Verified on','تاريخ التحقق'))+':</strong> '+esc(date(r.completedAt))+'</p>':'')+action+'</article>';
  }).join('');
  return message+assignment+card(isAdmin?L('Course assignments','الدورات المعيّنة'):L('My training','تدريبي'),
   (rows||'<p>'+esc(L('No course assignments yet.','لا توجد دورات معيّنة بعد.'))+'</p>')+
   '<div class="actions">'+(data.page>1?btn(L('Previous','السابق'),'learning-prev@academy',{cls:'sm'}):'')+
   (data.more?btn(L('Next','التالي'),'learning-next@academy',{cls:'sm'}):'')+'</div>',
   {sub:L('Page '+data.page,'الصفحة '+data.page)});
 }
 return {render};
})();
