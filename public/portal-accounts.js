'use strict';
const accountsUI=(()=>{
 const defs=['Users & permissions','المستخدمون والصلاحيات','Manage workspace accounts, access roles and active sessions.','أدر حسابات مساحة العمل والأدوار والجلسات النشطة.'];
 const roles={admin:['Administrator','مدير النظام'],manager:['Manager','مدير فريق'],employee:['Employee','موظف']};
 const special={'payroll-review':['Payroll reviewer','مراجع الرواتب'],'access-audit':['Access auditor','مدقّق الصلاحيات']};
 const matrix=[
  [['Account and workspace policy administration','إدارة الحسابات وسياسات مساحة العمل'],['Manage accounts, roles and workspace policy','يدير الحسابات والأدوار والسياسات'],['No access','لا صلاحية'],['No access','لا صلاحية']],
  [['Employee directory','دليل الموظفين'],['Manage workspace employee records and create employee/manager logins','يدير سجلات الموظفين وينشئ حسابات الموظفين والمديرين'],['Read own record and direct reports','يقرأ سجله وسجلات مرؤوسيه المباشرين'],['Read own record','يقرأ سجله']],
  [['Attendance, exceptions and leave','الحضور والاستثناءات والإجازات'],['View workspace records, review requests and approve devices','يعرض السجلات ويراجع الطلبات ويعتمد الأجهزة'],['Clock in/out, request leave and review direct reports','يسجّل الحضور ويطلب الإجازة ويراجع طلبات مرؤوسيه'],['Clock in/out, request leave and view own records','يسجّل حضوره ويطلب الإجازة ويعرض سجلاته']],
  [['Payroll estimates, succession and recruiting','تقديرات الرواتب والتعاقب والتوظيف'],['Run internal drafts and manage readiness and candidate records','يدير المسودات الداخلية وسجلات الجاهزية والمرشحين'],['No access to records','لا صلاحية للسجلات'],['No access to records','لا صلاحية للسجلات']],
  [['Expenses and benefit enrollments','المصروفات والتسجيل في المزايا'],['Manage plans and review other users’ claims or enrollments','يدير الخطط ويراجع طلبات المستخدمين الآخرين'],['Submit and view own claims and enrollments','يقدّم طلباته ويعرضها'],['Submit and view own claims and enrollments','يقدّم طلباته ويعرضها']],
  [['Performance reviews','مراجعات الأداء'],['Assign and review workspace records; no self-finalization','يعيّن ويراجع سجلات المساحة دون إكمال مراجعته ذاتيًا'],['Assign and review direct reports; submit own reflection','يعيّن ويراجع مرؤوسيه ويقدّم تقييمه الذاتي'],['Submit and view own review','يقدّم مراجعته ويعرضها']],
  [['Employee relations and identified polls','علاقات الموظفين والاستطلاعات المرتبطة بالهوية'],['Manage cases and polls; can see individual answers','يدير الحالات والاستطلاعات ويطّلع على الإجابات الفردية'],['See own cases and poll answers only','يطلع على حالاته وإجاباته فقط'],['See own cases and poll answers only','يطلع على حالاته وإجاباته فقط']],
  [['Training, events, projects, lifecycle and skills','التدريب والفعاليات والمشروعات ودورة العمل والمهارات'],['Manage workspace records','يدير سجلات مساحة العمل'],['Read shared records and scoped lifecycle/skills','يقرأ السجلات المشتركة ودورة العمل والمهارات حسب الصلاحية'],['Read shared records and own lifecycle/skills','يقرأ السجلات المشتركة ودورة عمله ومهاراته']]
 ];
 let page=1,q='';
 const table=(head,rows,esc)=>'<div class="scroll" tabindex="0"><table><thead><tr>'+head.map(v=>'<th scope="col">'+esc(v)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(cells=>'<tr>'+cells.map((v,i)=>i===0?'<th scope="row">'+v+'</th>':'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 function render({L,esc,heading,info,card,aBtn,admin,rows,date}){
  if(!admin())return heading('users')+info(L('Only workspace administrators can manage accounts.','يمكن لمديري مساحة العمل فقط إدارة الحسابات.'));
  const audit=rows('audit').filter(r=>r.status==='users').slice(0,12), labels={'set-role':['Changed role','غيّر الدور'],deactivate:['Disabled account','عطّل الحساب'],reactivate:['Reactivated account','أعاد تفعيل الحساب']};
  const matrixHtml=table([L('Capability','الإمكانية'),...Object.values(roles).map(r=>L(...r))],matrix.map(r=>r.map(v=>esc(L(...v)))),esc);
  return heading('users',aBtn(L('Open employee directory','فتح دليل الموظفين'),'employees','primary'))+
   info(L('Create logins from the employee directory. Role changes or disabling/re-enabling an account sign out every session for that account. Team access follows employee reporting lines, not the job title.','أنشئ الدخول من دليل الموظفين. يؤدي تغيير الدور أو تعطيل الحساب أو إعادة تفعيله إلى تسجيل الخروج من جميع جلسات الحساب. تتبع صلاحية الفريق التسلسل الإداري لا المسمّى الوظيفي.'))+
   card(L('Workspace accounts','حسابات مساحة العمل'),'<form id="account-search" class="form"><label class="field">'+esc(L('Find by name or email','ابحث بالاسم أو البريد'))+'<input type="search" maxlength="120" name="q" value="'+esc(q)+'"></label><button class="btn" type="submit">'+esc(L('Search','بحث'))+'</button></form><div id="account-results" aria-busy="true">'+esc(L('Loading accounts…','جارٍ تحميل الحسابات…'))+'</div>')+
   card(L('Role permissions','صلاحيات الأدوار'),matrixHtml)+
   card(L('Specialist permissions','صلاحيات المتخصصين'),'<ul><li>'+esc(L('Payroll reviewer: read locked estimates only. No draft, export, approval, payment or settings access.','مراجع الرواتب: يقرأ التقديرات المقفلة فقط دون مسودات أو تصدير أو اعتماد أو صرف أو إعدادات.'))+'</li><li>'+esc(L('Access auditor: read account, permission and settings changes. No access to unrelated HR records.','مدقّق الصلاحيات: يقرأ تغييرات الحسابات والصلاحيات والإعدادات دون سجلات الموارد البشرية الأخرى.'))+'</li></ul><p>'+esc(L('Both apply only to this workspace. Changing a base role or disabling an account removes these permissions.','تنطبق الصلاحيتان على مساحة العمل الحالية فقط. يؤدي تغيير الدور الأساسي أو تعطيل الحساب إلى إزالتهما.'))+'</p>')+
   card(L('Recent access changes','آخر تغييرات الصلاحيات'),audit.length?'<ul>'+audit.map(r=>'<li>'+esc(L(...(labels[r.title.split(':')[0]]||['Account update','تحديث الحساب'])))+' · '+esc(date(r.createdAt))+'</li>').join('')+'</ul>':'<p>'+esc(L('No recent account changes.','لا توجد تغييرات حديثة.'))+'</p>');
 }
 async function mount({L,esc,api,doAction,badge,date}){
  const results=document.querySelector('#account-results'), search=document.querySelector('#account-search');
  if(!results||!search)return;
  const load=async()=>{
   results.setAttribute('aria-busy','true');
   try{
    const data=await api('users?'+new URLSearchParams({page:String(page),q}));
    if(!results.isConnected)return;
    page=data.page;
    const accountRow=r=>{
     const selects=Object.entries(roles).map(([value,label])=>'<option value="'+value+'" '+(r.role===value?'selected':'')+'>'+esc(L(...label))+'</option>').join('');
     const open='<form class="form account-action" data-id="'+esc(r.id)+'"';
     const roleAction=open+' data-action="set-role"><label class="field">'+esc(L('Role for ','دور ')+r.name)+'<select name="role">'+selects+'</select></label><button class="btn sm" type="submit">'+esc(L('Change role','تغيير الدور'))+'</button></form>';
     const stateAction=open+' data-action="'+(r.active?'deactivate':'reactivate')+'"><button class="btn sm'+(r.active?' danger':'')+'" type="submit">'+esc(r.active?L('Disable','تعطيل'):L('Reactivate','إعادة التفعيل'))+'</button></form>';
     const grants=(r.capabilities||[]);
     const specialActions=r.role!=='admin'&&r.active&&r.employee&&!r.employee.archived?Object.entries(special).map(([code,label])=>{
      const on=grants.includes(code);
      return open+' data-action="'+(on?'revoke':'grant')+'" data-capability="'+code+'"><button class="btn sm" type="submit">'+esc(L(on?'Remove ':'Grant ',on?'إزالة ':'منح ')+L(...label))+'</button></form>';
     }).join(''):'';
     return [esc(r.name)+(r.self?' <small>'+esc(L('(you)','(أنت)'))+'</small>':'')+'<br><bdi>'+esc(r.email)+'</bdi>',esc(L(...roles[r.role]))+grants.map(k=>'<br><small>'+esc(L(...special[k]))+'</small>').join(''),badge(r.active?'active':'inactive')+(r.disabledAt?' <small>'+esc(date(r.disabledAt))+'</small>':''),r.employee?esc(r.employee.name)+(r.employee.archived?' '+esc(L('(archived)','(مؤرشف)')):''):'—',r.self?'—':roleAction+stateAction+specialActions];
    };
    results.innerHTML=data.rows.length?table([L('Account','الحساب'),L('Role','الدور'),L('Status','الحالة'),L('Linked employee','الموظف المرتبط'),L('Actions','الإجراءات')],data.rows.map(accountRow),esc)+'<p role="status">'+esc(L('Matches: ','النتائج: ')+data.total+' · '+L('Page ','الصفحة ')+data.page+' / '+data.pages)+'</p><div class="actions"><button type="button" class="btn" data-account-step="-1" '+(data.page<=1?'disabled':'')+'>'+esc(L('Previous','السابق'))+'</button><button type="button" class="btn" data-account-step="1" '+(data.page>=data.pages?'disabled':'')+'>'+esc(L('Next','التالي'))+'</button></div>':'<p role="status">'+esc(L('No matching accounts.','لا توجد حسابات مطابقة.'))+'</p>';
   }catch(e){results.innerHTML='<p role="alert">'+esc(e.message)+'</p>'}
   finally{results.removeAttribute('aria-busy')}
  };
  search.addEventListener('submit',e=>{e.preventDefault();q=search.elements.q.value.trim();page=1;load()});
  results.addEventListener('click',e=>{const b=e.target.closest('[data-account-step]');if(!b||b.disabled)return;page+=Number(b.dataset.accountStep);load()});
  results.addEventListener('submit',async e=>{
   const f=e.target;if(!f.matches('.account-action'))return;
   e.preventDefault();if(!confirm(L('Apply this access change and sign out this account’s active sessions?','هل تريد تطبيق التغيير وإنهاء الجلسات النشطة لهذا الحساب؟')))return;
   const b=f.querySelector('button'); b.disabled=true;
   try{const cap=f.dataset.capability;await doAction(cap?'workspace-access':'users',f.dataset.action,{id:f.dataset.id,...(cap?{capability:cap,confirm:true}:{}),...(f.elements.role?{role:f.elements.role.value}:{})});}
   catch(err){const p=document.createElement('p');p.setAttribute('role','alert');p.textContent=err.message;f.querySelector('[role=alert]')?.remove();f.append(p)}
   finally{b.disabled=false}
  });
  await load();
 }
 return {defs,render,mount};
})();
