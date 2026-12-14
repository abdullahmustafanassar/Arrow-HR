'use strict';
const entityAccessUI=(()=>{
 const definition=['Legal entity access','الوصول للكيانات القانونية','Review and manage read-only entity grants for managers.','راجع صلاحيات القراءة الممنوحة للمديرين وأدرها.'];
 function render({L,esc,heading,info,card,activePath,admin}){
  if(!admin)return heading('entity-access')+info(L('Only workspace administrators manage legal entity access.','يدير صلاحيات الوصول للكيانات القانونية مديرو مساحة العمل فقط.'));
  const t=(e,a)=>esc(L(e,a));
  return heading('entity-access')+'<section id="entity-access-page"><div class="actions entity-tabs"><a class="btn sm ghost" href="'+activePath()+'?module=entities" data-route="entities">'+t('Back to legal entities','العودة إلى الكيانات القانونية')+'</a></div>'+
   info(L('A grant lets one active manager read one active legal entity and its positions. Child entities, employee assignments, payroll, and other permissions are not included. Revoke the current grant before switching entities.','يتيح التفويض لمدير نشط قراءة كيان قانوني نشط واحد ومناصبه. لا يشمل الكيانات التابعة أو تعيينات الموظفين أو الرواتب أو أي صلاحيات أخرى. ألغِ التفويض الحالي قبل تغيير الكيان.'))+
   card(L('Manager access grants','صلاحيات المديرين'),'<div class="actions entity-tabs"><label class="field">'+t('Grant status','حالة التفويض')+'<select id="entity-grant-status"><option value="active">'+t('Active','نشط')+'</option><option value="all">'+t('All grants','كل التفويضات')+'</option><option value="revoked">'+t('Revoked','ملغى')+'</option></select></label><button type="button" id="entity-grant-create" class="btn primary" hidden>'+t('Grant read-only access','منح صلاحية قراءة')+'</button></div><p id="entity-grant-live" role="status" aria-live="polite"></p><div id="entity-grant-results" aria-busy="true"></div>')+'</section>';
 }
 function mount({L,esc,api,flash,arabic,date,dialog,modal}){
  const page=document.querySelector('#entity-access-page');if(!page)return;
  const t=(e,a)=>esc(L(e,a)), q=s=>page.querySelector(s);
  const rows=q('#entity-grant-results'), live=q('#entity-grant-live'), create=q('#entity-grant-create'), filter=q('#entity-grant-status');
  let items=[],current='',stack=[],next='',serial=0,canManage=false;
  const error=e=>e?.status===403?L('You do not have permission to manage access.','ليس لديك صلاحية إدارة الوصول.'):L(e.message||'The request could not be completed.','تعذّر إكمال الطلب. راجع الاختيارات ثم حاول مجددًا.');
  const fmt=(v)=>v?'<time datetime="'+esc(v)+'">'+date(v)+'</time>':'—';
  async function load(focus=false){
   const stamp=++serial, qp=new URLSearchParams({status:filter.value,limit:'25'});if(current)qp.set('cursor',current);
   create.hidden=true;rows.setAttribute('aria-busy','true');rows.replaceChildren();live.textContent=L('Loading grants…','جارٍ تحميل التفويضات…');
   try{
    const data=await api('legal-entity-access?'+qp);if(stamp!==serial||!page.isConnected)return;
    canManage=data.canManage===true;items=data.items||[];next=data.nextCursor||'';
    live.textContent=canManage?L('Grant and revocation history is retained.','يُحفظ سجل منح الصلاحيات وإلغائها.'):'';
    create.hidden=!canManage;
    rows.innerHTML=items.length?'<div class="scroll entity-scroll" role="region" tabindex="0" aria-label="'+t('Access grants','تفويضات الوصول')+'"><table><thead><tr>'+[['Manager','المدير'],['Legal entity','الكيان القانوني'],['Status','الحالة'],['Granted','تاريخ المنح'],['Revoked','تاريخ الإلغاء'],['Actions','الإجراءات']].map(a=>'<th scope="col">'+t(...a)+'</th>').join('')+'</tr></thead><tbody>'+items.map(r=>'<tr><th scope="row" class="entity-name"><bdi>'+esc(r.managerName)+'</bdi></th><td><bdi>'+esc(r.entityName)+'</bdi></td><td><span class="badge '+(r.status==='active'?'good':'')+'">'+(r.status==='active'?t('Active','نشط'):t('Revoked','ملغى'))+'</span></td><td>'+fmt(r.grantedAt)+'</td><td>'+fmt(r.revokedAt)+'</td><td>'+(canManage&&r.status==='active'?'<button class="btn sm danger" type="button" data-revoke-id="'+esc(r.id)+'">'+t('Revoke grant','إلغاء التفويض')+'</button>':'')+'</td></tr>').join('')+'</tbody></table></div>':'<p class="empty">'+t('No grants match this status.','لا توجد تفويضات مطابقة لهذه الحالة.')+'</p>';
    if(stack.length||next)rows.insertAdjacentHTML('beforeend','<div class="table-meta"><span>'+t('Page','صفحة')+' '+new Intl.NumberFormat(arabic?'ar-EG':'en').format(stack.length+1)+'</span><div class="actions"><button type="button" class="btn sm" data-access-page="prev"'+(stack.length?'':' disabled')+'>'+t('Previous','السابق')+'</button><button type="button" class="btn sm" data-access-page="next"'+(next?'':' disabled')+'>'+t('Next','التالي')+'</button></div></div>');
   }catch(e){if(stamp===serial&&page.isConnected){live.textContent=error(e);if(e.status!==403)rows.innerHTML='<button type="button" class="btn sm" data-access-retry>'+t('Try again','أعد المحاولة')+'</button>'}}
   finally{if(stamp===serial&&page.isConnected){rows.setAttribute('aria-busy','false');if(focus){live.tabIndex=-1;live.focus()}}}
  }
  const selectMarkup=(type,label)=>'<fieldset class="entity-lookup" data-access-lookup="'+type+'"><legend>'+t(...label)+'</legend><input type="hidden" name="'+type+'Id"><p class="entity-chosen" aria-live="polite">'+t('Nothing selected.','لم يتم الاختيار.')+'</p><details><summary>'+t('Find a record','البحث عن سجل')+'</summary><label class="field">'+(type==='manager'?t('Manager name or exact account ID','اسم المدير أو معرّف الحساب الدقيق'):t('Entity name, code or exact ID','اسم الكيان أو رمزه أو معرفه الدقيق'))+'<input type="search" maxlength="120" autocomplete="off"></label><button type="button" class="btn sm" data-access-search>'+t('Search','بحث')+'</button><div data-access-options aria-live="polite"></div></details></fieldset>';
  function picker(root){
   const type=root.dataset.accessLookup, details=root.querySelector('details'), input=root.querySelector('[type=search]'), hidden=root.querySelector('[type=hidden]'), status=root.querySelector('.entity-chosen'), options=root.querySelector('[data-access-options]');
   let serial=0,found=[],cursor='',query='',opened=false;
   async function list(more=false){
    const stamp=++serial;if(!more){cursor='';query=input.value.trim();found=[]}
    const params=new URLSearchParams({q:query,limit:'25'});if(cursor)params.set('cursor',cursor);
    const path=type==='manager'?'legal-entity-access?view=managers&':'legal-entities?view=entities&status=active&';
    options.textContent=L('Searching…','جارٍ البحث…');
    try{
     const result=await api(path+params);if(stamp!==serial||!root.isConnected)return;
     found.push(...(result.items||[]));cursor=result.nextCursor||'';
     options.innerHTML=(found.length?'<ul class="entity-options">'+found.map(r=>'<li><button type="button" class="btn ghost sm" data-access-choice="'+esc(r.id)+'"><bdi>'+esc(r.name)+'</bdi>'+(r.code?' <bdi>· '+esc(r.code)+'</bdi>':'')+'</button></li>').join('')+'</ul>':'<p class="fine">'+t('No eligible records match.','لا توجد سجلات مؤهلة مطابقة.')+'</p>')+(cursor?'<button type="button" class="btn sm" data-access-more>'+t('More results','نتائج إضافية')+'</button>':'');
    }catch(e){if(stamp===serial&&root.isConnected)options.textContent=error(e)}
   }
   details.addEventListener('toggle',()=>{if(details.open&&!opened){opened=true;list()}});
   input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();list()}});
   root.addEventListener('click',e=>{
    if(e.target.closest('[data-access-search]'))list();
    if(e.target.closest('[data-access-more]'))list(true);
    const choice=e.target.closest('[data-access-choice]');
    if(choice){hidden.value=choice.dataset.accessChoice;status.textContent=choice.textContent.trim();details.open=false;details.querySelector('summary').focus();root.dispatchEvent(new Event('access-selection',{bubbles:true}))}
   });
  }
  function edit(r=null){
   if(!canManage)return;
   const action=r?'revoke':'grant';
   const title=r?['Revoke read-only access','إلغاء صلاحية القراءة']:['Grant read-only access','منح صلاحية قراءة'];
   const selection=r?'<p>'+t('This manager will no longer be able to open the entity or its positions in the portal. The revocation remains in the access history.','لن يتمكن هذا المدير بعد الآن من فتح الكيان أو مناصبه في البوابة. سيُحفظ الإلغاء في سجل الوصول.')+'</p><dl class="detail"><dt>'+t('Manager','المدير')+'</dt><dd><bdi>'+esc(r.managerName)+'</bdi></dd><dt>'+t('Legal entity','الكيان القانوني')+'</dt><dd><bdi>'+esc(r.entityName)+'</bdi></dd></dl>':selectMarkup('manager',['Eligible manager','المدير المؤهل'])+selectMarkup('entity',['Legal entity','الكيان القانوني'])+'<p>'+t('This grant is read-only for the selected entity and its positions. It does not include any children, assignments or payroll.','يقتصر التفويض على قراءة الكيان المحدد ومناصبه، ولا يشمل الكيانات التابعة أو التعيينات أو الرواتب.')+'</p>';
   dialog(L(...title),'<form class="form" id="entity-grant-form">'+selection+'<label class="field inline"><input type="checkbox" name="confirm" required>'+t('I confirm this exact change to access.','أؤكد هذا التغيير المحدد في صلاحيات الوصول.')+'</label><p class="msg-error" role="alert"></p><div class="form-end"><button class="btn" type="button" data-cmd="close-dialog">'+t('Cancel','إلغاء')+'</button><button class="btn '+(r?'danger':'primary')+'" type="submit">'+t(...title)+'</button></div></form>');
   const form=modal.querySelector('#entity-grant-form');form.querySelectorAll('[data-access-lookup]').forEach(picker);
   form.addEventListener('access-selection',()=>{form.elements.confirm.checked=false});
   form.addEventListener('submit',async e=>{
    e.preventDefault();
    const data=r?{id:r.id,confirm:form.elements.confirm.checked}:{entityId:form.elements.entityId.value,managerId:form.elements.managerId.value,confirm:form.elements.confirm.checked};
    const submit=form.querySelector('[type=submit]'), msg=form.querySelector('[role=alert]');
    msg.textContent='';
    if(!r&&(!data.entityId||!data.managerId)){msg.textContent=L('Choose both the manager and the legal entity.','اختر المدير والكيان القانوني.');return}
    submit.disabled=true;
    try{
     await api('action',{module:'legal-entity-access',action,data});
     if(form.isConnected&&modal.open)modal.close();
     if(page.isConnected){flash(r?L('Access revoked.','تم إلغاء صلاحية الوصول.'):L('Read-only access granted.','تم منح صلاحية القراءة.'));current='';stack=[];load(true)}
    }catch(e){if(form.isConnected)msg.textContent=error(e)}finally{submit.disabled=false}
   });
  }
  filter.addEventListener('change',()=>{stack=[];current='';load()});
  create.addEventListener('click',()=>edit());
  rows.addEventListener('click',e=>{
   const action=e.target.closest('[data-revoke-id]');
   if(action){const r=items.find(i=>i.id===action.dataset.revokeId);if(r?.status==='active')edit(r)}
   else if(e.target.closest('[data-access-retry]'))load(true);
   else if(e.target.closest('[data-access-page=next]')&&next){stack.push(current);current=next;load(true)}
   else if(e.target.closest('[data-access-page=prev]')&&stack.length){current=stack.pop();load(true)}
  });
  load();
 }
 return {definition,render,mount};
})();
