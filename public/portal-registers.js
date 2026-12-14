'use strict';
const registerUI=(()=>{
 const config={
  reports:{path:'attendance-register',title:['Attendance register','سجل الحضور'],date:['Work date','تاريخ العمل'],states:['checked-in','complete','exception-requested','exception-approved','exception-rejected']},
  leave:{path:'leave-register',title:['Request register','سجل الطلبات'],date:['Leave start date','تاريخ بدء الإجازة'],states:['pending','approved','rejected','cancelled']}
 };
 let account=null, filters={}, visible={};
 const has=m=>Object.hasOwn(config,m);
 const items=m=>visible[m]||[];
 function render(m,{L,esc,heading,card,field,btn,st}){
  const t=(en,ar)=>esc(L(en,ar)),spec=config[m];
  const status=field('status',L('Status','الحالة'),{options:[['all',L('All statuses','جميع الحالات')],...spec.states.map(x=>[x,L(st[x][0],st[x][1])])]});
  return heading(m,m==='leave'?btn(L('New request','طلب جديد'),'create@leave',{icon:'add',cls:'primary'}):'')+
    card(L(...spec.title),'<form id="register-filters" class="register-filters">'+
    field('q',L('Search records','البحث في السجلات'),{type:'search',max:120})+status+
    field('from',L(...spec.date)+' · '+L('from','من'),{type:'date'})+field('to',L(...spec.date)+' · '+L('to','إلى'),{type:'date'})+
    '<button type="submit" class="btn primary">'+t('Apply filters','تطبيق الفلاتر')+'</button></form>'+
    '<p id="register-status" role="status" aria-live="polite" class="fine">'+t('Loading records…','جارٍ تحميل السجلات…')+'</p><div id="register-results" aria-busy="true"></div>',
    {sub:L('Newest submissions first. Filters search all records your role can access.','تظهر أحدث السجلات المقدّمة أولًا. تشمل الفلاتر كل السجلات المتاحة حسب دورك.')});
 }
 function mount(m,{uid,L,esc,api,schema,rowAction,admin,entityLabel,saveCsv,flash}){
  const form=document.querySelector('#register-filters'),output=document.querySelector('#register-results'),note=document.querySelector('#register-status');
  if(!form||!output||!note)return;
  if(account!==uid){account=uid;filters={};visible={};}
  const s=filters[m]??={q:'',status:'all',from:'',to:'',cursor:'',back:[]};
  visible[m]=[];
  for(const k of ['q','status','from','to'])form.elements[k].value=s[k];
  const t=(en,ar)=>esc(L(en,ar)), fmt=new Intl.NumberFormat(L('en','ar-EG'));
  let next='',serial=0;
  const url=()=>{
   const p=new URLSearchParams({q:s.q,status:s.status,from:s.from,to:s.to,limit:'25'});
   if(s.cursor)p.set('cursor',s.cursor);
   return config[m].path+'?'+p;
  };
  const load=async(focus=false)=>{
   const req=++serial;visible[m]=[];output.setAttribute('aria-busy','true');output.replaceChildren();
   note.textContent=L('Loading records…','جارٍ تحميل السجلات…');
   try{
    const data=await api(url());
    if(!output.isConnected||req!==serial)return;
    visible[m]=data.items;next=data.nextCursor||'';
    const cols=[...schema(m),...(admin?[['Legal entity','الكيان القانوني',r=>esc(entityLabel(r.entityAttribution))]]:[])];
    const table='<div class="scroll" tabindex="0" aria-label="'+t('Scrollable register','سجل قابل للتمرير')+'"><table><thead><tr>'+cols.map(([en,ar])=>'<th scope="col">'+t(en,ar)+'</th>').join('')+'<th scope="col">'+t('Actions','إجراءات')+'</th></tr></thead><tbody>'+
      (data.items.length?data.items.map(r=>'<tr>'+cols.map(c=>'<td>'+c[2](r)+'</td>').join('')+'<td>'+rowAction(m,r)+'</td></tr>').join(''):'<tr><td colspan="'+(cols.length+1)+'" class="empty">'+t('No records match these filters.','لا توجد سجلات تطابق الفلاتر.')+'</td></tr>')+'</tbody></table></div>';
    output.innerHTML=table+'<div class="table-meta"><span>'+t('Page','الصفحة')+' '+esc(fmt.format(s.back.length+1))+'</span><div class="actions">'+
      (m==='reports'&&data.items.length?'<button class="btn sm" type="button" data-register="export">'+t('Export this page (CSV)','تصدير هذه الصفحة (CSV)')+'</button>':'')+
      '<button class="btn sm" type="button" data-register="prev"'+(!s.back.length?' disabled':'')+'>'+t('Previous','السابق')+'</button><button class="btn sm" type="button" data-register="next"'+(!next?' disabled':'')+'>'+t('Next','التالي')+'</button></div></div>';
    note.textContent=L('Records on this page: ','السجلات في هذه الصفحة: ')+fmt.format(data.items.length);
    if(focus)output.querySelector('.scroll')?.focus();
   }catch(e){
    if(!output.isConnected||req!==serial)return;
    note.textContent=e.status===401?L('Your session expired. Sign in again.','انتهت الجلسة. سجّل الدخول مجددًا.'):L('Unable to load these records. Check your filters and try again.','تعذّر تحميل السجلات. تحقّق من الفلاتر وحاول مجددًا.');
   }finally{if(req===serial&&output.isConnected)output.setAttribute('aria-busy','false');}
  };
  form.addEventListener('submit',e=>{
   e.preventDefault();for(const k of ['q','status','from','to'])s[k]=form.elements[k].value.trim();
   s.cursor='';s.back=[];load();
  });
  output.addEventListener('click',async e=>{
   const b=e.target.closest('[data-register]');if(!b||b.disabled||output.getAttribute('aria-busy')==='true')return;
   if(b.dataset.register==='next'&&next){s.back.push(s.cursor);s.cursor=next;load(true);}
   if(b.dataset.register==='prev'&&s.back.length){s.cursor=s.back.pop();load(true);}
   if(b.dataset.register==='export'){
    b.disabled=true;const req=serial,ids=new Set(items(m).map(r=>r.id));
    try{
     const fresh=await api(url());
     if(!output.isConnected||serial!==req)return;
     const allowed=fresh.items.filter(r=>ids.has(r.id));
     if(allowed.length)saveCsv(m,allowed);
     if(allowed.length!==ids.size)await load();
    }catch(e){
     if(output.isConnected&&serial===req)flash(L('Could not verify access for this export.','تعذّر التحقق من صلاحية التصدير.'),true);
    }finally{b.disabled=false;}
   }
  });
  load();
 }
 return {has,items,render,mount};
})();
