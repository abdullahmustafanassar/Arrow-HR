'use strict';
const organisationUI=(()=>{
 const definitions={
  hierarchy:['Organisation Hierarchy','الهيكل التنظيمي','See reporting lines across the part of the organisation you can access.','اطّلع على التسلسل الإداري في نطاق الصلاحيات المتاحة لك.'],
  departments:['Departments','الأقسام','Explore departments, their leads and how teams fit together.','تعرّف على الأقسام ومسؤوليها وعلاقتها بالفرق الأخرى.']
 };
 // Iterative traversal keeps old inconsistent data readable without looping.
 function forest(rows,parentKey){
  const byId=new Map(rows.map(r=>[r.id,r]));
  const children=new Map();
  for(const r of rows){const k=r[parentKey];if(k&&k!==r.id&&byId.has(k)){if(!children.has(k))children.set(k,[]);children.get(k).push(r)}}
  const out=[], seen=new Set();
  const visit=(root)=>{
   const stack=[[root,0]];
   while(stack.length){
    const [r,level]=stack.pop();if(seen.has(r.id))continue;
    seen.add(r.id);out.push({r,level});
    const kids=children.get(r.id)||[];
    for(let i=kids.length-1;i>=0;i--)stack.push([kids[i],level+1]);
   }
  };
  for(const r of rows){const k=r[parentKey];if(!k||k===r.id||!byId.has(k))visit(r)}
  for(const r of rows)visit(r);
  return {out,children,byId};
 }
 function render(m,{L,esc,heading,info,card,aBtn,icon,initials,organisation}){
  const t=(en,ar)=>esc(L(en,ar)), h=esc;
  const data=organisation;
  if(!data)return heading(m)+info(L('Organisation information is not available for this workspace.','لا تتوفر معلومات الهيكل التنظيمي في مساحة العمل هذه.'));
  const es=data.employees||[], ds=data.departments||[], legacy=data.legacyDepartments||[], canEdit=data.canEdit===true;
  const sorted=(rows,key='name')=>[...rows].sort((a,b)=>String(a[key]||'').localeCompare(String(b[key]||'')));
  const people=sorted(es), depts=sorted(ds), depMap=new Map(ds.map(d=>[d.id,d]));
  const ph=(n)=>new Intl.NumberFormat(L('en','ar')).format(n);
  const opts=(rows,current)=>rows.map(([id,label])=>'<option value="'+h(id)+'"'+(id===current?' selected':'')+'>'+h(label)+'</option>').join('');
  const select=(name,label,defaultLabel,rows,current='',required=false)=>'<label class="field">'+h(label)+'<select name="'+name+'"'+(required?' required':'')+'><option value="">'+h(defaultLabel)+'</option>'+opts(rows,current)+'</select></label>';
  const hidden=(name,v)=>'<input type="hidden" name="'+name+'" value="'+h(v)+'">';
  const personOpts=people.map(r=>[r.id,r.name+(r.position?' · '+r.position:'')]);
  const deptOpts=depts.map(r=>[r.id,r.name+(r.code?' · '+r.code:'')]);
  const form=(action,fields,label,secondary=false)=>'<form class="form org-form" data-org-action="'+action+'">'+fields+'<p class="msg-error" role="alert"></p><div class="form-end"><button class="btn '+(secondary?'danger':'primary')+'" type="submit">'+h(label)+'</button></div></form>';
  const count=(num,label,ic)=>'<div class="stat"><div class="cap">'+icon(ic)+h(label)+'</div><b>'+ph(num)+'</b></div>';
  const scope=canEdit?'':info(L('Only records you’re allowed to see are included. Reporting lines outside your view are not expanded.','تظهر السجلات المسموح لك بالاطّلاع عليها فقط. لا تُعرض علاقات الإشراف خارج نطاق صلاحياتك.'));
  const truncated=data.completeness&&(data.completeness.employees===false||data.completeness.departments===false)?info(L('This view contains a limited set of records. Counts reflect the records shown.','يعرض هذا القسم مجموعة محدودة من السجلات، وتعكس الأعداد السجلات المعروضة.'),true):'';
  if(m==='hierarchy'){
   const {out,children,byId}=forest(people,'managerEmployeeId');
   const filter=people.length?'<label class="field org-filter">'+t('Find a person, role or department','ابحث عن موظف أو منصب أو قسم')+'<input type="search" maxlength="120" autocomplete="off" data-org-search></label>':'';
   const chart=people.length?'<ol class="org-tree" aria-label="'+t('Reporting lines','علاقات الإشراف')+'">'+out.map(({r,level})=>{
    const boss=byId.get(r.managerEmployeeId), managed=children.get(r.id)?.length||0, dept=depMap.get(r.departmentId)?.name||r.department;
    const bossText=boss?L('Reports to '+boss.name,'المدير المباشر: '+boss.name):r.outsideScopeManager||r.managerEmployeeId||r.managerUserId?L('Manager outside this view','المدير خارج نطاق العرض'):L('No manager shown','لا يظهر مدير مباشر');
    return '<li class="org-node org-depth-'+Math.min(level,5)+'" data-org-person data-search="'+h([r.name,r.position,dept,boss?.name].filter(Boolean).join(' '))+'"><article class="org-person"><span aria-hidden="true" class="avatar">'+h(initials(r.name))+'</span><div class="org-person-name"><h3>'+h(r.name)+'</h3>'+((r.position||dept)?'<p>'+h([r.position,dept].filter(Boolean).join(' · '))+'</p>':'')+'<small>'+h(bossText)+'</small></div>'+(managed?'<span class="org-pill">'+t('Direct reports','المرؤوسون المباشرون')+' <b>'+ph(managed)+'</b></span>':'')+'</article></li>';
   }).join('')+'</ol><p class="empty" data-org-no-matches hidden>'+t('No people match that search.','لا يوجد موظفون مطابقون للبحث.')+'</p>':'<p class="empty">'+t('No employee records are visible here yet.','لا توجد سجلات موظفين متاحة هنا بعد.')+'</p>';
   const manages=sorted(data.managers||[]);
   const edit=canEdit&&people.length?card(L('Change a reporting line','تغيير خط الإشراف'),'<p class="org-help">'+t('Choose a direct manager with an eligible workspace account. Changing a reporting line can also change which employee records a manager can see.','اختر مديرًا مباشرًا لديه حساب مؤهل. قد يؤدي تغيير خط الإشراف أيضًا إلى تغيير سجلات الموظفين التي يطّلع عليها المدير.')+'</p>'+form('set-manager','<div class="form-grid">'+select('employeeId',L('Employee','الموظف'),L('Choose an employee','اختر موظفًا'),personOpts,'',true)+select('managerUserId',L('New direct manager','المدير المباشر الجديد'),L('Choose a reporting line','اختر خط الإشراف'),[['none',L('No direct manager','بدون مدير مباشر')],...manages.map(r=>[r.id,r.name])],'',true)+'</div>',L('Save reporting line','حفظ خط الإشراف'))):'';
   return heading(m,aBtn(L('View departments','عرض الأقسام'),'departments','ghost'))+scope+truncated+'<div class="stats org-stats">'+count(people.length,L('People in view','الموظفون في نطاق العرض'),'employees')+count(children.size,L('People with direct reports','الموظفون الذين لديهم مرؤوسون'),'hierarchy')+count(people.filter(r=>r.managerEmployeeId&&byId.has(r.managerEmployeeId)).length,L('Visible reporting lines','خطوط الإشراف الظاهرة'),'reports')+'</div>'+card(L('Reporting lines','خطوط الإشراف'),filter+chart)+edit;
  }
  const {out,byId,children}=forest(depts,'parentId'), personMap=new Map(people.map(p=>[p.id,p]));
  const labelField=(name,label,max,value='',required=false)=>'<label class="field">'+h(label)+'<input name="'+name+'" maxlength="'+max+'" value="'+h(value)+'"'+(required?' required':'')+'></label>';
  const depthOptions=(d)=>{
   if(!d)return deptOpts;
   const blocked=new Set([d.id]), stack=[d.id];while(stack.length){for(const x of children.get(stack.pop())||[])if(!blocked.has(x.id)){blocked.add(x.id);stack.push(x.id)}}
   return deptOpts.filter(([id])=>!blocked.has(id));
  };
  const fields=(d={})=>'<div class="form-grid">'+labelField('name',L('Department name','اسم القسم'),100,d.name,true)+labelField('code',L('Code (optional)','الرمز (اختياري)'),32,d.code)+select('parentId',L('Parent department','القسم الرئيسي'),L('No parent department','بدون قسم رئيسي'),depthOptions(d),d.parentId)+select('leadEmployeeId',L('Department lead','مسؤول القسم'),L('No lead selected','بدون مسؤول'),personOpts,d.leadEmployeeId)+'</div>';
  const create=canEdit?'<div id="org-create">'+card(L('Create a department','إنشاء قسم'),form('create-department',fields(),L('Create department','إنشاء القسم')))+'</div>':'';
  const assignment=canEdit&&people.length&&depts.length?card(L('Assign an employee','تعيين موظف إلى قسم'),'<p class="org-help">'+t('Use “Unassigned” to remove the selected employee from their department.','اختر «غير معيّن» لإزالة الموظف المحدد من القسم.')+'</p>'+form('assign-department','<div class="form-grid">'+select('employeeId',L('Employee','الموظف'),L('Choose an employee','اختر موظفًا'),personOpts,'',true)+select('departmentId',L('Department','القسم'),L('Choose a department','اختر قسمًا'),[['none',L('Unassigned','غير معيّن')],...deptOpts],'',true)+'</div>',L('Save department assignment','حفظ التعيين إلى القسم'))):'';
  const deptList=depts.length?'<ol class="org-tree" aria-label="'+t('Department structure','هيكل الأقسام')+'">'+out.map(({r:d,level})=>{
   const lead=personMap.get(d.leadEmployeeId)?.name, parent=byId.get(d.parentId)?.name;
   const blockers=Boolean(d.employeeCount)||children.has(d.id);
   const blocked=blockers?'<p class="fine">'+t('Move assigned employees and child departments before archiving.','انقل الموظفين والأقسام الفرعية قبل الأرشفة.')+'</p>':'';
   const edit=canEdit?'<details class="org-edit"><summary>'+t('Manage department','إدارة القسم')+'<span class="sr">: '+h(d.name)+'</span></summary>'+form('update-department',hidden('id',d.id)+fields(d),L('Save department','حفظ القسم'))+(blockers?blocked:form('archive-department',hidden('id',d.id),L('Archive department','أرشفة القسم'),true))+'</details>':'';
   return '<li class="org-node org-depth-'+Math.min(level,5)+'"><article class="org-dept"><div class="org-person"><span class="avatar" aria-hidden="true">'+icon('departments')+'</span><div class="org-person-name"><h3>'+h(d.name)+(d.code?' <bdi class="org-code">'+h(d.code)+'</bdi>':'')+'</h3><p>'+h(lead?L('Lead: '+lead,'المسؤول: '+lead):L('No lead shown','لا يظهر مسؤول'))+(parent?' · '+h(L('Parent: '+parent,'القسم الرئيسي: '+parent)):'')+'</p></div><span class="org-pill">'+t('Employees','الموظفون')+' <b>'+ph(d.employeeCount??0)+'</b></span></div>'+edit+'</article></li>';
  }).join('')+'</ol>':'<p class="empty">'+t('No departments have been created yet.','لم تُنشأ أقسام بعد.')+'</p>';
  const adopters=legacy.length?card(L('Existing department labels','مسميات الأقسام الحالية'),'<p class="org-help">'+t('These names come from existing employee profiles. Adopting a label sets up a managed department and links its matching employees.','هذه الأسماء مأخوذة من ملفات الموظفين الحالية. يؤدي اعتماد المسمى إلى إنشاء قسم مُدار وربط الموظفين المطابقين به.')+'</p><ul class="org-legacy">'+sorted(legacy).map(d=>'<li><div><strong>'+h(d.name)+'</strong><span class="fine"> · '+ph(d.employeeCount??0)+' '+t('employees','موظفون')+'</span></div>'+(canEdit?form('adopt-department',hidden('name',d.name),L('Adopt label','اعتماد المسمى')):'')+'</li>').join('')+'</ul>'):'';
  return heading(m,aBtn(L('View hierarchy','عرض الهيكل التنظيمي'),'hierarchy','ghost')+(canEdit?'<a class="btn primary" href="#org-create">'+t('New department','قسم جديد')+'</a>':''))+scope+truncated+'<div class="stats org-stats">'+count(depts.length,L('Managed departments','الأقسام المُدارة'),'departments')+count(people.filter(p=>depMap.has(p.departmentId)).length,L('People in managed departments','الموظفون المرتبطون بأقسام مُدارة'),'employees')+count(legacy.length,L('Existing department labels','مسميات الأقسام الحالية'),'hierarchy')+'</div>'+card(L('Department directory','دليل الأقسام'),deptList)+adopters+((create||assignment)?'<div class="cols org-admin-departments">'+create+assignment+'</div>':'');
 }
 function mount({L,doAction,organisation}){
  const page=document.querySelector('#main');
  if(!page)return;
  const search=page.querySelector('[data-org-search]');
  if(search){
   const rows=[...page.querySelectorAll('[data-org-person]')],empty=page.querySelector('[data-org-no-matches]');
   search.addEventListener('input',()=>{const term=search.value.trim().toLocaleLowerCase();let found=0;for(const li of rows){li.hidden=!li.dataset.search.toLocaleLowerCase().includes(term);if(!li.hidden)found++}empty.hidden=found!==0});
  }
  const people=new Map((organisation?.employees||[]).map(r=>[r.id,r]));
  const managers=new Map((organisation?.managers||[]).map(r=>[r.id,r]));
  for(const action of ['set-manager','assign-department']){
   const f=page.querySelector('form[data-org-action="'+action+'"]');
   if(!f)continue;
   const employee=f.elements.namedItem('employeeId'), isManager=action==='set-manager';
   const destination=f.elements.namedItem(isManager?'managerUserId':'departmentId');
   employee.addEventListener('change',()=>{
    const person=people.get(employee.value);
    const current=person?(isManager?person.managerUserId:person.departmentId):'';
    if(isManager){for(const opt of destination.options)opt.disabled=Boolean(person&&managers.get(opt.value)?.employeeId===person.id);}
    const allowed=[...destination.options].some(o=>o.value===current&&!o.disabled);
    destination.value=allowed?current:'';
   });
  }
  page.querySelectorAll('form[data-org-action]').forEach(f=>f.addEventListener('submit',async e=>{
   e.preventDefault();
   const action=f.dataset.orgAction, submit=f.querySelector('button[type=submit]'), error=f.querySelector('.msg-error');
   if(submit.disabled)return;
   if(action==='archive-department'&&!confirm(L('Archive this department?','هل تريد أرشفة هذا القسم؟')))return;
   if(action==='adopt-department'&&!confirm(L('Create a managed department and link employees with this label?','هل تريد إنشاء قسم مُدار وربط الموظفين بهذا المسمى؟')))return;
   const data=Object.fromEntries([...new FormData(f)].map(([k,v])=>[k,String(v).trim()]));
   if(action==='set-manager'&&data.managerUserId==='none')data.managerUserId='';
   if(action==='assign-department'&&data.departmentId==='none')data.departmentId='';
   submit.disabled=true;submit.setAttribute('aria-busy','true');error.textContent='';
   try{await doAction('organisation',action,data)}
   catch(err){error.textContent=L(err.message,'تعذر حفظ التغيير. تأكد من الأسماء والعلاقات والصلاحيات.')}
   finally{submit.disabled=false;submit.removeAttribute('aria-busy')}
  }));
 }
 return {definitions,render,mount};
})();
