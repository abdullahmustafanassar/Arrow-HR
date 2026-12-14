'use strict';
const entityUI=(()=>{
 const definitions={
  entities:['Legal entities','الكيانات القانونية','Maintain the legal employer register and parent-entity relationships.','أدر سجل جهات العمل القانونية والعلاقات بين الكيانات.'],
  positions:['Positions','المناصب','Maintain positions by legal entity and department.','أدر المناصب حسب الكيان القانوني والقسم.'],
  assignments:['Employment assignments','التعيينات الوظيفية','Track current, scheduled and ended position assignments.','تابع التعيينات الوظيفية الحالية والمجدولة والمنتهية.']
 };
 const columns={
  entities:[['name','Entity','الكيان'],['code','Code','الرمز'],['country','Country','الدولة'],['parentName','Parent entity','الكيان الأم'],['activeFrom','Active from','ساري من']],
  positions:[['title','Position','المنصب'],['code','Code','الرمز'],['entityName','Legal entity','الكيان القانوني'],['departmentName','Department','القسم'],['activeFrom','Active from','ساري من']],
  assignments:[['employeeName','Employee','الموظف'],['positionTitle','Position','المنصب'],['entityName','Legal entity','الكيان القانوني'],['departmentName','Department','القسم'],['country','Country','الدولة'],['effectiveFrom','Starts','تاريخ البدء'],['effectiveTo','Ends','تاريخ الانتهاء']]
 };
 const statuses={active:['Active','نشط'],archived:['Archived','مؤرشف'],current:['Current','حالي'],scheduled:['Scheduled','مجدول'],ended:['Ended','منتهٍ'],cancelled:['Cancelled','ملغى']};
 const newNames={entities:['Add legal entity','إضافة كيان قانوني'],positions:['Add position','إضافة منصب'],assignments:['Assign a position','تعيين منصب']};
 const editNames={entities:['Edit legal entity','تعديل كيان قانوني'],positions:['Edit position','تعديل منصب'],assignments:['End assignment','إنهاء التعيين']};
 function render(view,{L,esc,heading,info,card,activePath,admin,canRead}){
  if(!canRead)return heading(view)+info(L('You have no access to this register. An administrator can grant managers read-only access to an individual entity and its positions, but not employment assignments.','ليس لديك صلاحية لهذا السجل. يمكن لمدير النظام منح المديرين صلاحية القراءة لكيان محدد ومناصبه فقط، وليس للتعيينات الوظيفية.'));
  const t=(en,ar)=>esc(L(en,ar)), list=!admin?['active']:view==='assignments'?['current','scheduled','ended','cancelled']:['active','archived'];
  const nav='<nav class="actions entity-tabs" aria-label="'+t('Organisation registers','سجلات المؤسسة')+'">'+Object.entries(definitions).filter(([id])=>admin||id!=='assignments').map(([id,d])=>'<a class="btn sm '+(id===view?'primary':'ghost')+'" href="'+activePath()+'?module='+id+'" data-route="'+id+'"'+(id===view?' aria-current="page"':'')+'>'+t(...d.slice(0,2))+'</a>').join('')+'</nav>';
  return heading(view)+'<section id="entity-page">'+nav+(admin?(view==='entities'?'<p><a class="btn sm" href="'+activePath()+'?module=entity-access" data-route="entity-access">'+t('Manage entity access','إدارة الوصول للكيانات')+'</a></p>':''):info(L('Your read-only access covers only the entity explicitly granted to you and its positions. It does not include other entities, subsidiaries, employee assignments, or payroll.','تقتصر صلاحية القراءة على الكيان الممنوح لك صراحةً ومناصبه فقط. ولا تشمل كيانات أخرى أو الشركات التابعة أو تعيينات الموظفين أو الرواتب.')))+info(L('These records describe employment structure. They do not change access permissions, workspace policy or payroll.','تصف هذه السجلات الهيكل الوظيفي، ولا تُغيّر صلاحيات الوصول أو سياسة مساحة العمل أو الرواتب.'))+
   card(t(...definitions[view].slice(0,2)),'<form class="entity-filters" id="entity-filters"><label class="field">'+t('Search register','البحث في السجل')+'<input name="q" type="search" maxlength="120" autocomplete="off"></label><label class="field">'+t('Status','الحالة')+'<select name="status"><option value="all">'+t('All statuses','كل الحالات')+'</option>'+list.map(k=>'<option value="'+k+'">'+t(...statuses[k])+'</option>').join('')+'</select></label><button class="btn" type="submit">'+t('Search','بحث')+'</button></form><div class="entity-new"><button type="button" class="btn primary" id="entity-create" hidden>'+t(...newNames[view])+'</button></div><p id="entity-status" role="status" aria-live="polite">'+t('Loading register…','جارٍ تحميل السجل…')+'</p><div id="entity-results" aria-busy="true"></div>')+'</section>';
 }
 function mount(view,{L,esc,api,flash,arabic,date,field,dialog,modal,entityDepartments,employeeLabel,admin}){
  const page=document.querySelector('#entity-page');if(!page)return;
  const t=(en,ar)=>esc(L(en,ar)), query=s=>page.querySelector(s), results=query('#entity-results'), status=query('#entity-status'), create=query('#entity-create'), filter=query('#entity-filters');
  const routeParams=new URLSearchParams(location.search);
  const entityId=view!=='entities'?routeParams.get('entityId')||'':'';
  const employeeId=view==='assignments'?routeParams.get('employeeId')||'':'';
  if(entityId||employeeId)filter.insertAdjacentHTML('afterend','<p class="fine entity-context">'+t('Showing a linked subset of this register.','تُعرض مجموعة مرتبطة من هذا السجل.')+' <a href="'+esc(location.pathname)+'?module='+view+'">'+t('Clear linked filter','مسح مرشح الربط')+'</a></p>');
  const locale=arabic?'ar-EG':'en-GB', employeeHeading=['Employee','الموظف'];
  let canEdit=false,today='',items=[],prev=[],cursor='',next='',serial=0;
  const error=e=>e.status===403?L('You do not have permission to access this register.','ليس لديك صلاحية الوصول إلى هذا السجل.'):L(e.message||'The request failed.','تعذّر إكمال الطلب. راجع البيانات أو الصلاحيات ثم أعد المحاولة.');
  const button=(op,label,id)=>'<button type="button" class="btn sm'+(op==='archive'?' danger':'')+'" data-entity-op="'+op+'" data-record="'+esc(id)+'">'+t(...label)+'</button>';
  const related=(view,id,label)=>'<a class="btn sm ghost" href="'+esc(location.pathname)+'?module='+view+'&amp;entityId='+encodeURIComponent(id)+'">'+t(...label)+'</a>';
  function draw(){
   const showActions=admin||view==='entities';
   const visibleColumns=columns[view].filter(([key])=>admin||!['departmentName','parentName'].includes(key));
   const heading=visibleColumns.map(([,en,ar])=>'<th scope="col">'+t(en,ar)+'</th>').join('')+'<th scope="col">'+t('Status','الحالة')+'</th>'+(showActions?'<th scope="col">'+t('Actions','الإجراءات')+'</th>':'');
   results.innerHTML=items.length?'<div class="scroll entity-scroll" role="region" tabindex="0" aria-label="'+t(...definitions[view].slice(0,2))+'"><table><thead><tr>'+heading+'</tr></thead><tbody>'+items.map(r=>'<tr>'+visibleColumns.map(([key],i)=>{
    const val=r[key];let text=val?'<bdi>'+esc(val)+'</bdi>':'—';
    if(val&&['activeFrom','effectiveFrom','effectiveTo'].includes(key))text='<time datetime="'+esc(val)+'">'+date(val)+'</time>';
    if(key==='country'&&val&&/^[A-Z]{2}$/.test(val)){try{text=esc(new Intl.DisplayNames([locale],{type:'region'}).of(val))+' <bdi>'+esc(val)+'</bdi>'}catch{}}
    return i===0?'<th scope="row" class="entity-name">'+text+'</th>':'<td>'+text+'</td>';
   }).join('')+'<td><span class="badge '+(r.status==='active'||r.status==='current'?'good':r.status==='scheduled'?'warn':'')+'">'+t(...(statuses[r.status]||[r.status,r.status]))+'</span></td>'+(showActions?'<td><div class="actions">'+
    (view==='entities'?related('positions',r.id,['View positions','عرض المناصب'])+(admin?related('assignments',r.id,['View assignments','عرض التعيينات']):''):'')+(!canEdit?'':view==='assignments'?(['current','scheduled'].includes(r.status)?button('end',editNames.assignments,r.id)+(r.status==='scheduled'?button('cancel-assignment',['Cancel scheduled assignment','إلغاء التعيين المجدول'],r.id):''):''):(r.status==='active'?button('edit',editNames[view],r.id)+button('archive',['Archive','أرشفة'],r.id):''))+'</div></td>':'')+'</tr>').join('')+'</tbody></table></div>':'<p class="empty">'+t('No records match these filters.','لا توجد سجلات مطابقة لهذه المرشحات.')+'</p>';
   if(prev.length||next)results.insertAdjacentHTML('beforeend','<div class="table-meta"><span>'+t('Page','صفحة')+' '+new Intl.NumberFormat(locale).format(prev.length+1)+'</span><div class="actions"><button class="btn sm" type="button" data-entity-page="prev"'+(prev.length?'':' disabled')+'>'+t('Previous','السابق')+'</button><button class="btn sm" type="button" data-entity-page="next"'+(next?'':' disabled')+'>'+t('Next','التالي')+'</button></div></div>');
  }
  async function load(focus=false){
   const mark=++serial, params=new URLSearchParams(new FormData(filter));params.set('view',view);params.set('limit','25');if(entityId)params.set('entityId',entityId);if(employeeId)params.set('employeeId',employeeId);if(cursor)params.set('cursor',cursor);
   status.textContent=L('Loading register…','جارٍ تحميل السجل…');results.setAttribute('aria-busy','true');results.replaceChildren();create.hidden=true;
   try{
    const data=await api('legal-entities?'+params);if(mark!==serial||!page.isConnected)return;
    items=data.items||[];today=data.today||'';next=data.nextCursor||'';canEdit=admin&&data.canEdit!==false;draw();create.hidden=!canEdit;
    status.textContent=items.length?L('Showing '+items.length+' records on this page.','عدد السجلات في هذه الصفحة: '+new Intl.NumberFormat(locale).format(items.length)):L('No records on this page.','لا توجد سجلات في هذه الصفحة.');
   }catch(e){
    if(mark!==serial||!page.isConnected)return;status.textContent=error(e);results.replaceChildren();
    if(e.status!==403)results.innerHTML='<button type="button" class="btn sm" data-entity-retry>'+t('Try again','أعد المحاولة')+'</button>';
   }finally{if(mark===serial&&page.isConnected){results.setAttribute('aria-busy','false');if(focus){status.tabIndex=-1;status.focus()}}}
  }
  function lookup(key,label,current,currentName,type,required=false,exclude=''){
   return '<fieldset class="entity-lookup" data-entity-lookup="'+type+'" data-exclude="'+esc(exclude)+'"><legend>'+t(...label)+(required?' *':'')+'</legend><input type="hidden" name="'+key+'" value="'+esc(current||'')+'"><p class="entity-chosen" aria-live="polite">'+esc(currentName||L(required?'Choose a record.':'None selected.',required?'اختر سجلًا.':'لا يوجد اختيار.'))+'</p>'+
    '<details><summary>'+t('Find a record','البحث عن سجل')+'</summary><label class="field">'+t('Name, code or exact ID','الاسم أو الرمز أو المعرف الدقيق')+'<input type="search" maxlength="120" autocomplete="off" data-entity-lookup-q></label><div class="actions"><button class="btn sm" type="button" data-entity-lookup-search>'+t('Search','بحث')+'</button>'+(!required?'<button class="btn sm ghost" type="button" data-entity-clear>'+t('Clear selection','إلغاء الاختيار')+'</button>':'')+'</div><div aria-live="polite" data-entity-lookup-results></div></details></fieldset>';
  }
  function mountLookup(root){
   const key=root.querySelector('input[type="hidden"]'), chosen=root.querySelector('.entity-chosen'), details=root.querySelector('details'), q=root.querySelector('[data-entity-lookup-q]'), out=root.querySelector('[data-entity-lookup-results]');
   const type=root.dataset.entityLookup;let nextPage='',stamp=0,qValue='',opened=false, shown=[];
   async function list(append=false){
    const id=++stamp;
    if(!append){qValue=q.value.trim();shown=[];nextPage=''}
    const params=new URLSearchParams({q:qValue,limit:'25',status:'active'});if(nextPage)params.set('cursor',nextPage);
    out.textContent=L('Searching…','جارٍ البحث…');
    try{
     const data=await (type==='employee'?api('employees?'+params):api('legal-entities?'+params+'&view='+type));
     if(id!==stamp||!root.isConnected)return;
     shown.push(...(data.items||[]).filter(r=>r.id!==root.dataset.exclude));
     nextPage=data.nextCursor||'';
     const label=r=>type==='employee'?(r.name||employeeLabel(r)):r.name||r.title;
     out.innerHTML=(shown.length?'<ul class="entity-options">'+shown.map(r=>'<li><button class="btn sm ghost" data-entity-choice="'+esc(r.id)+'" type="button"><bdi>'+esc(label(r))+'</bdi>'+(r.code?' <bdi>· '+esc(r.code)+'</bdi>':'')+(type==='positions'&&r.entityName?' <bdi>· '+esc(r.entityName)+'</bdi>':'')+'</button></li>').join('')+'</ul>':'<p class="fine">'+t('No matching records.','لا توجد سجلات مطابقة.')+'</p>')+(nextPage?'<button class="btn sm" type="button" data-entity-lookup-more>'+t('More results','نتائج إضافية')+'</button>':'');
    }catch(e){if(id===stamp&&root.isConnected)out.textContent=error(e)}
   }
   details.addEventListener('toggle',()=>{if(details.open&&!opened){opened=true;list()}});
   q.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();list()}});
   root.addEventListener('click',e=>{
    if(e.target.closest('[data-entity-lookup-search]'))list();
    if(e.target.closest('[data-entity-lookup-more]'))list(true);
    const choice=e.target.closest('[data-entity-choice]');
    if(choice||e.target.closest('[data-entity-clear]')){
     key.value=choice?.dataset.entityChoice||'';
     chosen.textContent=choice?.textContent.trim()||L('None selected.','لا يوجد اختيار.');
     details.open=false;details.querySelector('summary')?.focus();
    }
   });
  }
  const staticValue=(label,value)=>'<div class="field"><span>'+t(...label)+'</span><strong>'+esc(value||'—')+'</strong></div>';
  function editor(op,row){
   const r=row||{}, editing=op==='edit', country=['Country code (ISO, e.g. EG)','رمز الدولة (مثل EG)'], active=['Active from','ساري من'];
   const f=(key,[en,ar],o)=>field(key,L(en,ar),o), name=['Name','الاسم'], code=['Code','الرمز'], pos=['Position','المنصب'];
   let body='', action='', title=editing?editNames[view]:newNames[view];
   if(op==='archive'){
    title=['Archive record','أرشفة السجل'];action=view==='entities'?'archive-entity':'archive-position';
    body='<p>'+t('Archive this record? Its history remains visible. The server will refuse this if active records still depend on it.','هل تريد أرشفة هذا السجل؟ سيظل تاريخه ظاهرًا. سيرفض الخادم الأرشفة إذا كانت هناك سجلات نشطة مرتبطة به.')+'</p>'+staticValue(name,r.name||r.title);
   }else if(op==='cancel-assignment'){
    title=['Cancel scheduled assignment','إلغاء التعيين المجدول'];action='cancel-assignment';
    body='<p>'+t('Cancel this future assignment? Its cancelled record will remain in the history.','هل تريد إلغاء هذا التعيين المستقبلي؟ سيبقى السجل الملغى في التاريخ.')+'</p>'+staticValue(employeeHeading,r.employeeName)+staticValue(pos,r.positionTitle);
   }else if(op==='end'){
    title=editNames[view];action='end-assignment';
    body=staticValue(employeeHeading,r.employeeName)+staticValue(pos,r.positionTitle)+f('effectiveTo',['Last day in this position','آخر يوم في المنصب'],{type:'date',value:r.effectiveTo||((r.effectiveFrom||'')>today?r.effectiveFrom:today),required:true});
   }else if(view==='entities'){
    action=editing?'update-entity':'create-entity';
    body='<div class="form-grid">'+f('name',name,{value:r.name,max:120,required:true})+f('code',code,{value:r.code,max:32,required:true})+
     (r.canChangeCountry===false?staticValue(country,r.country)+hidden('country',r.country):f('country',country,{value:r.country||'EG',max:2,min:2,required:true}))+(r.canChangeActiveFrom===false?staticValue(active,r.activeFrom)+hidden('activeFrom',r.activeFrom):f('activeFrom',active,{value:r.activeFrom,type:'date'}))+'</div>'+
     lookup('parentId',['Parent legal entity (optional)','الكيان القانوني الأم (اختياري)'],r.parentId,r.parentName,'entities',false,r.id);
   }else if(view==='positions'){
    action=editing?'update-position':'create-position';
    body='<div class="form-grid">'+f('title',['Position title','المسمى الوظيفي'],{value:r.title,max:120,required:true})+f('code',code,{value:r.code,max:32,required:true})+
     (r.canChangeStructure===false?staticValue(active,r.activeFrom)+hidden('activeFrom',r.activeFrom):f('activeFrom',active,{value:r.activeFrom,type:'date'}))+
     (r.canChangeStructure===false?staticValue(['Department','القسم'],r.departmentName)+hidden('departmentId',r.departmentId):f('departmentId',['Department (optional)','القسم (اختياري)'],{value:r.departmentId,options:[['',L('None','لا يوجد')],...(r.departmentId&&!entityDepartments.some(x=>x.id===r.departmentId)?[[r.departmentId,r.departmentName||r.departmentId]]:[]),...entityDepartments.map(d=>[d.id,d.name])]}))+'</div>'+
     (editing?staticValue(['Legal entity','الكيان القانوني'],r.entityName)+hidden('entityId',r.entityId):lookup('entityId',['Legal entity','الكيان القانوني'],null,null,'entities',true));
   }else{
    action='assign-position';
    body=lookup('employeeId',employeeHeading,null,null,'employee',true)+lookup('positionId',pos,null,null,'positions',true)+
     '<div class="form-grid">'+f('effectiveFrom',['First day in position','أول يوم في المنصب'],{value:today,type:'date',required:true})+f('effectiveTo',['Last day (optional)','آخر يوم (اختياري)'],{type:'date'})+'</div><p class="fine">'+t('The start date cannot be in the past. End any overlapping assignment first.','لا يمكن أن يكون تاريخ البدء في الماضي. أنهِ أي تعيين متداخل أولًا.')+'</p>';
   }
   const labels=op==='archive'?['Archive record','أرشفة السجل']:op==='end'?editNames.assignments:op==='cancel-assignment'?title:['Save record','حفظ السجل'];
   dialog(L(...title),'<form class="form" id="entity-editor">'+body+'<p class="msg-error" role="alert"></p><div class="form-end"><button type="button" class="btn" data-cmd="close-dialog">'+t('Cancel','إلغاء')+'</button><button type="submit" class="btn '+(['archive','cancel-assignment'].includes(op)?'danger':'primary')+'">'+t(...labels)+'</button></div></form>');
   const form=modal.querySelector('#entity-editor');form.querySelectorAll('[data-entity-lookup]').forEach(mountLookup);
   form.addEventListener('submit',async e=>{
    e.preventDefault();
    const msg=form.querySelector('[role="alert"]'),submit=form.querySelector('[type="submit"]'), data=Object.fromEntries(new FormData(form));
    if(r.id)data.id=r.id;if(!data.activeFrom)delete data.activeFrom;if(data.country)data.country=data.country.trim().toUpperCase();
    msg.textContent='';
    if((action==='assign-position'&&(!data.employeeId||!data.positionId))||(action==='create-position'&&!data.entityId)){msg.textContent=L('Choose the required linked records.','اختر السجلات المرتبطة المطلوبة.');return}
    if(data.effectiveTo&&data.effectiveFrom&&data.effectiveTo<data.effectiveFrom){msg.textContent=L('End date cannot precede the start date.','لا يمكن أن يسبق تاريخ الانتهاء تاريخ البدء.');return}
    submit.disabled=true;
    try{
     await api('action',{module:'legal-entities',action,data});
     if(form.isConnected&&modal.open)modal.close();
     if(page.isConnected){flash(L('Record saved.','تم حفظ السجل.'));load(true)}
    }catch(e){if(form.isConnected)msg.textContent=error(e)}finally{submit.disabled=false}
   });
  }
  const hidden=(k,v)=>'<input type="hidden" name="'+k+'" value="'+esc(v||'')+'">';
  filter.addEventListener('submit',e=>{e.preventDefault();cursor='';prev=[];load(true)});
  filter.elements.status.addEventListener('change',()=>{cursor='';prev=[];load()});
  create.addEventListener('click',()=>editor('new'));
  results.addEventListener('click',e=>{
   if(e.target.closest('[data-entity-retry]'))return load(true);
   const p=e.target.closest('[data-entity-page]'), op=e.target.closest('[data-entity-op]');
   if(p?.dataset.entityPage==='next'&&next){prev.push(cursor);cursor=next;return load(true)}
   if(p?.dataset.entityPage==='prev'&&prev.length){cursor=prev.pop();return load(true)}
   if(op){const r=items.find(x=>x.id===op.dataset.record);if(r)editor(op.dataset.entityOp,r)}
  });
  load();
 }
 return {definitions,render,mount};
})();
