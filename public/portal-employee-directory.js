'use strict';
const employeeDirectoryUI=(()=>{
 let activeUser='',query='',status='all',cursor='',back=[],visible=[];
 const items=()=>visible;
 function render({L,esc,heading,card,admin,btn}){
  const t=(en,ar)=>esc(L(en,ar));
  return heading('employees',admin?btn(L('Add record','إضافة سجل'),'create@employees',{icon:'add',cls:'primary'}):'')+
   card(L('Employee directory','دليل الموظفين'),'<form id="employee-directory-filters" class="employee-directory-filters"><label class="field"><span>'+t('Search','البحث')+'</span><input type="search" name="q" maxlength="120" placeholder="'+t('Name, title, work email or department','الاسم أو الوظيفة أو البريد الوظيفي أو القسم')+'"></label><label class="field"><span>'+t('Employment status','الحالة الوظيفية')+'</span><select name="status"><option value="all">'+t('All','الكل')+'</option><option value="active">'+t('Active','نشط')+'</option><option value="inactive">'+t('Inactive','غير نشط')+'</option></select></label><button type="submit" class="btn primary">'+t('Search','بحث')+'</button></form><p id="employee-directory-status" role="status" aria-live="polite" class="fine">'+t('Loading records…','جارٍ تحميل السجلات…')+'</p><div id="employee-directory-results" aria-busy="true"></div>',{sub:L('Search across the employee records your role can access.','ابحث في سجلات الموظفين المتاحة وفق صلاحيات دورك.')});
 }
 function mount({uid,L,esc,api,schema,rowAction}){
  const form=document.querySelector('#employee-directory-filters'),output=document.querySelector('#employee-directory-results'),note=document.querySelector('#employee-directory-status');
  if(!form||!output||!note)return;
  visible=[];
  if(activeUser!==uid){activeUser=uid;query='';status='all';cursor='';back=[];}
  form.elements.q.value=query;form.elements.status.value=status;
  let next='',serial=0;
  const t=(en,ar)=>esc(L(en,ar));
  const fmt=new Intl.NumberFormat(L('en','ar-EG'));
  const load=async(focus=false)=>{
   const req=++serial;output.setAttribute('aria-busy','true');output.querySelectorAll('button').forEach(b=>{b.disabled=true});
   note.textContent=L('Loading records…','جارٍ تحميل السجلات…');
   try{
    const p=new URLSearchParams({q:query,status,limit:'25'});
    if(cursor)p.set('cursor',cursor);
    const data=await api('employees?'+p);
    if(!output.isConnected||req!==serial)return;
    visible=data.items;next=data.nextCursor||'';
    const cols=schema('employees');
    const table='<div class="scroll" tabindex="0" aria-label="'+t('Scrollable employee records','سجلات الموظفين القابلة للتمرير')+'"><table><thead><tr>'+cols.map(([en,ar])=>'<th scope="col">'+t(en,ar)+'</th>').join('')+'<th scope="col">'+t('Actions','إجراءات')+'</th></tr></thead><tbody>'+
     (visible.length?visible.map(r=>'<tr>'+cols.map(c=>'<td>'+c[2](r)+'</td>').join('')+'<td>'+rowAction('employees',r)+'</td></tr>').join(''):'<tr><td colspan="'+(cols.length+1)+'" class="empty">'+t('No matching employees.','لا يوجد موظفون مطابقون.')+'</td></tr>')+'</tbody></table></div>';
    output.innerHTML=table+'<div class="table-meta"><span>'+t('Page','الصفحة')+' '+esc(fmt.format(back.length+1))+'</span><div class="actions"><button class="btn sm" type="button" data-directory-page="prev"'+(!back.length?' disabled':'')+'>'+t('Previous','السابق')+'</button><button class="btn sm" type="button" data-directory-page="next"'+(!next?' disabled':'')+'>'+t('Next','التالي')+'</button></div></div>';
    note.textContent=L('Employees shown: ','عدد الموظفين المعروضين: ')+fmt.format(visible.length);
    if(focus)output.querySelector('.scroll')?.focus();
   }catch(e){
    if(!output.isConnected||req!==serial)return;
    visible=[];note.textContent=L('The directory could not be loaded. Try searching again.','تعذّر تحميل الدليل. حاول البحث مجددًا.');output.replaceChildren();
   }finally{if(req===serial&&output.isConnected)output.setAttribute('aria-busy','false')}
  };
  form.addEventListener('submit',e=>{
   e.preventDefault();query=form.elements.q.value.trim();status=form.elements.status.value;cursor='';back=[];load();
  });
  output.addEventListener('click',e=>{
   const b=e.target.closest('[data-directory-page]');if(!b||b.disabled||output.getAttribute('aria-busy')==='true')return;
   if(b.dataset.directoryPage==='next'&&next){back.push(cursor);cursor=next;load(true);}
   if(b.dataset.directoryPage==='prev'&&back.length){cursor=back.pop();load(true);}
  });
  load();
 }
 return {items,render,mount};
})();
