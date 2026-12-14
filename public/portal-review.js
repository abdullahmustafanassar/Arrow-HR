'use strict';
const reviewUI=(()=>{
 const definitions={
  'payroll-review':['Payroll review','مراجعة الرواتب','Read locked payroll estimates for this workspace. No approval, editing or payment access.','اطّلع على تقديرات الرواتب المقفلة في مساحة العمل دون اعتماد أو تعديل أو صرف.'],
  'access-audit':['Access audit','تدقيق الصلاحيات','Review account, permission and settings changes for this workspace.','راجع تغييرات الحسابات والصلاحيات والإعدادات في مساحة العمل.']
 };
 function render(m,{L,esc,heading,card,info,allowed}){
  return heading(m)+(allowed?card(L('Read-only register','سجل للقراءة فقط'),'<p id="review-status" role="status"></p><div id="review-results" aria-busy="true"></div>'):info(L('Your account does not have this permission.','لا يملك حسابك هذه الصلاحية.'),true));
 }
 function mount(m,{L,esc,api,date,money}){
  const box=document.querySelector('#review-results'),status=document.querySelector('#review-status');
  if(!box||!status)return;
  let cursor='',next='',previous=[];
  const t=(en,ar)=>esc(L(en,ar)),pay=m==='payroll-review';
  const events={'set-role:employee':['Set employee role','تعيين دور الموظف'],'set-role:manager':['Set manager role','تعيين دور المدير'],'set-role:admin':['Set administrator role','تعيين دور مدير النظام'],deactivate:['Disabled account','تعطيل الحساب'],reactivate:['Reactivated account','إعادة تفعيل الحساب'],'grant:payroll-review':['Granted payroll review','منح مراجعة الرواتب'],'revoke:payroll-review':['Removed payroll review','إزالة مراجعة الرواتب'],'grant:access-audit':['Granted access audit','منح تدقيق الصلاحيات'],'revoke:access-audit':['Removed access audit','إزالة تدقيق الصلاحيات']};
  const areas={users:['Accounts','الحسابات'],'workspace-access':['Specialist permissions','صلاحيات المتخصصين'],'legal-entity-access':['Entity access','صلاحيات الكيانات'],settings:['Settings','الإعدادات']};
  const term=(dictionary,k)=>Object.hasOwn(dictionary,k)?t(...dictionary[k]):esc(k);
  const cols=pay?[['Estimate','التقدير'],['Period','الفترة'],['Base','الأساسي'],['Allowances','البدلات'],['Deductions','الاستقطاعات'],['Net estimate','صافي التقدير']]:[['Change','التغيير'],['Area','المجال'],['Actor ID','معرّف المنفّذ'],['Target ID','معرّف الهدف'],['Date','التاريخ']];
  async function load(focus){
   box.replaceChildren();box.setAttribute('aria-busy','true');
   status.textContent=L('Loading records…','جارٍ تحميل السجلات…');
   try{
    const data=await api(m+(cursor?'?'+new URLSearchParams({cursor}):''));
    if(!box.isConnected)return;
    next=data.nextCursor||'';
    box.innerHTML='<div class="scroll" tabindex="0" aria-label="'+t('Scrollable register','سجل قابل للتمرير')+'"><table><thead><tr>'+cols.map(c=>'<th scope="col">'+t(...c)+'</th>').join('')+'</tr></thead><tbody>'+
      data.items.map(r=>'<tr>'+(pay?[esc(r.title),esc(r.period),...['base','allowances','deductions','net'].map(k=>money(r[k],r.currency))]:[term(events,r.action),term(areas,r.module),esc(r.actor),esc(r.target),date(r.at)]).map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
      '<div class="table-meta"><span>'+t('Page','الصفحة')+' '+(previous.length+1)+'</span><div class="actions"><button type="button" class="btn sm" data-review-page="prev" '+(!previous.length?'disabled':'')+'>'+t('Previous','السابق')+'</button><button type="button" class="btn sm" data-review-page="next" '+(!next?'disabled':'')+'>'+t('Next','التالي')+'</button></div></div>';
    status.textContent=data.items.length?L('Records on this page: ','السجلات في هذه الصفحة: ')+data.items.length:L('No records to review yet.','لا توجد سجلات للمراجعة بعد.');
    if(focus)box.querySelector('.scroll')?.focus();
   }catch(e){
    if(box.isConnected)status.textContent=e.status===401?L('Sign in again to continue.','سجّل الدخول مرة أخرى للمتابعة.'):e.status===403?L('This permission is no longer available.','لم تعد هذه الصلاحية متاحة.'):L('Unable to load records. Try refreshing.','تعذّر تحميل السجلات. جرّب تحديث الصفحة.');
   }finally{if(box.isConnected)box.setAttribute('aria-busy','false');}
  }
  box.addEventListener('click',e=>{
   const b=e.target.closest('[data-review-page]');if(!b||b.disabled)return;
   if(b.dataset.reviewPage==='next'&&next){previous.push(cursor);cursor=next;load(true);}
   if(b.dataset.reviewPage==='prev'&&previous.length){cursor=previous.pop();load(true);}
  });
  load(false);
 }
 return {definitions,render,mount,has:m=>Object.hasOwn(definitions,m)};
})();
