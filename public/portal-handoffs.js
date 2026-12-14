'use strict';
const handoffUI=(()=>{
 const definition=['Workflow inbox','صندوق مهام سير العمل','Track handoffs between recruiting, onboarding, time off, expenses and payroll review.','تابع انتقال المهام بين التوظيف والتهيئة والإجازات والمصروفات ومراجعة الرواتب.'];
 const kinds={onboarding:['Onboarding preparation','التحضير للتهيئة الوظيفية'],'leave-payroll-review':['Leave for payroll review','مراجعة الإجازة للرواتب'],'expense-payroll-review':['Expense for payroll review','مراجعة المصروفات للرواتب'],'attendance-payroll-review':['Attendance for payroll review','مراجعة الحضور للرواتب']};
 const states={open:['Open','مفتوحة'],'in-progress':['In progress','قيد التنفيذ'],ready:['Ready for review','جاهزة للمراجعة'],completed:['Completed','مكتملة']};
 const stages=[['createdAt','Opened','فُتحت'],['startedAt','Started','بدأ العمل'],['readyAt','Marked ready','أصبحت جاهزة'],['completedAt','Completed','اكتملت']];
 const flags={
  hireOnboarding:['Recruiting → Onboarding','التوظيف ← التهيئة','Hiring a candidate opens an onboarding task and checklist.','يؤدي تعيين مرشح إلى فتح مهمة تهيئة وقائمة إجراءات.'],
  leavePayrollReview:['Leave → Payroll review','الإجازات ← مراجعة الرواتب','Approving leave opens an internal payroll-readiness task.','يفتح اعتماد الإجازة مهمة داخلية للتحقق من جاهزية الرواتب.'],
  expensePayrollReview:['Expenses → Payroll review','المصروفات ← مراجعة الرواتب','Approving an expense opens an internal payroll-readiness task.','يفتح اعتماد المصروفات مهمة داخلية للتحقق من جاهزية الرواتب.'],
  attendancePayrollReview:['Attendance exceptions → Payroll review','استثناءات الحضور ← مراجعة الرواتب','Approving an attendance exception opens an internal payroll-readiness task.','يفتح اعتماد استثناء الحضور مهمة داخلية للتحقق من جاهزية الرواتب.']
 };
 const sources={recruiting:['Open recruiting','فتح التوظيف'],leave:['Open leave requests','فتح طلبات الإجازة'],expenses:['Open expenses','فتح المصروفات'],attendance:['Open attendance reports','فتح تقارير الحضور']};
 const transitions={
  open:['start','Start work','بدء العمل'],
  'in-progress':['mark-ready','Mark ready for review','تحديد المهمة كجاهزة للمراجعة'],
  ready:['complete','Complete handoff review','إكمال مراجعة المهمة']
 };
 function render({L,esc,heading,info,card,elevated,admin}){
  if(!elevated)return heading('workflow')+info(L('Workflow inbox access is limited to administrators and assigned managers.','يقتصر الوصول إلى صندوق المهام على مديري النظام والمديرين المكلفين.'));
  const t=(en,ar)=>esc(L(en,ar));
  const selector=(name,title,all,choices)=>'<label class="field">'+title+'<select name="'+name+'"><option value="all">'+all+'</option>'+Object.entries(choices).map(([v,label])=>'<option value="'+esc(v)+'">'+t(...label)+'</option>').join('')+'</select></label>';
  const filters='<form id="handoff-filters" class="handoff-filters" aria-label="'+t('Filter workflows','تصفية مهام سير العمل')+'">'+selector('state',t('Status','الحالة'),t('All statuses','كل الحالات'),states)+selector('kind',t('Workflow','نوع المهام'),t('All workflows','كل المهام'),kinds)+'</form>';
  const panel='<section id="handoff-page">'+info(L('These are internal tasks. They do not issue payments, file reports or send external messages.','هذه مهام داخلية. لا تُستخدم لصرف المدفوعات أو تقديم الإقرارات أو إرسال الرسائل الخارجية.'))+
   (admin?info(L('Legal entity snapshots on leave and attendance reviews are for reporting only. They do not change who reviews tasks or how payroll runs.','الكيان القانوني المحفوظ في مراجعات الإجازات والحضور مخصّص للتقارير فقط. ولا يغيّر المسؤول عن المراجعة أو طريقة معالجة الرواتب.')):info(L('You see only tasks assigned to you for people currently reporting to you. An administrator completes the final review.','تظهر فقط المهام المكلّف بها للموظفين الذين يتبعون لك حاليًا. يتم المراجعة النهائية بواسطة مدير النظام.')))+
   card(L('Tasks','المهام'),filters+'<p id="handoff-status" class="handoff-status" role="status" aria-live="polite">'+t('Loading tasks…','جارٍ تحميل المهام…')+'</p><div id="handoff-results" aria-busy="true"></div>')+
   (admin?card(L('Automatic handoffs','الانتقالات التلقائية للمهام'),'<div id="handoff-settings"><p class="muted">'+t('Loading settings…','جارٍ تحميل الإعدادات…')+'</p></div>'):'')+'</section>';
  return heading('workflow')+panel;
 }
 function mount({L,esc,api,flash,arabic,admin,currentPath}){
  const panel=document.querySelector('#handoff-page');if(!panel)return;
  const query=(q)=>panel.querySelector(q), t=(en,ar)=>esc(L(en,ar));
  const results=query('#handoff-results'),status=query('#handoff-status'),settingsRoot=query('#handoff-settings'),filter=query('#handoff-filters');
  let cursor='',past=[],next='',serial=0,haveSettings=false;
  const plainDate=(value)=>{
   const d=new Date(value);
   return value&&!Number.isNaN(+d)?new Intl.DateTimeFormat(arabic?'ar-EG':'en-GB',{dateStyle:'medium',timeStyle:'short'}).format(d):'';
  };
  const time=(iso)=>'<time datetime="'+esc(iso)+'">'+esc(plainDate(iso))+'</time>';
  const error=(e)=>L(e.message||'The request could not be completed.','تعذّر إكمال الطلب. راجع صلاحياتك وحاول مجددًا.');
  const errorBox=()=>'<p class="msg-error handoff-error" role="alert"></p>';
  function showSettings(values){
   if(!settingsRoot||!values)return;
   haveSettings=true;
   const settingsCopy='<p class="org-help">'+t('Enable a trigger only when the team is ready to review new tasks. Existing records are not replayed, and turning a trigger off does not remove tasks already created.','فعّل القاعدة فقط عندما يكون الفريق مستعدًا لمراجعة المهام الجديدة. لن تُعاد معالجة السجلات السابقة، كما أن إيقاف القاعدة لا يحذف المهام القائمة.')+'</p>';
   const controls=Object.entries(flags).map(([key,[en,ar,description,descriptionAr]])=>'<label class="handoff-toggle"><input type="checkbox" name="'+key+'"'+(values[key]===true?' checked':'')+'><span><strong>'+t(en,ar)+'</strong><small>'+t(description,descriptionAr)+'</small></span><span class="handoff-indicator" aria-hidden="true"></span></label>').join('');
   settingsRoot.innerHTML=settingsCopy+'<form id="handoff-settings-form" class="form">'+controls+errorBox()+'<div class="form-end"><button type="submit" class="btn primary">'+t('Review changes','مراجعة التغييرات')+'</button></div></form><div id="handoff-preview"></div>';
  }
  function entityAttribution(item,data){
   if(!admin||data.canAdmin!==true||!['leave-payroll-review','attendance-payroll-review'].includes(item.kind))return '';
   const value=item.entityAttribution;
   if(!value)return '';
   const labels={
    attributed:['Legal entity recorded','الكيان القانوني محفوظ'],
    unassigned:['Assignment needs review','يحتاج التعيين إلى مراجعة'],
    mixed:['Assignment needs review','يحتاج التعيين إلى مراجعة'],
    unresolved:['Assignment needs review','يحتاج التعيين إلى مراجعة'],
    legacy:['Not recorded','غير مسجّل']
   };
   const descriptions={
    unassigned:['No matching employment assignment was found for the work dates.','لم يُعثر على تعيين وظيفي مطابق لتواريخ العمل.'],
    mixed:['The work dates do not resolve to one legal entity.','لا ترتبط تواريخ العمل بكيان قانوني واحد.'],
    unresolved:['The source record or assignment history could not establish one legal entity for the full date range.','لم يمكن تحديد كيان قانوني واحد لكامل الفترة من سجل المصدر أو سجل التعيينات.'],
    legacy:['The source record predates legal entity reporting. Its history was not changed.','أُنشئ سجل المصدر قبل إتاحة تقارير الكيانات القانونية، ولم يُعدّل تاريخه.']
   };
   if(!Object.hasOwn(labels,value.status))return '';
   let detail='';
   if(value.status==='attributed'&&value.name){
    let country=value.country||'';
    if(/^[A-Z]{2}$/.test(country)){try{country=new Intl.DisplayNames([arabic?'ar-EG':'en-GB'],{type:'region'}).of(country)}catch{}}
    detail='<span><bdi>'+esc(value.name)+'</bdi>'+(value.code?' · <bdi>'+esc(value.code)+'</bdi>':'')+(country?' · <bdi>'+esc(country)+'</bdi>':'')+'</span>';
   }else if(descriptions[value.status])detail='<span>'+t(...descriptions[value.status])+'</span>';
   return '<div class="handoff-entity-attribution"><p><strong>'+t('Legal entity snapshot','الكيان القانوني عند تسجيل الطلب')+'</strong> <span class="badge '+(value.status==='attributed'?'good':value.status==='legacy'?'':'warn')+'">'+t(...labels[value.status])+'</span></p>'+(detail?'<p class="muted">'+detail+'</p>':'')+'</div>';
  }
  function row(item,data){
   const label=kinds[item.kind]||[item.kind,item.kind], state=states[item.state]||[item.state,item.state];
   const action=item.canAct===true&&(item.state!=='ready'||item.canComplete===true)?transitions[item.state]:null;
   const actionForm=action?'<form data-handoff-action="'+action[0]+'" data-task-id="'+esc(item.id)+'">'+errorBox()+'<button type="submit" class="btn sm primary">'+t(action[1],action[2])+'</button></form>':'';
   const assignment=data.canAdmin&&item.state!=='completed'?'<details class="handoff-assignee" data-task-id="'+esc(item.id)+'"><summary>'+t('Assign task','إسناد المهمة')+'</summary><p class="fine">'+t('Search for an eligible administrator or manager by name or account ID.','ابحث عن مدير نظام أو مدير فريق مؤهل بالاسم أو معرّف الحساب.')+'</p><form class="handoff-find-person"><label class="field">'+t('Find assignee','البحث عن المسؤول')+'<input type="search" name="q" maxlength="120" autocomplete="off"></label><button class="btn sm" type="submit">'+t('Search','بحث')+'</button></form><div data-handoff-assignee-results aria-live="polite"></div></details>':'';
   const sourceLabel=sources[item.sourceModule];
   const link=(m,label)=>'<a class="btn sm ghost" data-route="'+m+'" href="'+esc(currentPath)+'?module='+m+'">'+t(...label)+'</a>';
   const source=data.canAdmin&&item.sourceId&&Array.isArray(sourceLabel)?link(item.sourceModule==='attendance'?'reports':item.sourceModule,sourceLabel):'';
   const linked=data.canAdmin&&item.linkedRecordId&&item.kind==='onboarding'?link('lifecycle',['Open employee lifecycle','فتح دورة حياة الموظف']):'';
   const separation=data.canAdmin&&item.state==='ready'&&item.canComplete!==true?'<p class="muted">'+t('A separate administrator must complete this review.','يجب أن يُكمل المراجعة مدير نظام آخر.')+'</p>':'';
   const audit=stages.filter(([key])=>plainDate(item[key])).map(([key,en,ar])=>'<li><span>'+t(en,ar)+'</span>'+time(item[key])+'</li>').join('');
   return '<article class="handoff-item"><div class="handoff-item-head"><div><h3>'+t(...label)+'</h3><p>'+t('Assigned to: ','مسندة إلى: ')+esc(item.assignedName||L('Nobody yet','لم تُسند بعد'))+'</p></div><span class="badge '+(item.state==='completed'?'good':item.state==='ready'?'warn':'accent')+'">'+t(...state)+'</span></div>'+
    entityAttribution(item,data)+(audit?'<details class="handoff-history"><summary>'+t('Progress history','سجل التقدّم')+'</summary><ol>'+audit+'</ol></details>':'')+
    ((source||linked)?'<div class="actions">'+source+linked+'</div>':'')+
    ((assignment||actionForm)?'<div class="handoff-actions">'+assignment+actionForm+'</div>':'')+separation+'</article>';
  }
  function draw(data){
   next=data.nextCursor||'';
   const items=data.items||[];
   status.textContent='';
   results.innerHTML=(items.length?'<div class="handoff-items">'+items.map(item=>row(item,data)).join('')+'</div>':'<p class="empty">'+t('No tasks match these filters.','لا توجد مهام مطابقة لهذه الخيارات.')+'</p>')+
    (past.length||next?'<div class="handoff-pages"><span class="fine">'+t('Page','صفحة')+' '+new Intl.NumberFormat(arabic?'ar':'en').format(past.length+1)+'</span><button type="button" class="btn sm" data-handoff-page="prev"'+(!past.length?' disabled':'')+'>'+t('Previous','السابق')+'</button><button type="button" class="btn sm" data-handoff-page="next"'+(!next?' disabled':'')+'>'+t('Next','التالي')+'</button></div>':'');
   if(!haveSettings)showSettings(data.settings);
   for(const d of results.querySelectorAll('.handoff-assignee')){const item=items.find(i=>i.id===d.dataset.taskId);if(item)mountAssignees(d,item)}
  }
  function mountAssignees(details,item){
   const target=details.querySelector('[data-handoff-assignee-results]'),find=details.querySelector('.handoff-find-person');
   let current='',back=[],nextAssignee='',pending=0;
   async function list(){
    const stamp=++pending,q=find.elements.q.value.trim(),params=new URLSearchParams({taskId:item.id,limit:'25'});
    if(q)params.set('q',q);if(current)params.set('cursor',current);
    target.textContent=L('Loading eligible assignees…','جارٍ تحميل المسؤولين المؤهلين…');
    try{
     const found=await api('workflow-assignees?'+params);
     if(stamp!==pending||!details.isConnected)return;
     nextAssignee=found.nextCursor||'';
     const people=found.items||[];
     target.innerHTML='<form data-handoff-action="assign" data-task-id="'+esc(item.id)+'" class="form handoff-assignment"><label class="field">'+t('Choose an eligible assignee','اختر مسؤولًا مؤهلًا')+'<select name="userId" required><option value="">'+t('Choose an assignment','اختر الإسناد')+'</option><option value="none">'+t('Unassigned','غير مسندة')+'</option>'+people.map(u=>'<option value="'+esc(u.id)+'"'+(u.id===item.assignedUserId?' selected':'')+'>'+esc(u.name)+' · '+(u.role==='admin'?t('Administrator','مدير النظام'):t('Manager','مدير فريق'))+'</option>').join('')+'</select></label>'+errorBox()+'<button type="submit" class="btn sm">'+t('Save assignment','حفظ الإسناد')+'</button></form>'+
      (!people.length?'<p class="fine">'+t('No eligible assignees match this search.','لا يوجد مسؤولون مؤهلون يطابقون البحث.')+'</p>':'')+
      (back.length||nextAssignee?'<div class="handoff-pages"><button type="button" class="btn sm" data-assignee-page="prev"'+(!back.length?' disabled':'')+'>'+t('Previous','السابق')+'</button><button type="button" class="btn sm" data-assignee-page="next"'+(!nextAssignee?' disabled':'')+'>'+t('Next','التالي')+'</button></div>':'');
    }catch(e){if(stamp===pending&&details.isConnected)target.textContent=error(e)}
   }
   details.addEventListener('toggle',()=>{if(details.open&&pending===0)list()});
   details.querySelector('.handoff-find-person').addEventListener('submit',e=>{e.preventDefault();current='';back=[];list()});
   target.addEventListener('click',e=>{
    const b=e.target.closest('[data-assignee-page]');if(!b||b.disabled)return;
    if(b.dataset.assigneePage==='next'&&nextAssignee){back.push(current);current=nextAssignee;list()}
    else if(b.dataset.assigneePage==='prev'&&back.length){current=back.pop();list()}
   });
  }
  async function load(focus=false){
   const stamp=++serial, qp=new URLSearchParams(new FormData(filter));qp.set('limit','25');if(cursor)qp.set('cursor',cursor);
   status.textContent=L('Loading tasks…','جارٍ تحميل المهام…');results.setAttribute('aria-busy','true');
   for(const b of results.querySelectorAll('button[data-handoff-page]'))b.disabled=true;
   try{
    const data=await api('workflow-tasks?'+qp);
    if(stamp!==serial||!panel.isConnected)return;
    draw(data);
    if(focus){status.textContent=L('Tasks updated.','تم تحديث المهام.');status.tabIndex=-1;status.focus()}
   }catch(e){
    if(stamp!==serial||!panel.isConnected)return;
    status.textContent=error(e);
    if(!haveSettings&&settingsRoot)settingsRoot.innerHTML='<p class="muted">'+t('Settings are unavailable right now.','الإعدادات غير متاحة حاليًا.')+'</p>';
   }finally{if(stamp===serial)results.removeAttribute('aria-busy')}
  }
  let settingsDraft=null;
  function settingsPreview(output){
   const preview=query('#handoff-preview');if(!preview)return;
   settingsDraft=output;
   const old=output.previous||{}, current=output.settings||{};
   const changed=Object.entries(flags).filter(([key])=>old[key]!==current[key]);
   const onOff=(v)=>v?t('On','مفعّلة'):t('Off','متوقفة');
   preview.innerHTML='<div class="handoff-preview"><h3 tabindex="-1">'+t('Confirm automatic handoff changes','تأكيد تغييرات الانتقالات التلقائية')+'</h3>'+
    (changed.length?'<ul>'+changed.map(([key,[en,ar]])=>'<li>'+t(en,ar)+' · '+onOff(old[key])+' → '+onOff(current[key])+'</li>').join('')+'</ul>':'<p>'+t('No settings will change.','لن تتغير الإعدادات.')+'</p>')+
    (changed.length?'<form id="handoff-apply-form" class="form">'+errorBox()+'<div class="form-end"><button type="button" class="btn" data-handoff-cancel>'+t('Cancel','إلغاء')+'</button><button type="submit" class="btn primary">'+t('Apply changes','تطبيق التغييرات')+'</button></div></form>':'<button type="button" class="btn" data-handoff-cancel>'+t('Close','إغلاق')+'</button>')+'</div>';
   preview.querySelector('h3').focus();
  }
  function cancelPreview(restoreFocus=false){
   settingsDraft=null;
   const p=query('#handoff-preview');if(p)p.innerHTML='';
   if(restoreFocus)query('#handoff-settings-form [type=submit]')?.focus();
  }
  filter.addEventListener('submit',e=>e.preventDefault());
  filter.addEventListener('change',()=>{cursor='';past=[];load()});
  panel.addEventListener('click',e=>{
   const button=e.target.closest('button');
   if(!button||button.disabled)return;
   if(button.matches('[data-handoff-cancel]')){cancelPreview(true);return}
   if(button.dataset.handoffPage==='next'&&next){past.push(cursor);cursor=next;load(true)}
   if(button.dataset.handoffPage==='prev'&&past.length){cursor=past.pop();load(true)}
  });
  settingsRoot?.addEventListener('change',e=>{if(e.target.closest('#handoff-settings-form'))cancelPreview()});
  panel.addEventListener('submit',async e=>{
   const f=e.target, action=f.dataset.handoffAction;
   if(!action&&!['handoff-settings-form','handoff-apply-form'].includes(f.id))return;
   e.preventDefault();
   const b=f.querySelector('[type=submit]'), err=f.querySelector('.handoff-error');
   if(!b||b.disabled)return;
   b.disabled=true;b.setAttribute('aria-busy','true');if(err)err.textContent='';
   try{
    if(f.id==='handoff-settings-form'){
     const data=Object.fromEntries(Object.keys(flags).map(k=>[k,f.elements.namedItem(k).checked]));
     const p=await api('action',{module:'workflow',action:'preview-settings',data}); if(f.isConnected)settingsPreview(p);
    }else if(f.id==='handoff-apply-form'){
     if(!settingsDraft){cancelPreview(true);return}
     const {settings,token}=settingsDraft;
     await api('action',{module:'workflow',action:'apply-settings',data:{...settings,token,confirm:true}});
     settingsDraft=null;showSettings(settings);query('#handoff-settings-form [type=submit]')?.focus();
     flash(L('Automatic handoff settings updated.','تم تحديث إعدادات الانتقالات التلقائية.'));
    }else{
     const data={id:f.dataset.taskId};
     if(action==='assign'){const selected=f.elements.namedItem('userId').value;if(!selected)return;data.userId=selected==='none'?'':selected}
     await api('action',{module:'workflow',action,data});
     if(panel.isConnected){await load(true);flash(L('Task updated.','تم تحديث المهمة.'))}
    }
   }catch(e){if(err)err.textContent=error(e)}
   finally{b.disabled=false;b.removeAttribute('aria-busy')}
  });
  load();
 }
 return {definition,render,mount};
})();
