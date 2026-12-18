'use strict';
const $=(s,c=document)=>c.querySelector(s), app=$('#app'), modal=$('#modal');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=(k)=>{try{return localStorage.getItem('arrowhr-'+k)}catch{return null}};
const save=(k,v)=>{try{localStorage.setItem('arrowhr-'+k,v)}catch{}};
let arabic=/^\/portal\/ar(?:\/|$)/.test(location.pathname), theme=read('theme')==='light'?'light':'dark';
const L=(en,ar)=>arabic?ar:en, activePath=()=>arabic?'/portal/ar/':'/portal/';
const themeRoot=()=>{document.documentElement.lang=arabic?'ar':'en';document.documentElement.dir=arabic?'rtl':'ltr';document.documentElement.dataset.theme=theme;document.title=L('Arrow HR | Portal','Arrow HR | البوابة')};
themeRoot();
const paths={
 'entity-access':'<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
 entities:'<path d="m3 9 9-6 9 6H3Zm2 2v7m5-7v7m4-7v7m5-7v7M3 21h18"/>',
 positions:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 13h18m-11 0v2h4v-2"/>',
 assignments:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-13 6 2 2 5-5"/>',
 workflow:'<path d="M3 7h12m-4-4 4 4-4 4M9 17h12m-8-4-4 4 4 4"/>',
 hierarchy:'<rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="17" width="6" height="5" rx="1"/><rect x="16" y="17" width="6" height="5" rx="1"/><path d="M12 7v5m-7 5v-5h14v5"/>',
 departments:'<path d="M4 21V7l8-4 8 4v14M2 21h20M9 10h1m4 0h1m-6 4h1m4 0h1m-4 7v-4h2v4"/>',
 dashboard:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
 employees:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-4m-2-12a4 4 0 0 1 0 8"/><circle cx="9" cy="7" r="4"/>',
 attendance:'<circle cx="12" cy="10" r="6"/><path d="M12 7v3l2 2m-6 4-2 4h12l-2-4"/>',
 payroll:'<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M5 12h.01M19 12h.01"/>',
 reports:'<path d="M3 3v18h18M7 17v-4m5 4V8m5 9V5"/>',
 leave:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-13 6 2 2 5-5"/>',
 vacations:'<path d="M13 2 4 15h6l-1 7 11-13h-7l1-7Z"/>',
 salary:'<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8m-8 5h1m3 0h1m3 0h1m-9 4h1m3 0h1m3 0h1m-9 4h1m3 0h1m3 0h1"/>',
 academy:'<path d="m2 10 10-6 10 6-10 6-10-6Zm4 3v5c4 3 8 3 12 0v-5m4-3v7"/>',
 blog:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8m-8 4h8m-8 4h5"/>',
 events:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-13 5h2m4 0h2m-8 3h2"/>',
 lifecycle:'<path d="M21 8a9 9 0 1 0 0 8m0 0v4m0-4h-4"/><path d="M12 8v4h3"/>',
 projects:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 13h18m-11 0v2h4v-2"/>',
 skills:'<path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1 3-6Z"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="M5 8 3 6l3-3 2 2 2-1V2h4v2l2 1 2-2 3 3-2 2 1 2h2v4h-2l-1 2 2 2-3 3-2-2-2 1v2h-4v-2l-2-1-2 2-3-3 2-2-1-2H2v-4h2l1-2Z"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4 4l2 2m12 12 2 2M2 12h2m16 0h2M4 20l2-2M18 6l2-2"/>',
 moon:'<path d="M20.7 14a9 9 0 1 1-10.7-10.7A7 7 0 0 0 20.7 14Z"/>',
 logout:'<path d="M10 17l5-5-5-5m5 5H2m10-9h8v18h-8"/>',
 add:'<path d="M12 5v14M5 12h14"/>',
 menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
 chevron:'<path d="m9 6 6 6-6 6"/>'
};
const icon=(k)=>'<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[({'payroll-review':'payroll','access-audit':'reports',shifts:'events'})[k]||k]||paths.info)+'</svg>';
const word=()=>'<a class="wordmark" href="'+(arabic?'/ar/':'/')+'"><svg viewBox="4 8 58 47" aria-hidden="true"><path fill="currentColor" d="M5 54 27 9h12l22 45H46L33 26 19 54Z"/><path fill="var(--accent)" d="M26 43 38 38l5 11-21 5Z"/></svg>Arrow <em>HR</em></a>';
const defs={
 shifts:shiftUI.definition,
 workflow:handoffUI.definition,
 ...organisationUI.definitions,
 ...entityUI.definitions,
 'entity-access':entityAccessUI.definition,
 users:accountsUI.defs,
 ...workforceUI.definitions,
 ...reviewUI.definitions,
 documents:documentUI.definition,
 dashboard:['Overview','نظرة عامة','Your people, operations and latest workspace activity in one place.','فريقك وعملياتك وآخر أنشطة مساحة العمل في مكان واحد.'],
 employees:['Employee records','سجلات الموظفين','A directory for work profiles and organization information.','دليل لملفات العمل والبيانات الإدارية.'],
 attendance:['Check in / out','تسجيل الحضور والانصراف','Clock work sessions and review your browser enrollment.','سجّل جلسات العمل وراجع حالة تسجيل متصفحك.'],
 reports:['Attendance reports','تقارير الحضور','Review recorded punch activity and export the attendance register.','راجع حركات الحضور المسجلة وصدّر سجل الحضور.'],
 payroll:['Payroll','مسيرات الرواتب','Review, approve and lock payroll drafts.','راجع مسودات الرواتب واعتمدها وأقفلها.'],
 salary:['Salary calculations','احتساب الرواتب','Create estimates using base pay, allowances and deductions.','أنشئ تقديرات من الراتب الأساسي والبدلات والاستقطاعات.'],
 leave:['Leave requests','طلبات الإجازة','Submit, review and track requests without losing their status history.','قدّم طلبات الإجازة وراجع حالتها وتابعها.'],
 vacations:['Vacations','الإجازات المعتمدة','Review approved requests and the workspace’s default annual allowance.','راجع الطلبات المعتمدة والاستحقاق السنوي الافتراضي.'],
 academy:['Training academy','أكاديمية التدريب','Organize learning opportunities and available course records.','نظّم فرص التعلم وسجلات الدورات المتاحة.'],
 blog:['Internal blog','المدونة الداخلية','Draft and share articles with signed-in members of this workspace.','أنشئ المقالات وشاركها مع الأعضاء المسجّلين في مساحة العمل.'],
 events:['Event management','إدارة الفعاليات','Maintain internal events, programs, dates and locations.','نظّم الفعاليات الداخلية والبرامج والتواريخ والمواقع.'],
 lifecycle:['Employee lifecycle','دورة حياة الموظف','Track onboarding, role changes and offboarding milestones.','تابع التأهيل وتغييرات الأدوار وإجراءات انتهاء الخدمة.'],
 projects:['Project management','إدارة المشاريع','Track work initiatives, owners and delivery dates.','تابع مبادرات العمل والمسؤولين ومواعيد التسليم.'],
 skills:['Skills management','إدارة المهارات','Build a searchable catalog of competences and proficiency.','ابنِ دليلًا قابلًا للبحث عن الكفاءات ومستوياتها.'],
 settings:['Workspace settings','إعدادات مساحة العمل','Control localization, attendance, workweek and default leave policy.','اضبط اللغة والحضور وأيام العمل وسياسة الإجازات الافتراضية.']
};
const title=(m)=>L(defs[m][0],defs[m][1]), desc=(m)=>L(defs[m][2],defs[m][3]);
const groups=[[['Workspace','مساحة العمل'],['dashboard','workflow']],[['People','الأفراد'],['employees','documents','hierarchy','departments','entities','positions','assignments','lifecycle','skills','recruiting','benefits','relations','performance','succession','engagement']],[['Time and leave','الحضور والإجازات'],['attendance','shifts','reports','leave','vacations']],[['Pay','الرواتب'],['payroll','salary','payroll-review','expenses']],[['Development and delivery','التطوير والتنفيذ'],['academy','events','blog','projects']],[['Administration','الإدارة'],['settings','users','entity-access','access-audit']]];
const qp=()=>new URLSearchParams(location.search), moduleFromUrl=()=>Object.hasOwn(defs,qp().get('module'))?qp().get('module'):'dashboard';
let module=moduleFromUrl(), state=null, authMode=qp().has('trial')?'trial':'login', demo=false, search='', page=1;
const rows=(m)=>state?.records?.[m]??(m==='vacations'?(state?.records?.leave??[]).filter(x=>x.status==='approved'):m==='salary'?state?.records?.payroll??[]:[]);
const extra=(row,key)=>row?.data?.[key]??row?.[key]??'';
const uid=()=>String(state?.user?.id??'');
const ws=()=>state?.workspace??{};
const cfg=()=>ws().settings??state?.settings??{};
const role=()=>String(state?.user?.role??'').toLowerCase();
const admin=()=>['admin','owner'].includes(role());
const elevated=()=>admin()||role()==='manager';
const initials=(v)=>String(v||'Arrow HR').trim().split(/\s+/u).slice(0,2).map(s=>[...s][0]).join('').toLocaleUpperCase();
const date=(v)=>{if(!v)return '—';const d=new Date(v);return Number.isNaN(+d)?esc(v):new Intl.DateTimeFormat(arabic?'ar':'en-GB',{dateStyle:'medium',...(String(v).length===10?{timeZone:'UTC'}:{})}).format(d)};
const clockTime=(v)=>{const d=new Date(v);if(!v||!Number.isFinite(+d))return '—';try{return new Intl.DateTimeFormat(arabic?'ar':'en-GB',{hour:'2-digit',minute:'2-digit',timeZone:cfg().timezone||'UTC'}).format(d)}catch{return '—'}};
const minutes=(v)=>v===''?'—':(Number(v)||0)+' '+L('min','دقيقة');
const money=(v,c)=>{if(v===''||v===undefined||v===null||!Number.isFinite(+v))return '—';try{return new Intl.NumberFormat(arabic?'ar':'en-GB',{style:'currency',currency:c||cfg().currency||'USD',maximumFractionDigits:2}).format(+v)}catch{return esc(v)}};
const quote=(v)=>esc(v===''?'—':v);
const st={
 published:['Published','منشور'],
 active:['Active','نشط','good'],approved:['Approved','معتمد','good'],completed:['Completed','مكتمل','good'],locked:['Locked','مقفل','good'],pending:['Pending','قيد المراجعة','warn'],planned:['Planned','مخطط','accent'],draft:['Draft','مسودة','accent'],open:['Open','مفتوح','accent'],rejected:['Rejected','مرفوض','bad'],revoked:['Revoked','ملغى','bad'],archived:['Archived','مؤرشف','bad'],published:['Published','منشور','good'],scheduled:['Scheduled','مجدول','accent'],verified:['Verified','موثق','good'],'in progress':['In progress','قيد التنفيذ','accent'],complete:['Checked out','تم تسجيل الانصراف','good'],'checked-in':['Checked in','تم تسجيل الحضور','accent'],'exception-requested':['Exception requested','طلب استثناء','warn'],'exception-approved':['Exception approved','استثناء معتمد','good'],'exception-rejected':['Exception rejected','استثناء مرفوض','bad'],cancelled:['Cancelled','ملغى','bad'],inactive:['Inactive','غير نشط','bad'],'check-in':['Checked in','تم تسجيل الحضور','good'],'check-out':['Checked out','تم تسجيل الانصراف','accent']
};
const badge=(v)=>{let item=st[v]||[String(v||'—'),String(v||'—'),''];return '<span class="badge '+item[2]+'">'+esc(L(item[0],item[1]))+'</span>'};
const btn=(label,command,opt={})=>'<button type="button" class="btn '+(opt.cls||'')+'" data-cmd="'+esc(command)+'" '+(opt.id?'data-id="'+esc(opt.id)+'" ':'')+(opt.iconOnly?'aria-label="'+esc(label)+'" title="'+esc(label)+'" ':'')+'>'+(opt.icon?icon(opt.icon):'')+(opt.iconOnly?'':esc(label))+'</button>';
const aBtn=(label,m,cls='')=>'<a class="btn '+cls+'" href="'+activePath()+'?module='+esc(m)+'" data-route="'+esc(m)+'">'+esc(label)+'</a>';
const info=(text,warn=false)=>'<p class="note'+(warn?' warn':'')+'">'+icon('info')+esc(text)+'</p>';
const controls=()=>'<a class="portal-lang" href="'+(arabic?'/portal/':'/portal/ar/')+esc(location.search)+'" lang="'+(arabic?'en':'ar')+'" hreflang="'+(arabic?'en':'ar')+'" dir="'+(arabic?'ltr':'rtl')+'" aria-label="'+(arabic?'Switch to English':'التبديل إلى العربية')+'"><img src="/assets/flags/'+(arabic?'us':'eg')+'.svg" alt="" width="28" height="21"></a>'+btn(theme==='dark'?L('Use light theme','استخدم الوضع الفاتح'):L('Use dark theme','استخدم الوضع الداكن'),'theme',{icon:theme==='dark'?'sun':'moon',iconOnly:true,cls:'icon ghost portal-theme'});
const errMsg=(e)=>e?.message||L('Something went wrong.','حدث خطأ.');
function flash(message,error=false){$('#announcer').textContent=message;const box=document.createElement('div');box.className='toast'+(error?' error':'');box.textContent=message;$('#toasts').append(box);setTimeout(()=>box.remove(),5200)}
const reviewAllowed=m=>admin()||state?.user?.capabilities?.includes(m)===true;
const lightweight=m=>m==='shifts'||m==='employees'||m==='documents'||registerUI.has(m)||reviewUI.has(m);
async function api(path,body){
 if(body&&lightweight(module)&&['login','action','employee-photo'].includes(path))body={...body,view:'directory'};
 const response=await fetch('/api/'+path,body===undefined?{credentials:'same-origin',cache:'no-store'}:{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const out=await response.json().catch(()=>({}));
 if(!response.ok)throw Object.assign(new Error(out.error||L('The workspace could not complete that request.','تعذر إتمام الطلب.')),{status:response.status});
 return out;
}
const directoryShell=s=>({directoryOnly:true,workspaceSwitchPreview:s.workspaceSwitchPreview,user:s.user,workspace:s.workspace,entityAccess:s.entityAccess,documentPilot:s.documentPilot,documentMimeFixture:s.documentMimeFixture,documentHosted:s.documentHosted,records:{}});
const entityVisible=m=>admin()||({entities:state?.entityAccess?.canViewEntities,positions:state?.entityAccess?.canViewPositions,assignments:state?.entityAccess?.canViewAssignments})[m]===true;
async function setEntityCapability(s){if(s?.user?.role==='manager'&&typeof s.entityAccess?.canViewEntities!=='boolean'){try{s.entityAccess=await api('legal-entity-access?limit=1')}catch{s.entityAccess=null}}return s}
async function refresh(target=module){const directory=lightweight(target),s=await setEntityCapability(await api(directory?'session':'state'));state=!s?.user?null:directory?directoryShell(s):s}
function draw(){
 if(!state?.user){drawAuth();return}
 const u=state.user, company=ws().name||'Arrow HR', name=u.name||u.email||L('User','مستخدم');
 const nav=groups.map(([group,items])=>'<p class="nav-label">'+esc(L(...group))+'</p>'+items.filter(m=>m!=='workflow'||elevated()).filter(m=>!['settings','users','recruiting','succession','entity-access'].includes(m)||admin()).filter(m=>!Object.hasOwn(entityUI.definitions,m)||entityVisible(m)).filter(m=>!reviewUI.has(m)||reviewAllowed(m)).filter(m=>m!=='documents'||state.documentPilot).map(m=>'<a href="'+activePath()+'?module='+m+'" data-route="'+m+'" '+(module===m?'aria-current="page"':'')+'>'+icon(m)+esc(title(m))+'</a>').join('')).join('');
 uploadUI.unmount(app);
 app.innerHTML='<div class="layout" dir="'+(arabic?'rtl':'ltr')+'"><aside class="rail" id="rail"><div class="rail-head">'+word()+'</div><div class="company"><span class="avatar">'+esc(initials(company))+'</span><div><strong>'+esc(company)+'</strong><small class="fine">'+esc(demo?L('Fictional demo workspace','مساحة تجريبية وهمية'):L('Private workspace','مساحة عمل خاصة'))+'</small></div></div><nav class="nav" aria-label="'+esc(L('Modules','الوحدات'))+'">'+nav+'</nav><div class="rail-end">Arrow HR · '+esc(L('Private employee portal','بوابة الموظفين الخاصة'))+'</div></aside><button class="scrim" type="button" data-cmd="nav" aria-label="'+esc(L('Close navigation','إغلاق التنقل'))+'"></button><div class="column"><header class="top"><div class="top-start">'+btn(L('Menu','القائمة'),'nav',{icon:'menu',iconOnly:true,cls:'hamburger icon ghost'})+'<span>'+esc(L('People operations','عمليات الموارد البشرية'))+'</span></div><div class="top-end">'+(state.workspaceSwitchPreview?btn(L('Workspaces','مساحات العمل'),'preview-workspaces',{cls:'sm ghost'}):'')+controls()+'<div class="profile"><span class="avatar">'+esc(initials(name))+'</span><div><strong>'+esc(name)+'</strong><small class="fine">'+esc(({admin:L('Administrator','مدير النظام'),manager:L('Manager','مدير'),employee:L('Employee','موظف')})[role()]||role())+'</small></div></div>'+btn(L('Sign out','تسجيل الخروج'),'logout',{icon:'logout',iconOnly:true,cls:'icon ghost'})+'</div></header><main id="main" class="main">'+screen()+'</main></div></div>';
 if(module==='entity-access'&&admin())entityAccessUI.mount({L,esc,api,flash,arabic,date,dialog,modal,activePath});
 if(Object.hasOwn(entityUI.definitions,module)&&entityVisible(module))entityUI.mount(module,{L,esc,api,flash,arabic,date,field,dialog,modal,entityDepartments:state?.organisation?.departments||[],employeeLabel,admin:admin()});
 if(Object.hasOwn(organisationUI.definitions,module))organisationUI.mount({L,doAction,organisation:state?.organisation});
 if(module==='workflow'&&elevated())handoffUI.mount({L,esc,api,flash,arabic,admin:admin(),currentPath:activePath()});
 if(module==='users')accountsUI.mount({L,esc,api,doAction,badge,date});
 if(module==='employees')employeeDirectoryUI.mount({uid:uid(),L,esc,api,schema,rowAction});
 if(module==='documents'&&state.documentPilot){uploadUI.mount(app,L);documentUI.mount({L,esc,date,api,mimeMode:state.documentMimeFixture,hosted:state.documentHosted});}
 if(reviewUI.has(module)&&reviewAllowed(module))reviewUI.mount(module,{L,esc,api,date,money});
 if(module==='dashboard'&&admin())mountWorkforceAnalytics();
 if(module==='shifts')shiftUI.mount({L,esc,api});
 if(registerUI.has(module))registerUI.mount(module,{uid:uid(),L,esc,api,schema,rowAction,admin:admin(),entityLabel:registerEntityLabel,saveCsv:csv,flash});
 const toggler=$('.hamburger');if(toggler){toggler.setAttribute('aria-controls','rail');toggler.setAttribute('aria-expanded','false')}
}
let hostedInvite=false;
function drawAuth(){
 const trial=authMode==='trial';
 uploadUI.unmount(app);
 app.innerHTML='<div class="signedout"><aside class="auth-art">'+word()+'<div class="intro"><p class="eyebrow">'+esc(L('The people workspace','مساحة عمل الموظفين'))+'</p><h1>'+esc(L('Manage people.','أدر شؤون فريقك.'))+' <span>'+esc(L('Move work forward.','وطوّر أعمالك.'))+'</span></h1><p>'+esc(L('A private home for employee records, attendance, leave, pay and growth.','مساحة خاصة لسجلات الموظفين والحضور والإجازات والرواتب والتطوير.'))+'</p></div><p class="auth-bottom fine">'+esc(L('Arrow Solutions · Secure workspace','Arrow Solutions · مساحة عمل خاصة'))+'</p></aside><main id="main" class="auth-main"><div class="auth-top">'+controls()+'</div><section class="auth-box"><p class="eyebrow">'+esc(L('Arrow HR portal','بوابة Arrow HR'))+'</p><h2>'+esc(trial?L('Start a free month','ابدأ شهرًا مجانيًا'):L('Sign in','تسجيل الدخول'))+'</h2><p class="muted">'+esc(trial?L('Create an isolated pilot workspace. No payment is taken. Use fictional data only in this pilot.','أنشئ مساحة عمل تجريبية مستقلة. لن يُحصّل أي مبلغ. استخدم بيانات وهمية فقط.'):L('Access your company’s private workspace.','ادخل إلى مساحة عمل شركتك الخاصة.'))+'</p><form class="form" id="auth-form">'+(trial?(hostedInvite?field('invite',L('Pilot invitation code','رمز دعوة النسخة التجريبية'),{required:true,max:128,auto:'off'}):'')+field('company',L('Company','الشركة'),{required:true,max:80})+field('name',L('Full name','الاسم الكامل'),{required:true,max:80,auto:'name'}):'')+field('email',L('Work email','البريد الإلكتروني للعمل'),{type:'email',auto:'username',required:true,max:160})+field('password',L('Password','كلمة المرور'),{type:'password',auto:trial?'new-password':'current-password',required:true,min:trial?12:undefined,max:128})+(!trial?field('remember',L('Keep me signed in on this device','أبقني مسجّل الدخول على هذا الجهاز'),{type:'checkbox'}):'')+'<p class="msg-error" id="auth-error" role="alert"></p><button class="btn primary" type="submit">'+esc(trial?L('Create trial workspace','إنشاء مساحة تجريبية'):L('Sign in','دخول'))+'</button></form><p class="auth-switch">'+(trial?esc(L('Already have a workspace? ','لديك مساحة عمل؟ '))+btn(L('Sign in','دخول'),'auth-login',{cls:'sm ghost'}):esc(L('New company? ','شركة جديدة؟ '))+btn(L('Start a trial','بدء فترة تجريبية'),'auth-trial',{cls:'sm ghost'}))+'</p>'+(demo&&!trial?'<div class="note">'+esc(L('Explore a workspace with fictional records.','استكشف مساحة عمل بسجلات وهمية.'))+'<div class="auth-switch">'+btn(L('Sign in to demo','الدخول إلى العرض التجريبي'),'demo-login',{cls:'sm ghost'})+'</div></div>':'')+'</section></main></div>';
}
function field(name,label,o={}){
 const attrs='name="'+esc(name)+'" '+(o.required?'required ':'')+(o.auto?'autocomplete="'+esc(o.auto)+'" ':'')+(o.max?'maxlength="'+Number(o.max)+'" ':'')+(o.min!==undefined?(o.type==='number'?'min':'minlength')+'="'+Number(o.min)+'" ':'')+(o.maximum!==undefined?'max="'+Number(o.maximum)+'" ':'')+(o.step?'step="'+esc(o.step)+'" ':'')+(o.placeholder?'placeholder="'+esc(o.placeholder)+'" ':'');
 if(o.type==='checkbox')return '<label class="field inline"><input type="checkbox" '+attrs+(o.value?'checked':'')+'>'+esc(label)+'</label>';
 const el=o.options?'<select '+attrs+'>'+o.options.map(([v,t])=>'<option value="'+esc(v)+'" '+(String(v)===String(o.value??'')?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select>':o.type==='textarea'?'<textarea '+attrs+' rows="3">'+esc(o.value)+'</textarea>':'<input type="'+esc(o.type||'text')+'" '+attrs+' value="'+esc(o.value)+'">';
 return '<label class="field"><span>'+esc(label)+'</span>'+el+(o.hint?'<span class="fine">'+esc(o.hint)+'</span>':'')+'</label>';
}
const v=(r,...keys)=>keys.map(k=>extra(r,k)).find(x=>x!==''&&x!==null&&x!==undefined)??'';
const employeeLabel=r=>employeeUI.name(r,arabic);
const display=(r)=>r.title||v(r,'name','employeeName','label')||'—';
const mainName=(r,sub='')=>'<span class="row-name">'+esc(display(r))+'</span>'+(sub?'<span class="cell-sub">'+esc(sub)+'</span>':'');
const label=(en,ar)=>[en,ar];
const col=(en,ar,render)=>[en,ar,render];
const common=col('Status','الحالة',r=>badge(r.status));
const schemas={
 employees:[col('Employee','الموظف',r=>'<span class="person">'+employeeUI.avatar(r,{esc,initials,arabic})+'<span><span class="row-name">'+esc(employeeLabel(r))+'</span>'+(v(r,'email')?'<span class="cell-sub"><bdi>'+esc(v(r,'email'))+'</bdi></span>':'')+'</span></span>'),col('Department','القسم',r=>quote(v(r,'department'))),col('Role / title','المسمى الوظيفي',r=>quote(v(r,'position','role','jobTitle'))),col('Site','الموقع',r=>quote(v(r,'location','site'))),col('Start date','تاريخ البدء',r=>date(v(r,'startDate','hireDate'))),common],
 reports:[col('Employee','الموظف',r=>mainName(r)),col('Work date','تاريخ العمل',r=>date(v(r,'date')||r.createdAt)),col('In','دخول',r=>esc(clockTime(v(r,'checkIn')))),col('Out','خروج',r=>esc(clockTime(v(r,'checkOut')))),col('Worked','مدة العمل',r=>esc(minutes(v(r,'workedMinutes')))),col('Verification','التحقق',r=>quote(v(r,'verification','reason'))),common],
 payroll:[col('Payroll record','قيد الراتب',r=>mainName(r,v(r,'employeeName','period'))),col('Period','الفترة',r=>quote(v(r,'period'))),col('Base','الأساسي',r=>money(v(r,'base'),v(r,'currency'))),col('Allowances','البدلات',r=>money(v(r,'allowances'),v(r,'currency'))),col('Deductions','الاستقطاعات',r=>money(v(r,'deductions'),v(r,'currency'))),col('Estimate','التقدير',r=>money(v(r,'net','total','netPay'),v(r,'currency'))),common],
 leave:[col('Request','الطلب',r=>mainName(r,v(r,'employeeName','employee','type'))),col('From','من',r=>date(v(r,'start','startDate'))),col('Until','إلى',r=>date(v(r,'end','endDate'))),col('Days','الأيام',r=>quote(v(r,'days'))),col('Type','النوع',r=>quote(v(r,'type'))),common],
 academy:[col('Course','الدورة',r=>mainName(r)),col('Category','الفئة',r=>quote(v(r,'category','track'))),col('Duration','المدة',r=>quote(v(r,'duration'))),common],
 blog:[col('Article','المقال',r=>mainName(r)),col('Updated','آخر تحديث',r=>date(r.updatedAt)),common],
 events:[col('Event','الفعالية',r=>mainName(r)),col('Date','التاريخ',r=>date(v(r,'date','startDate'))),col('Location','الموقع',r=>quote(v(r,'location','venue'))),common],
 lifecycle:[col('Milestone','المرحلة',r=>mainName(r)),col('Employee','الموظف',r=>quote(v(r,'employee','employeeName'))),col('Stage','الفئة',r=>quote(v(r,'stage'))),col('Due date','الموعد',r=>date(v(r,'dueDate','due'))),common],
 projects:[col('Project','المشروع',r=>mainName(r)),col('Owner','المسؤول',r=>quote(v(r,'owner','ownerName'))),col('Due date','الموعد',r=>date(v(r,'dueDate','due'))),common],
 skills:[col('Skill','المهارة',r=>mainName(r,v(r,'category'))),col('Employee','الموظف',r=>quote(v(r,'employee','employeeName'))),col('Proficiency','المستوى',r=>quote(v(r,'level'))),common],
 devices:[col('Browser device','المتصفح المسجل',r=>mainName(r)),col('Requested','تاريخ الطلب',r=>date(r.createdAt)),common]
};
const schema=(m)=>schemas[m]||schemas[m==='attendance'?'reports':m==='salary'?'payroll':m==='vacations'?'leave':'employees'];
const editable=['employees','academy','events','blog','lifecycle','projects','skills'];
const listFor=(m)=>m==='employees'?employeeDirectoryUI.items():registerUI.has(m)?registerUI.items(m):rows(m);
const searchable=(r)=>[r.title,r.status,...Object.values(r.data||{})].filter(x=>typeof x==='string'||typeof x==='number').join(' ').toLocaleLowerCase();
const rowAction=(m,r)=>{
 let b=btn(L('View','عرض'),'view@'+m,{id:r.id,cls:'sm ghost'});
 if(editable.includes(m)&&admin())b+=btn(L('Edit','تعديل'),'edit@'+m,{id:r.id,cls:'sm'});
 if(m==='blog'&&admin())b+=btn(L('Manage cover','إدارة الغلاف'),'blog-cover@blog',{id:r.id,cls:'sm'});
 if(m==='events'&&admin())b+=btn(L('Manage cover','إدارة الغلاف'),'event-cover@events',{id:r.id,cls:'sm'});
 if(m==='employees'&&admin()&&r.data?.hasAccount&&r.status!=='archived')b+=btn(L('Offboard access','إلغاء الوصول عند انتهاء الخدمة'),'offboard-access@employees',{id:r.id,cls:'sm danger'});
 if(m==='employees'&&admin()&&!r.data?.hasAccount)b+=btn(L('Create login','إنشاء دخول'),'invite@employees',{id:r.id,cls:'sm'});
 if(['attendance','reports'].includes(m)&&elevated()&&r.status==='exception-requested')b+=btn(L('Approve exception','اعتماد الاستثناء'),'exception-approve@attendance',{id:r.id,cls:'sm'})+btn(L('Reject exception','رفض الاستثناء'),'exception-reject@attendance',{id:r.id,cls:'sm danger'});
 if(m==='leave'&&elevated()&&!r.own&&r.status==='pending')b+=btn(L('Approve','اعتماد'),'approve@leave',{id:r.id,cls:'sm'})+btn(L('Reject','رفض'),'reject@leave',{id:r.id,cls:'sm danger'});
 if((m==='payroll'||m==='salary')&&admin()&&r.status==='draft')b+=btn(L('Approve','اعتماد'),'approve@payroll',{id:r.id,cls:'sm'});
 if((m==='payroll'||m==='salary')&&admin()&&r.status==='approved')b+=btn(L('Lock','إقفال'),'lock@payroll',{id:r.id,cls:'sm'});
 if(m==='devices'&&admin()&&r.status==='pending')b+=btn(L('Approve','اعتماد'),'approve-device@attendance',{id:r.id,cls:'sm'});
 if(m==='devices'&&admin()&&['active','approved'].includes(r.status))b+=btn(L('Revoke','إلغاء'),'revoke-device@attendance',{id:r.id,cls:'sm danger'});
 return '<div class="actions">'+b+'</div>';
};
function tableBlock(m,{filter=false,max=8,limit=0}={}){
 const q=filter?search.trim().toLocaleLowerCase():'', all=listFor(m), matched=(q?all.filter(r=>searchable(r).includes(q)):all), cols=schema(m), pages=Math.max(1,Math.ceil(matched.length/max)), current=Math.min(page,pages);
 const shown=limit?matched.slice(0,limit):matched.slice((filter?current-1:0)*max,(filter?current:1)*max);
 return '<div class="scroll" tabindex="0" aria-label="'+esc(L('Scrollable records','سجلات قابلة للتمرير'))+'"><table><thead><tr>'+cols.map(([en,ar])=>'<th scope="col">'+esc(L(en,ar))+'</th>').join('')+'<th scope="col">'+esc(L('Actions','إجراءات'))+'</th></tr></thead><tbody>'+(shown.length?shown.map(r=>'<tr>'+cols.map(c=>'<td>'+c[2](r)+'</td>').join('')+'<td>'+rowAction(m,r)+'</td></tr>').join(''):'<tr><td colspan="'+(cols.length+1)+'" class="empty">'+esc(q?L('No matches. Try another search.','لا توجد نتائج مطابقة. جرّب بحثًا آخر.'):L('No records yet.','لا توجد سجلات بعد.'))+'</td></tr>')+'</tbody></table></div><div class="table-meta"><span class="fine">'+shown.length+' / '+matched.length+' '+esc(L('records','سجلات'))+'</span>'+(filter&&pages>1?'<div class="actions">'+(current>1?btn(L('Previous','السابق'),'page-prev',{cls:'sm'}):'')+'<span class="fine">'+current+' / '+pages+'</span>'+(current<pages?btn(L('Next','التالي'),'page-next',{cls:'sm'}):'')+'</div>':'')+'</div>';
}
function card(head,content,opt={}){return '<section class="card"><div class="card-head"><div><h2>'+esc(head)+'</h2>'+(opt.sub?'<p>'+esc(opt.sub)+'</p>':'')+'</div>'+(opt.right||'')+'</div>'+(opt.raw?content:'<div class="card-body">'+content+'</div>')+'</section>'}
function recordCard(m,head,opt={}){return card(head,'<div'+(opt.filter?' id="results"':'')+'>'+tableBlock(m,opt)+'</div>',{raw:true,sub:opt.sub,right:opt.filter?'<input type="search" class="search" id="record-search" placeholder="'+esc(L('Filter records','تصفية السجلات'))+'" aria-label="'+esc(L('Filter records','تصفية السجلات'))+'" value="'+esc(search)+'">':opt.right})}
const stat=(n,t,i,sub='')=>'<div class="stat"><span class="cap">'+icon(i)+esc(t)+'</span><b>'+esc(n)+'</b>'+(sub?'<span class="fine">'+esc(sub)+'</span>':'')+'</div>';
const heading=(m,buttons='')=>'<p class="crumb"><a href="'+activePath()+'?module=dashboard" data-route="dashboard">'+esc(L('Portal','البوابة'))+'</a>　›　'+esc(title(m))+'</p><header class="page-head"><div><h1>'+esc(title(m))+'</h1><p>'+esc(desc(m))+'</p></div>'+(buttons?'<div class="actions">'+buttons+'</div>':'')+'</header>';
const detail=(pairs)=>'<dl class="detail">'+pairs.map(([k,val])=>'<dt>'+esc(k)+'</dt><dd>'+esc(val??'—')+'</dd>').join('')+'</dl>';
const dashNum=n=>new Intl.NumberFormat(arabic?'ar-EG':'en-GB').format(n);
const dashList=items=>'<ul class="dash-legend">'+items.map(([name,n,tone])=>'<li><i class="dash-dot '+tone+'" aria-hidden="true"></i><span>'+esc(name)+'</span><b>'+esc(dashNum(n))+'</b></li>').join('')+'</ul>';
const dashEmpty=()=>'<p class="dash-empty">'+esc(L('No records to chart yet.','لا توجد سجلات لعرضها بعد.'))+'</p>';
function dashBars(series){
 if(!series.some(([,n])=>n))return dashEmpty();
 const max=Math.max(...series.map(([,n])=>n))*1.1;
 const step=320/series.length;
 return '<svg class="dash-plot" viewBox="0 0 340 145" preserveAspectRatio="none" aria-hidden="true">'+[15,55,95,135].map(y=>'<path class="dash-gridline" d="M8 '+y+'H333"/>').join('')+series.map(([label,n,tone],i)=>{const x=arabic?series.length-1-i:i,h=Math.round(119*n/max);return '<rect class="dash-fill '+tone+'" x="'+(17+x*step)+'" y="'+(135-h)+'" width="'+Math.min(22,step-10)+'" height="'+h+'" rx="3"><title>'+esc(label+': '+dashNum(n))+'</title></rect>'}).join('')+'</svg><div class="dash-days">'+series.map(([label,n])=>'<span><small>'+esc(label)+'</small><b>'+esc(dashNum(n))+'</b></span>').join('')+'</div>';
}
function dashDonut(series){
 const total=series.reduce((sum,[,n])=>sum+n,0);
 if(!total)return dashEmpty();
 let offset=0;
 return '<div class="dash-breakdown"><div class="dash-ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="dash-track" r="44" cx="60" cy="60"/>'+series.map(([,n,t])=>{const from=offset;offset+=n/total*100;return '<circle class="dash-stroke '+t+'" r="44" cx="60" cy="60" pathLength="100" transform="rotate(-90 60 60)" stroke-dasharray="'+(n/total*100)+' 100" stroke-dashoffset="'+(-from)+'"/>'}).join('')+'</svg><b>'+esc(dashNum(total))+'</b></div>'+dashList(series)+'</div>';
}
function mountWorkforceAnalytics(){
 const form=$('#workforce-analytics'),output=$('#workforce-results'),status=$('#workforce-status'),download=$('#workforce-export');
 if(!form)return;
 const show=async()=>{
  const q=new URLSearchParams(new FormData(form));
  for(const [k,v] of q)if(!v)q.delete(k);
  download.hidden=true;output.replaceChildren();status.textContent=L('Loading…','جارٍ التحميل…');
  try{
   const report=await api('workforce-analytics?'+q);
   if(!form.isConnected)return;
   form.elements.start.value=report.start;form.elements.end.value=report.end;
   const headings=[L('Date','التاريخ'),L('Check-ins','الحضور'),L('Completed sessions','الجلسات المكتملة'),L('Worked minutes','دقائق العمل'),L('Approved leave starts','بداية الإجازات المعتمدة')];
   output.innerHTML='<p>'+esc(L('Active employees now: ','الموظفون النشطون حاليًا: '))+esc(report.activeHeadcount)+'</p><div tabindex="0" style="overflow:auto"><table><thead><tr>'+headings.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+report.days.map(d=>'<tr>'+[d.date,d.checkIns,d.completed,d.workedMinutes,d.approvedLeaveStarts].map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
   download.href='/api/workforce-analytics?'+new URLSearchParams({start:report.start,end:report.end,format:'csv'});download.hidden=false;
   status.textContent='';
  }catch(e){if(form.isConnected)status.textContent=L('Could not load the report. Choose a window of up to 31 days.','تعذّر تحميل التقرير. اختر فترة لا تزيد على ٣١ يومًا.');}
 };
 form.addEventListener('submit',e=>{e.preventDefault();show();});show();
}
function dashboard(){
 const employees=rows('employees'), leave=rows('leave'), attendance=rows('attendance'), payroll=rows('payroll'), trial=ws().trialEnds||ws().trialEndsAt;
 const actual=attendance.filter(r=>r.status==='checked-in'||r.status==='complete');
 let zone=cfg().timezone||'UTC', keyFormat;
 try{keyFormat=new Intl.DateTimeFormat('en',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'})}catch{zone='UTC';keyFormat=new Intl.DateTimeFormat('en',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'})}
 const dp=Object.fromEntries(keyFormat.formatToParts(new Date()).map(x=>[x.type,x.value])), end=Date.UTC(+dp.year,+dp.month-1,+dp.day);
 const weekday=new Intl.DateTimeFormat(arabic?'ar-EG':'en-GB',{weekday:'short',timeZone:'UTC'});
 const tally=new Map();
 for(const r of actual){const day=String(v(r,'date')||r.createdAt||'').slice(0,10);tally.set(day,(tally.get(day)||0)+1)}
 const week=Array.from({length:7},(_,i)=>{const d=new Date(end-(6-i)*86400000);return [weekday.format(d),tally.get(d.toISOString().slice(0,10))||0,'purple']});
 const buckets=(rs,types)=>{
  const counts=new Map();for(const r of rs)counts.set(r.status,(counts.get(r.status)||0)+1);
  return types.map(([key,en,ar,t])=>[L(en,ar),key==='other'?rs.length-types.reduce((n,[k])=>n+(k==='other'?0:counts.get(k)||0),0):counts.get(key)||0,t]);
 };
 const leaveSeries=buckets(leave,[['approved','Approved','معتمدة','teal'],['pending','Pending','قيد المراجعة','purple'],['rejected','Declined','مرفوضة','amber'],['other','Other','أخرى','grey']]);
 const dept=new Map();for(const r of employees){const name=String(v(r,'department')||L('Unassigned','دون قسم'));dept.set(name,(dept.get(name)||0)+1)}
 const dsort=[...dept].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
 const depts=dsort.slice(0,4);if(dsort.length>4)depts.push([L('Other departments','أقسام أخرى'),dsort.slice(4).reduce((n,[,k])=>n+k,0)]);
 const punchSeries=buckets(attendance,[['complete','Checked out','تم تسجيل الانصراف','teal'],['checked-in','Checked in','تم تسجيل الحضور','purple'],['exception-requested','Exception pending','استثناء قيد المراجعة','amber'],['other','Other records','سجلات أخرى','grey']]);
 const all=xs=>xs.length;
 const latest=[...leave].sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))).slice(0,4);
 const feed='<ul class="dash-feed">'+latest.map(r=>'<li><div><strong>'+esc(display(r))+'</strong><small>'+date(r.createdAt)+'</small></div>'+badge(r.status)+'</li>').join('')+'</ul>';
 return heading('dashboard',aBtn(L('Time clock','ساعة الحضور'),'attendance','primary'))+
 '<div class="dash-scope"><span>'+esc(L('Overview · records you can access','نظرة عامة · السجلات المتاحة لك'))+'</span><span>'+esc(zone)+'</span></div>'+
 (trial?info(L('Trial end: ','نهاية الفترة التجريبية: ')+date(trial)):'')+
 '<div class="stats dash-stats">'+stat(dashNum(all(employees)),L('Employee records','سجلات الموظفين'),'employees')+stat(dashNum(all(actual)),L('Attendance sessions','جلسات الحضور'),'attendance')+stat(dashNum(leave.filter(r=>r.status==='pending').length),L('Pending leave','إجازات قيد المراجعة'),'leave')+(admin()?stat(dashNum(payroll.filter(r=>r.status==='draft').length),L('Payroll drafts','مسودات الرواتب'),'payroll'):stat(dashNum(all(leave)),L('Leave requests','طلبات الإجازة'),'leave'))+'</div>'+
 '<div class="dash-grid">'+card(L('Attendance activity','نشاط الحضور'),dashBars(week),{sub:L('Check-ins by work date · last 7 days','تسجيلات الحضور حسب تاريخ العمل · آخر ٧ أيام')})+
 card(L('Leave breakdown','حالات الإجازات'),dashDonut(leaveSeries),{sub:L('Requests grouped by status','الطلبات بحسب الحالة')})+
 card(L('Employees by department','الموظفون حسب القسم'),depts.length?'<div class="dash-depts">'+depts.map(([label,n])=>'<div><span>'+esc(label)+'</span><progress aria-label="'+esc(label)+'" value="'+n+'" max="'+employees.length+'"></progress><b>'+esc(dashNum(n))+'</b></div>').join('')+'</div>':dashEmpty(),{sub:L('Most represented departments in your view','الأقسام الأكثر ظهورًا في سجلاتك')})+
 card(L('Attendance record status','حالات سجلات الحضور'),dashDonut(punchSeries),{sub:L('Sessions and exceptions','الجلسات والاستثناءات')})+'</div>'+
 (admin()?card(L('Workforce analytics','تحليلات القوى العاملة'),'<p>'+esc(L('Exact workspace totals. The date window uses recorded work dates and planned leave start dates, not absence or payroll totals.','إجماليات مساحة العمل. تستند الفترة إلى تواريخ العمل المسجلة وتواريخ بدء الإجازات المخططة، لا إلى الغياب أو الرواتب.'))+'</p><form id="workforce-analytics" class="form">'+field('start',L('Start date','تاريخ البداية'),{type:'date'})+field('end',L('End date','تاريخ النهاية'),{type:'date'})+'<button class="btn primary" type="submit">'+esc(L('Run report','عرض التقرير'))+'</button></form><p id="workforce-status" role="status"></p><a id="workforce-export" class="btn sm" hidden>'+esc(L('Download daily CSV','تنزيل ملف CSV اليومي'))+'</a><div id="workforce-results"></div>'):'')+
 card(L('Recent leave activity','نشاط الإجازات الأخير'),latest.length?feed:dashEmpty(),{right:aBtn(L('Open leave','عرض الإجازات'),'leave','sm')});
}
function attendance(){
 const policy=cfg(), onsite=policy.attendanceMode==='onsite', required=Boolean(policy.deviceRequired), current=rows('attendance');
 return heading('attendance',btn(L('Request an exception','طلب استثناء'),'create@exceptions',{icon:'add'}))+'<section class="hero"><div><p class="eyebrow">'+esc(L('Time clock','ساعة الحضور'))+'</p><h2>'+esc(L('Record a work session','سجّل جلسة عمل'))+'</h2><p>'+esc(onsite?L('The system checks location only when you punch, using this site’s configured boundary.','يتحقق النظام من الموقع فقط عند التسجيل وباستخدام نطاق موقع العمل المحدد.'):L('The current workspace policy allows regular browser check-in and check-out.','تسمح سياسة مساحة العمل الحالية بتسجيل الحضور والانصراف من المتصفح.'))+'</p></div><div class="actions">'+btn(L('Check in','تسجيل الحضور'),'check-in@attendance',{icon:'attendance',cls:'primary'})+btn(L('Check out','تسجيل الانصراف'),'check-out@attendance',{icon:'logout'})+'</div></section><div class="cols">'+card(L('Attendance policy','سياسة الحضور'),detail([[L('Mode','الوضع'),onsite?L('On-site boundary','نطاق موقع العمل'):L('Flexible','مرن')],[L('Site','الموقع'),policy.siteName||'—'],[L('Approved browser required','يلزم متصفح معتمد'),required?L('Yes','نعم'):L('No','لا')],[L('Recorded sessions','الحركات المسجلة'),current.length]]))+card(L('Browser enrollment','تسجيل المتصفح'),'<p class="muted" style="margin-block-end:11px">'+esc(L('Approval is tied to this browser profile, not an immutable hardware ID. Clearing cookies can require re-enrollment.','يرتبط الاعتماد بهذا المتصفح وليس بمعرّف عتاد دائم. قد يتطلب حذف ملفات الارتباط تسجيلًا جديدًا.'))+'</p>'+btn(L('Enroll this browser','سجّل هذا المتصفح'),'create@devices',{icon:'add'}))+'</div>'+recordCard('devices',L('Device requests','طلبات المتصفحات'),{max:6})+recordCard('attendance',L('Recent attendance','حركات الحضور الأخيرة'),{max:6,right:aBtn(L('Open report','فتح التقرير'),'reports','sm')});
}
const registerEntityLabel=value=>value?.status==='attributed'?[value.name,value.code,value.country].filter(Boolean).join(' · '):value?.status==='legacy'?L('Not recorded','غير مسجّل'):L('Assignment needs review','التعيين يحتاج إلى مراجعة');
function screen(){
 const m=module;
 if(m==='employees')return employeeDirectoryUI.render({L,esc,heading,card,admin:admin(),btn});
 if(m==='workflow')return handoffUI.render({L,esc,heading,info,card,elevated:elevated(),admin:admin()});
 if(m==='entity-access')return entityAccessUI.render({L,esc,heading,info,card,activePath,admin:admin()});
 if(Object.hasOwn(entityUI.definitions,m))return entityUI.render(m,{L,esc,heading,info,card,activePath,admin:admin(),canRead:entityVisible(m)});
 if(Object.hasOwn(organisationUI.definitions,m))return organisationUI.render(m,{L,esc,heading,info,card,aBtn,icon,initials,organisation:state?.organisation});
 if(m==='users')return accountsUI.render({L,esc,heading,info,card,aBtn,admin,rows,date});
 if(Object.hasOwn(workforceUI.definitions,m))return workforceUI.render(m,{L,esc,rows,admin,elevated,heading,info,card,btn});
 if(m==='dashboard')return dashboard();
 if(m==='academy'&&state.learning)return heading(m,admin()?btn(L('Add course','إضافة دورة'),'create@academy',{icon:'add',cls:'primary'}):'')+learningUI.render({L,esc,field,card,info,btn,data:state.learning,courses:rows('academy'),employees:rows('employees'),isAdmin:admin(),date})+recordCard(m,L('Course catalog','دليل الدورات'),{filter:true});
 if(m==='attendance')return attendance();
 if(m==='shifts')return shiftUI.render({L,esc,heading,card,info,field});
 if(m==='settings')return settingsPage();
 if(m==='documents')return documentUI.render({L,esc,heading,card,info,field,allowed:state.documentPilot,mimeMode:state.documentMimeFixture,hosted:state.documentHosted});
 if(reviewUI.has(m))return reviewUI.render(m,{L,esc,heading,card,info,allowed:reviewAllowed(m)});
 if(registerUI.has(m))return registerUI.render(m,{L,esc,heading,card,field,btn,st});
 if(m==='salary')return heading(m)+(admin()?card(L('Draft calculation','حساب المسودة'),'<form class="form" id="salary-form">'+formFields('salary')+'<p class="fine" id="salary-preview"></p><div class="form-end"><button class="btn primary" type="submit">'+esc(L('Save draft','حفظ المسودة'))+'</button></div></form>'):'')+info(L('These are estimates only. Taxes, mandatory contributions, filings and payments are not processed.','هذه تقديرات فقط. لا تتم معالجة الضرائب أو الاشتراكات الإلزامية أو الإقرارات أو المدفوعات.'),true)+recordCard(m,L('Salary drafts','مسودات الرواتب'),{filter:true});
 if(m==='payroll')return heading(m,(admin()?aBtn(L('Create a salary draft','إنشاء مسودة راتب'),'salary','primary'):'')+btn(L('Export CSV','تصدير CSV'),'export@payroll',{icon:'reports'}))+info(L('Approval and locking are internal workflow steps; neither pays employees nor files taxes.','الاعتماد والإقفال إجراءان داخليان ولا يترتب عليهما صرف الرواتب أو تقديم الإقرارات.'),true)+recordCard(m,L('Payroll drafts and runs','مسيرات الرواتب والمسودات'),{filter:true});
 if(m==='vacations')return heading(m)+'<div class="stats">'+stat(rows('vacations').length,L('Approved requests','الطلبات المعتمدة'),'leave')+stat(rows('vacations').reduce((s,r)=>s+(Number(v(r,'days'))||0),0),L('Approved days shown','أيام الإجازات المعتمدة المعروضة'),'vacations')+stat(cfg().leaveDays??'—',L('Default days per year','الأيام الافتراضية سنويًا'),'settings')+'</div>'+info(L('The company default is not an individual entitlement or a statutory balance.','الافتراضي الخاص بالشركة ليس استحقاقًا فرديًا أو رصيدًا قانونيًا.'))+recordCard(m,L('Approved vacation records','سجلات الإجازات المعتمدة'),{filter:true});
 return heading(m,admin()?btn(L('Add record','إضافة سجل'),'create@'+m,{icon:'add',cls:'primary'}):'')+recordCard(m,title(m),{filter:true});
}
const shape={
 employees:[['title','Full name','الاسم الكامل',{required:true}],['email','Work email','البريد الوظيفي',{type:'email'}],['department','Department','القسم'],['position','Job title','المسمى الوظيفي'],['location','Site / city','الموقع / المدينة'],['startDate','Start date','تاريخ البدء',{type:'date'}]],
 academy:[['title','Course title','اسم الدورة',{required:true}],['category','Category','الفئة'],['duration','Duration','المدة'],['notes','Course instructions (plain text)','تعليمات الدورة (نص)',{max:600}]],
 blog:[['title','Article title','عنوان المقال',{required:true}],['articleBody','Article text','نص المقال',{type:'textarea',max:6000}]],
 events:[['title','Event title','اسم الفعالية',{required:true}],['date','Event date','تاريخ الفعالية',{type:'date'}],['location','Location','الموقع']],
 lifecycle:[['title','Milestone','المرحلة',{required:true}],['employee','Employee','الموظف'],['stage','Stage','الفئة',{choices:[['Onboarding','Onboarding','التأهيل'],['Development','Development','التطوير'],['Offboarding','Offboarding','إنهاء الخدمة']]}],['dueDate','Due date','الموعد',{type:'date'}]],
 projects:[['title','Project name','اسم المشروع',{required:true}],['owner','Owner','المسؤول'],['dueDate','Due date','الموعد',{type:'date'}]],
 skills:[['title','Skill','المهارة',{required:true}],['employee','Employee','الموظف'],['level','Proficiency','مستوى الإتقان',{choices:[['Beginner','Beginner','مبتدئ'],['Intermediate','Intermediate','متوسط'],['Advanced','Advanced','متقدم'],['Expert','Expert','خبير']]}]],
 leave:[['title','Request title','عنوان الطلب',{required:true}],['type','Leave type','نوع الإجازة',{choices:[['annual','Annual','سنوية'],['personal','Personal','شخصية'],['sick','Sick','مرضية'],['other','Other','أخرى']]}],['start','Start date','تاريخ البدء',{type:'date',required:true}],['end','End date','تاريخ الانتهاء',{type:'date',required:true}],['days','Requested days','الأيام المطلوبة',{type:'number',min:1,maximum:365,step:'1',required:true}]],
 devices:[['label','Browser label','اسم المتصفح',{required:true}]],
 exceptions:[['date','Work date','تاريخ العمل',{type:'date',required:true}],['reason','Reason','السبب',{type:'textarea',required:true,max:400}]],
 invite:[['email','Work email','البريد الوظيفي',{type:'email',required:true}],['role','Role','الدور',{choices:[['employee','Employee','موظف'],['manager','Manager','مدير']]}],['password','Initial password','كلمة المرور المؤقتة',{type:'password',required:true,min:12,max:128,auto:'new-password'}]],
 salary:[['title','Reference name','الاسم المرجعي',{required:true}],['employeeId','Employee (optional)','الموظف (اختياري)',{choices:()=>[['',L('None','لا يوجد'),L('None','لا يوجد')],...rows('employees').map(x=>[x.id,display(x),display(x)])]}],['period','Pay period (YYYY-MM)','فترة الراتب',{type:'month'}],['currency','Currency (ISO code)','العملة (رمز ISO)',{max:3,default:()=>cfg().currency||'USD',required:true}],['base','Base pay','الراتب الأساسي',{type:'number',min:0,step:'0.01',required:true}],['allowances','Allowances','البدلات',{type:'number',min:0,step:'0.01',default:0}],['deductions','Deductions','الاستقطاعات',{type:'number',min:0,step:'0.01',default:0}]]
};
const choices=(options)=>options.map(([key,en,ar])=>[key,L(en,ar)]);
const allStatus=[['active','Active','نشط'],['planned','Planned','مخطط'],['draft','Draft','مسودة'],['completed','Completed','مكتمل']];
const statuses={
 employees:[['active','Active','نشط'],['inactive','Inactive','غير نشط']],
 academy:[['draft','Draft','مسودة'],['active','Active','نشط'],['completed','Completed','مكتمل']],
 blog:[['draft','Draft (admins only)','مسودة (للمديرين فقط)'],['published','Published (workspace members)','منشور (لأعضاء مساحة العمل)']],
 events:[['planned','Planned','مخطط'],['completed','Completed','مكتمل'],['cancelled','Cancelled','ملغى']],
 lifecycle:allStatus, projects:allStatus,
 skills:[['active','Active','نشط'],['draft','Draft','مسودة']]
};
function formFields(m,r){
 const fields=(shape[m]||[]).map(([name,en,ar,o={}])=>{
  let source=r?(name==='title'?r.title:extra(r,name)):(typeof o.default==='function'?o.default():o.default);
  if(o.type==='date'&&source)source=String(source).slice(0,10);
  let ch=o.choices?(typeof o.choices==='function'?o.choices():o.choices):null;
  return field(name,L(en,ar),{...o,value:source,options:ch?choices(ch):undefined,max:o.max??(!o.type?120:undefined)});
 });
 if(statuses[m])fields.push(field('status',L('Status','الحالة'),{options:choices(statuses[m]),value:r?.status}));
 return '<div class="form-grid">'+fields.join('')+'</div>';
}
const policyCountry=country=>country==='EG'?L('Egypt','مصر'):L('Custom / manual','مخصص / يدوي');
const policyDate=stamp=>stamp?new Intl.DateTimeFormat(arabic?'ar-EG':'en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(new Date(stamp))+' UTC':L('Existing workspace','مساحة العمل الحالية');
const policyField=k=>({timezone:L('Time zone','المنطقة الزمنية'),currency:L('Currency','العملة'),locale:L('Language','اللغة'),workweek:L('Working days','أيام العمل'),leaveDays:L('Annual leave days','أيام الإجازة السنوية'),attendanceMode:L('Attendance mode','وضع الحضور'),deviceRequired:L('Approved device required','يلزم جهاز معتمد')})[k]||k;
const policyValue=(k,v)=>{
 if(v===undefined||v===null)return '—';
 if(k==='workweek'&&Array.isArray(v))return v.map(d=>new Intl.DateTimeFormat(arabic?'ar-EG':'en-GB',{weekday:'short',timeZone:'UTC'}).format(new Date(Date.UTC(2026,0,4+Number(d))))).join(' · ');
 if(k==='attendanceMode')return v==='onsite'?L('On-site','في الموقع'):L('Flexible','مرن');
 if(k==='deviceRequired')return v?L('Yes','نعم'):L('No','لا');
 return String(v);
};
const policyUnchanged=()=>L('Workweek, leave, holiday, overtime, tax and social insurance rules are not enabled by this pack. Existing manual policies are not a certification of compliance. No pay is issued or filed.','لا تفعّل هذه الحزمة قواعد أيام العمل أو الإجازات أو العطلات أو العمل الإضافي أو الضرائب أو التأمينات الاجتماعية. الإعدادات اليدوية لا تعني اعتماد الامتثال. لا تُصرف الرواتب ولا تُقدَّم الإقرارات.');
function policySettings(){
 const p=state.countryPolicy;if(!p)return '';
 const history=p.history.map(r=>'<details><summary>'+esc(policyCountry(r.country)+' · '+r.version+' · '+policyDate(r.effectiveAt))+'</summary>'+detail([[L('Revision','المراجعة'),r.revision],[L('Change type','نوع التغيير'),r.kind==='activation'?L('Country pack selected','تم تحديد حزمة الدولة'):r.kind==='override'?L('Manual adjustment','تعديل يدوي'):L('Original settings','الإعدادات الأصلية')],[L('Changed by (account ID)','منفذ التغيير (معرّف الحساب)'),r.actor||'—'],...Object.entries(r.settings).map(([k,v])=>[policyField(k),policyValue(k,v)])])+'</details>').join('');
 return card(L('Country and policy pack','الدولة وحزمة السياسات'),detail([[L('Active country pack','حزمة الدولة النشطة'),policyCountry(p.active.country)+' · '+p.active.version],[L('Current revision','المراجعة الحالية'),p.active.revision],[L('Effective date','تاريخ السريان'),policyDate(p.active.effectiveAt)]])+
 '<div class="policy-settings"><p>'+esc(L('Egypt offers two operating defaults: Africa/Cairo time and EGP currency. You can apply both or keep your current settings.','توفّر حزمة مصر إعدادين تشغيليين افتراضيين: توقيت القاهرة والجنيه المصري. يمكنك تطبيقهما معًا أو الإبقاء على إعداداتك الحالية.'))+'</p>'+
 '<p class="muted">'+esc(policyUnchanged())+'</p><p><a href="https://eta.gov.eg/sites/default/files/2026-03/law.no_.14.of_.2025.pdf" rel="noopener noreferrer" target="_blank">'+esc(L('Egyptian Labour Law No. 14 of 2025 (official reference, not enforced here)','قانون العمل المصري رقم ١٤ لسنة ٢٠٢٥ (مرجع رسمي لا يُطبَّق آليًا هنا)'))+'</a></p>'+
 '<form id="policy-preview-form" class="form"><div class="form-grid">'+field('country',L('Country pack','حزمة الدولة'),{options:p.packs.map(x=>[x.country,policyCountry(x.country)]),value:p.active.country})+field('mode',L('Handle existing settings','التعامل مع الإعدادات الحالية'),{options:[['preserve',L('Keep all current settings','الإبقاء على جميع الإعدادات الحالية')],['defaults',L('Apply the pack’s operating defaults','تطبيق الإعدادات التشغيلية الافتراضية للحزمة')]],value:'preserve'})+'</div><p class="msg-error" role="alert"></p><button class="btn primary" type="submit">'+esc(L('Preview change','معاينة التغيير'))+'</button></form>'+
 (history?'<details><summary>'+esc(L('Policy revision history','سجل مراجعات السياسات'))+'</summary>'+history+'</details>':'')+'</div>');
}
async function previewCountry(form){
 const d=formObj(form);if(d.country==='custom')d.mode='preserve';
 const p=await api('action',{module:'settings',action:'preview-policy',data:d});
 const changes=p.changes.map(x=>[policyField(x.field),policyValue(x.field,x.from)+' → '+policyValue(x.field,x.to)]);
 dialog(L('Review country policy change','راجع تغيير سياسة الدولة'),
 '<form id="policy-activate-form" class="form" data-country="'+esc(p.pack.country)+'" data-mode="'+esc(d.mode)+'" data-token="'+esc(p.token)+'">'+
 detail([[L('Selected pack','الحزمة المحددة'),policyCountry(p.pack.country)+' · '+p.pack.version],...changes])+
 (!changes.length?'<p>'+esc(L('Your current operating settings will be kept.','سيتم الإبقاء على إعداداتك التشغيلية الحالية.'))+'</p>':'')+
 '<p>'+esc(L('Activation takes effect immediately for new work. Existing records are not rewritten.','يسري التفعيل فورًا على العمليات الجديدة. لا تُعدّل السجلات القائمة.'))+'</p><p class="muted">'+esc(policyUnchanged())+'</p><p class="msg-error" role="alert"></p><div class="form-end">'+btn(L('Cancel','إلغاء'),'close-dialog')+'<button class="btn primary" type="submit">'+esc(L('Apply now','التطبيق الآن'))+'</button></div></form>');
}

function settingsPage(){
 if(!admin())return heading('settings')+info(L('Only workspace administrators can change policy.','يمكن لمديري مساحة العمل فقط تغيير السياسات.'));
 const c=cfg(), days=Array.isArray(c.workweek)?c.workweek:[1,2,3,4,5];
 const weekdays=choices([[0,'Sunday','الأحد'],[1,'Monday','الاثنين'],[2,'Tuesday','الثلاثاء'],[3,'Wednesday','الأربعاء'],[4,'Thursday','الخميس'],[5,'Friday','الجمعة'],[6,'Saturday','السبت']]);
 return heading('settings')+policySettings()+info(L('These defaults are configurable, not country-specific employment or payroll rules.','هذه إعدادات قابلة للتخصيص وليست قواعد توظيف أو رواتب معتمدة لأي دولة.'),true)+card(L('Company policy defaults','إعدادات سياسات الشركة'),'<form id="settings-form" class="form"><div class="form-grid">'+field('timezone',L('Time zone (IANA)','المنطقة الزمنية (IANA)'),{value:c.timezone||'Africa/Cairo',required:true,max:80})+field('currency',L('Currency (ISO code)','العملة (رمز ISO)'),{value:c.currency||'USD',required:true,max:3})+field('locale',L('Company language','لغة الشركة'),{options:[['en','English'],['ar','العربية']],value:c.locale||'en'})+field('leaveDays',L('Default annual leave days','الإجازة السنوية الافتراضية'),{type:'number',value:c.leaveDays??21,min:0,maximum:365,required:true})+field('attendanceMode',L('Attendance mode','وضع الحضور'),{options:[['flexible',L('Flexible','مرن')],['onsite',L('On-site boundary','نطاق موقع العمل')]],value:c.attendanceMode||'flexible'})+field('siteName',L('Site name','اسم الموقع'),{value:c.siteName||'',max:100})+field('siteLat',L('Site latitude','خط عرض الموقع'),{type:'number',min:-90,maximum:90,step:'any',value:c.siteLat})+field('siteLng',L('Site longitude','خط طول الموقع'),{type:'number',min:-180,maximum:180,step:'any',value:c.siteLng})+field('radiusMeters',L('Allowed radius (meters)','النطاق المسموح (بالمتر)'),{type:'number',min:30,maximum:2000,value:c.radiusMeters??150,required:true})+field('deviceRequired',L('Require approved browser','يلزم متصفح معتمد'),{type:'checkbox',value:c.deviceRequired})+'</div><fieldset class="note"><legend>'+esc(L('Working days','أيام العمل'))+'</legend><div class="actions">'+weekdays.map(([value,name])=>'<label class="field inline"><input type="checkbox" name="workweek" value="'+value+'" '+(days.map(Number).includes(Number(value))?'checked':'')+'>'+esc(name)+'</label>').join('')+'</div></fieldset><div class="form-end"><button class="btn primary" type="submit">'+esc(L('Save policy','حفظ السياسة'))+'</button></div></form>')+recordCard('devices',L('Browser approvals','اعتمادات المتصفحات'),{max:8});
}
modal.addEventListener('close',()=>{if(!modal.open)uploadUI.unmount(modal);});
function dialog(head,body){
 uploadUI.unmount(modal);
 modal.classList.toggle('employee-dialog',body.includes('data-employee-panel'));
 modal.innerHTML='<div class="modal-head"><h2 id="modal-title">'+esc(head)+'</h2>'+btn(L('Close','إغلاق'),'close-dialog',{icon:'close',iconOnly:true,cls:'icon ghost'})+'</div><div class="modal-body">'+body+'</div>';
 if(!modal.open)modal.showModal();
 uploadUI.mount(modal,L);
}
function editDialog(m,r=null){
 if(m==='employees')return dialog(r?L('Edit employee profile','تعديل ملف الموظف'):L('New employee','موظف جديد'),employeeUI.editor(r,{L,esc,btn,badge,field,initials,arabic}));
 const mapped=['devices','exceptions'].includes(m)?'attendance':m==='invite'?'employees':m;
 const action=m==='devices'?'enroll':m==='exceptions'?'exception':m==='invite'?'invite':m==='leave'?'request':r?'update':'create';
 const fields=formFields(m,m==='invite'?(r?{data:{email:r.data?.email}}:null):r);
 dialog(m==='devices'?L('Enroll browser','تسجيل المتصفح'):m==='exceptions'?L('Request an attendance exception','طلب استثناء للحضور'):m==='invite'?L('Create a pilot login','إنشاء دخول تجريبي'):m==='leave'?L('New leave request','طلب إجازة جديد'):r?L('Edit record','تعديل السجل'):L('New record','سجل جديد'),'<form class="form" id="edit-form" data-module="'+mapped+'" data-action="'+action+'" data-id="'+esc(r?.id||'')+'">'+fields+'<p class="msg-error" id="edit-error" role="alert"></p><div class="form-end">'+(r&&editable.includes(m)?btn(L('Archive','أرشفة'),'archive@'+m,{id:r.id,cls:'danger'}):'')+btn(L('Cancel','إلغاء'),'close-dialog')+'<button class="btn primary" type="submit">'+esc(m==='leave'?L('Submit request','إرسال الطلب'):L('Save','حفظ'))+'</button></div></form>');
}
function viewDialog(m,r){
 if(m==='blog'){
  const cover=r.data?.hasCover?'<img class="event-cover" src="/api/blog-cover?id='+encodeURIComponent(r.id)+'&amp;v='+encodeURIComponent(r.data.coverUpdatedAt||'')+'" alt="">':'';
  return dialog(display(r),cover+'<article class="internal-article" dir="auto">'+esc(r.data?.articleBody||L('No text yet.','لا يوجد نص بعد.'))+'</article>');
 }
 if(m==='employees')return dialog(L('Employee profile','ملف الموظف'),employeeUI.profile(r,{L,esc,btn,badge,icon,initials,arabic,admin:admin(),selfId:uid(),linkedEmployee:state?.user?.employeeId}));
 const fields=shape[m==='salary'||m==='payroll'?'salary':m==='vacations'?'leave':m]||[];
 const ds=fields.filter(([k])=>k!=='title').flatMap(([k,en,ar])=>{let val=extra(r,k);return val!==''&&typeof val!=='object'?[[L(en,ar),val]]:[]});
 if(!ds.length){
  const known={employeeName:L('Employee','الموظف'),employeeEmail:L('Email','البريد الإلكتروني'),type:L('Type','النوع'),site:L('Site','الموقع'),siteName:L('Site','الموقع'),mode:L('Attendance mode','وضع الحضور'),at:L('Time','الوقت'),timestamp:L('Time','الوقت'),label:L('Browser label','اسم المتصفح')};
  for(const [k,n] of Object.entries(known)){const val=extra(r,k);if(val!==''&&typeof val!=='object')ds.push([n,val])}
 }
 if(m==='reports')ds.push(
  [L('Work date','تاريخ العمل'),date(v(r,'date')||r.createdAt)],
  [L('Checked in','تسجيل الحضور'),clockTime(v(r,'checkIn'))],
  [L('Checked out','تسجيل الانصراف'),clockTime(v(r,'checkOut'))],
  [L('Worked','مدة العمل'),minutes(v(r,'workedMinutes'))],
  [L('Verification','التحقق'),v(r,'reason','verification')||'—']
 );
 if(registerUI.has(m)&&admin())ds.push([L('Legal entity','الكيان القانوني'),registerEntityLabel(r.entityAttribution)]);
 if(m==='salary'||m==='payroll')ds.push([L('Net estimate','صافي التقدير'),money(v(r,'net','total','netPay'),v(r,'currency'))]);
 const cover=m==='events'&&r.data?.hasCover?'<img class="event-cover" src="/api/event-cover?id='+encodeURIComponent(r.id)+'&amp;v='+encodeURIComponent(r.data.coverUpdatedAt||'')+'" alt="">':'';
 dialog(display(r),cover+detail([[L('Status','الحالة'),st[r.status]?L(st[r.status][0],st[r.status][1]):r.status],...ds,[L('Created','تاريخ الإنشاء'),date(r.createdAt)]]));
}
let routeRequest=0;
async function setRoute(m,replace=false){
 const request=++routeRequest, current=uid();
 if(!Object.hasOwn(defs,m))m='dashboard';
 if(m==='settings'&&!admin())m='dashboard';
 if(state?.directoryOnly&&!lightweight(m)){
  const loaded=await setEntityCapability(await api('state'));
  if(request!==routeRequest||current!==uid())return;
  state=loaded?.user?loaded:null;
 }else if(state?.user&&lightweight(m)&&!state.directoryOnly)state=directoryShell(state);
 module=m;search='';page=1;
 const url=activePath()+(m==='dashboard'?'':'?module='+m);
 history[replace?'replaceState':'pushState']({},'',url);draw();window.scrollTo(0,0);
}
async function doAction(m,action,data){
 await api('action',{module:m,action,data});
 await refresh(); if(modal.open)modal.close();draw();
 flash(L('Changes saved.','تم حفظ التغييرات.'));
}
function formObj(f){
 const out={};
 for(const el of f.elements){if(!el.name||el.disabled)continue;
  if(el.name==='workweek'){if(el.checked)(out.workweek??=[]).push(Number(el.value));continue}
  if(el.type==='checkbox')out[el.name]=el.checked;else if(el.type==='number'){if(el.value!=='')out[el.name]=Number(el.value)}
  else if(el.value!==''&&el.value!==undefined)out[el.name]=el.value;
 }
 if(f.id==='settings-form'&&!out.workweek)out.workweek=[];
 if(out.currency)out.currency=out.currency.trim().toUpperCase();
 return out;
}
function csv(m,data=listFor(m)){
 const keys=m==='reports'?['date','checkIn','checkOut','workedMinutes','verification']:['period','currency','base','allowances','deductions','net'];
 const cell=x=>{let s=String(x??'');if(/^[\uFEFF\s]*[=+@\-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 const content=[['title','status','createdAt',...keys],...data.map(r=>[r.title,r.status,r.createdAt,...keys.map(k=>extra(r,k))])].map(arr=>arr.map(cell).join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob(['\uFEFF'+content],{type:'text/csv;charset=utf-8'}));
 const el=document.createElement('a');el.href=url;el.download='arrow-hr-'+m+(m==='reports'?'-page':'')+'.csv';document.body.appendChild(el);el.click();el.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function punch(action){
 let coords={};
 if((action==='check-out'?(state.checkoutMode||cfg().attendanceMode):cfg().attendanceMode)==='onsite'){
  if(!navigator.geolocation)throw new Error(L('Location is unavailable. Use HTTPS or contact your administrator.','الموقع غير متاح. استخدم HTTPS أو اتصل بمدير النظام.'));
  const position=await new Promise((ok,no)=>navigator.geolocation.getCurrentPosition(ok,()=>no(new Error(L('Allow location at the moment you punch, or ask your administrator for help.','اسمح بالوصول إلى الموقع عند التسجيل أو اطلب مساعدة مدير النظام.'))),{enableHighAccuracy:true,timeout:12000,maximumAge:0}));
  coords={lat:position.coords.latitude,lng:position.coords.longitude,accuracy:position.coords.accuracy};
 }
 return doAction('attendance',action,coords);
}
function busy(button,flag){if(button){button.disabled=flag;button.setAttribute('aria-busy',String(flag))}}
async function login(body,path){
 await api(path,body);await refresh();if(!state)throw new Error(L('Sign-in did not return a workspace.','لم يفتح تسجيل الدخول مساحة عمل.'));
 module=moduleFromUrl();if(module==='settings'&&!admin())module='dashboard';
 if(path==='trial')await setRoute('dashboard',true);else draw();
}
function navToggle(close=false){
 const layout=$('.layout'), toggle=$('.hamburger');if(!layout)return;
 const open=!close&&!layout.classList.contains('open');
 layout.classList.toggle('open',open);toggle?.setAttribute('aria-expanded',String(open));
 if(open)$('#rail a[aria-current="page"]')?.focus();else toggle?.focus();
}
async function command(el){
 const [c,m]=el.dataset.cmd.split('@');const id=el.dataset.id;
 if(c.startsWith('workforce:'))return doAction(m,c.slice(10),c==='workforce:request-benefit'?{planId:id}:{id});const record=id?listFor(m).find(x=>x.id===id):null;
 if(c==='theme'){theme=theme==='dark'?'light':'dark';save('theme',theme);themeRoot();draw();$('.top [data-cmd=theme], .auth-top [data-cmd=theme]')?.focus();return}
 if(c==='preview-workspaces'){
  const {options,fixtureGrant,invitationExpires,canAcceptFixture,canProveFixture}=await api('workspace-preview/memberships');
  const codeField=(id,en,ar)=>'<p><label for="'+id+'">'+esc(L(en,ar))+'</label><input id="'+id+'" dir="ltr" type="text" autocomplete="off" spellcheck="false" maxlength="64"></p>';
  const management=typeof fixtureGrant==='boolean'
   ? '<p>'+esc(L('Invite Lina Morgan as an employee at Harbour Labs.','ادعُ لينا مورغان كموظفة في هاربور لابز.'))+'</p>'+
     (fixtureGrant?btn(L('Revoke fixture membership','إلغاء العضوية التجريبية'),'preview-invite',{id:'revoke'}):
      btn(invitationExpires?L('Replace invitation','استبدال الدعوة'):L('Create invitation','إنشاء دعوة'),'preview-invite',{id:'issue'})+
      (invitationExpires?btn(L('Cancel invitation','إلغاء الدعوة'),'preview-invite',{id:'cancel',cls:'sm ghost'}):''))
   : canAcceptFixture
     ? '<p>'+esc(L('In a separate session, sign in to the account you want to link and confirm the invitation there first. Keep that session signed in until you finish here.','في جلسة منفصلة، سجّل الدخول إلى الحساب الذي تريد ربطه وأكّد الدعوة فيه أولاً. أبقِ تلك الجلسة مفتوحة حتى تنتهي هنا.'))+'</p>'+
       codeField('fixture-invite','Workspace invitation code','رمز دعوة مساحة العمل')+
       codeField('fixture-proof','Account confirmation code','رمز تأكيد الحساب')+
       btn(L('Accept invitation','قبول الدعوة'),'preview-accept')
     : canProveFixture
       ? codeField('fixture-invite','Workspace invitation code','رمز دعوة مساحة العمل')+btn(L('Confirm this account','تأكيد هذا الحساب'),'preview-prove')
     : options.length?'':'<p>'+esc(L('No linked workspaces.','لا توجد مساحات عمل مرتبطة.'))+'</p>';
  dialog(L('Workspace preview','معاينة مساحات العمل'),
   '<p>'+esc(L('Fictional organisations only.','مؤسسات وهمية فقط.'))+'</p>'+
   options.map(o=>'<p>'+ (o.active?esc(o.name)+' · '+esc(L('Current','الحالية')):btn(o.name,'preview-switch',{id:o.id,cls:'sm ghost'}))+'</p>').join('')+management);
  return;
 }
 if(['preview-switch','preview-invite','preview-accept','preview-prove'].includes(c)){
  el.disabled=true;
  try{
   if(c==='preview-switch'){await api('workspace-preview/switch',{workspace:id});location.replace(activePath());return;}
   if(c==='preview-accept'||c==='preview-prove'){
    const input=$('#fixture-invite'),code=input?.value.trim().toLowerCase();
    if(!/^[a-f0-9]{64}$/.test(code||'')){input?.focus();throw new Error(L('Enter the full invitation code.','أدخل رمز الدعوة كاملاً.'));}
    const proofInput=$('#fixture-proof'),proof=proofInput?.value.trim().toLowerCase();
    if(c==='preview-accept'&&!/^[a-f0-9]{64}$/.test(proof||'')){proofInput?.focus();throw new Error(L('Enter the full confirmation code.','أدخل رمز التأكيد كاملاً.'));}
    let answer;
    try{answer=await api(c==='preview-prove'?'workspace-preview/prove':'workspace-preview/accept',c==='preview-prove'?{code}:{code,proof});}
    catch(e){if(e.status===404)throw new Error(L('The invitation or account confirmation is no longer valid.','لم تعد الدعوة أو عملية تأكيد الحساب صالحة.'));throw e;}
    if(c==='preview-prove'){
     modal.close();
     dialog(L('Confirm account linking','تأكيد ربط الحساب'),
      '<p>'+esc(L('Enter this confirmation code in your first session within five minutes. Stay signed in here until you finish.','أدخل رمز التأكيد في جلستك الأولى خلال خمس دقائق. ابقَ مسجّلاً الدخول هنا حتى تنتهي.'))+'</p>'+
      '<label for="issued-fixture-proof">'+esc(L('Account confirmation code','رمز تأكيد الحساب'))+'</label><input id="issued-fixture-proof" dir="ltr" readonly value="'+esc(answer.proof)+'">');
     $('#issued-fixture-proof')?.select();
     return;
    }
    modal.close();flash(L('Invitation accepted. Open Workspaces to switch.','تم قبول الدعوة. افتح مساحات العمل للتبديل.'));
    return;
   }
   const out=await api('workspace-preview/invitation',{operation:id,confirm:true});
   modal.close();
   if(out.code){
    dialog(L('One-time invitation','دعوة للاستخدام مرة واحدة'),
      '<p>'+esc(L('Share this code with the intended demo user. It expires in 15 minutes.','شارك هذا الرمز مع المستخدم التجريبي المقصود. تنتهي صلاحيته بعد 15 دقيقة.'))+'</p>'+
      '<label for="issued-fixture-code">'+esc(L('Invitation code','رمز الدعوة'))+'</label><input id="issued-fixture-code" dir="ltr" readonly value="'+esc(out.code)+'">');
    $('#issued-fixture-code')?.select();
   }else flash(L('Workspace access updated.','تم تحديث صلاحية الوصول إلى مساحة العمل.'));
  }catch(e){el.disabled=false;throw e;}
  return;
 }
 if(c==='nav'){navToggle();return}
 if(c==='close-dialog'){modal.close();return}
 if(c==='auth-login'||c==='auth-trial'){authMode=c==='auth-login'?'login':'trial';drawAuth();$('#auth-form input')?.focus();return}
 if(c==='logout'){await api('logout',{});state=null;authMode='login';history.replaceState({},'',activePath());draw();flash(L('Signed out.','تم تسجيل الخروج.'));return}
 if(c==='demo-login'){return login({email:'demo@arrowhr.example',password:'ArrowHR-Demo!2026'},'login')}
 if(c==='page-prev'||c==='page-next'){page+=c==='page-prev'?-1:1;$('#results').innerHTML=tableBlock(module,{filter:true});$('#results .scroll')?.focus();return}
 if(c==='export'){csv(m);return}
 if((c==='learning-prev'||c==='learning-next')&&state.learning){const target=state.learning.page+(c==='learning-next'?1:-1);state.learning=await api('learning?page='+target);draw();return}
 if(c==='check-in'||c==='check-out'){await punch(c);return}
 if(c==='blog-cover'&&m==='blog'&&record&&admin())return dialog(L('Manage article cover','إدارة غلاف المقال'),employeeUI.cover(record,{L,esc,btn,blog:true}));
 if(c==='event-cover'&&m==='events'&&record&&admin())return dialog(L('Manage event cover','إدارة غلاف الفعالية'),employeeUI.cover(record,{L,esc,btn}));
 if(c==='employee-photo'&&record&&admin())return dialog(L('Manage profile photo','إدارة الصورة الشخصية'),employeeUI.photo(record,{L,esc,btn,initials,arabic}));
 if(c==='employee-security'&&record&&admin())return dialog(L('Set a new password','تعيين كلمة مرور جديدة'),employeeUI.password(record,{L,esc,btn,field}));
 if(c==='offboard-access'&&m==='employees'&&admin()&&record){
  if(!window.confirm(L('Revoke this employee’s login, sessions and browser approvals now? This does not terminate employment or change payroll.','هل تريد إلغاء دخول الموظف وجلساته وموافقات المتصفح الآن؟ لن يؤدي ذلك إلى إنهاء الخدمة أو تغيير الرواتب.')))return;
  await doAction('employees','offboard-access',{id,confirm:true});return;
 }
 if(c==='create'){editDialog(m);return}
 if(c==='view'&&record){viewDialog(m,record);return}
 if(c==='edit'&&record){editDialog(m,record);return}
 if(c==='invite'&&record){editDialog('invite',record);return}
 if((c==='exception-approve'||c==='exception-reject')&&id){await doAction('attendance','resolve-exception',{id,approved:c==='exception-approve'});return}
 if(c==='archive'){const sure=window.confirm(L('Archive this record?','هل تريد أرشفة هذا السجل؟'));if(!sure)return}
 if(['approve','reject','lock','archive','approve-device','revoke-device'].includes(c)&&id){await doAction(m,c,{id});return}
}
document.addEventListener('click',async(e)=>{
 const a=e.target.closest('[data-route]');
 if(a&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&e.button===0){e.preventDefault();if(modal.open)modal.close();try{await setRoute(a.dataset.route);$('#main h1')?.setAttribute('tabindex','-1');$('#main h1')?.focus();}catch(e){flash(errMsg(e),true)}return}
 const el=e.target.closest('button[data-cmd]');if(!el||el.disabled)return;
 busy(el,true);
 try{await command(el)}catch(e){if(e.status===401&&!el.matches('[data-cmd=demo-login]')){state=null;drawAuth()}flash(errMsg(e),true)}
 finally{busy(el,false)}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('.layout.open'))navToggle(true)});
document.addEventListener('submit',async(e)=>{
 const f=e.target;
 if(f.dataset.employeeForm){e.preventDefault();return employeeUI.submit(f,{api,L,busy,errMsg,refresh,draw,flash,modal,submitter:e.submitter})}
 if(f.dataset.workforceModule){e.preventDefault();const submit=f.querySelector('button[type=submit]');if(submit?.disabled)return;busy(submit,true);try{await doAction(f.dataset.workforceModule,f.dataset.workforceAction,formObj(f))}catch(e){$('.msg-error',f).textContent=errMsg(e)}finally{busy(submit,false)}return}
 if(!['auth-form','edit-form','salary-form','settings-form','policy-preview-form','policy-activate-form'].includes(f.id))return;
 e.preventDefault();const submit=f.querySelector('button[type=submit]');if(submit?.disabled)return;
 const out=formObj(f);busy(submit,true);
 const error=$('.msg-error',f);if(error)error.textContent='';
 try{
  if(f.id==='auth-form')await login(out,authMode);
  else if(f.id==='salary-form')await doAction('salary','calculate',out);
  else if(f.id==='policy-preview-form')await previewCountry(f);
  else if(f.id==='policy-activate-form')await doAction('settings','activate-policy',{country:f.dataset.country,mode:f.dataset.mode,token:f.dataset.token,confirm:true});
  else if(f.id==='settings-form')await doAction('settings','update',out);
  else {if(f.dataset.id)out.id=f.dataset.id;await doAction(f.dataset.module,f.dataset.action,out)}
 }catch(e){if(error)error.textContent=errMsg(e);else flash(errMsg(e),true)}
 finally{busy(submit,false)}
});
document.addEventListener('input',e=>{
 if(e.target.id==='record-search'){search=e.target.value;page=1;$('#results').innerHTML=tableBlock(module,{filter:true})}
 if(e.target.closest('#salary-form')){
  const obj=formObj($('#salary-form')), net=(obj.base||0)+(obj.allowances||0)-(obj.deductions||0), note=$('#salary-preview');
  if(note)note.textContent=L('Estimated net before statutory adjustments: ','صافي التقدير قبل التسويات القانونية: ')+money(net,obj.currency);
 }
 if(e.target.form?.id==='edit-form'&&e.target.form.dataset.module==='leave'&&['start','end'].includes(e.target.name)){
  const f=e.target.form,d=formObj(f);if(d.start&&d.end){
   const count=Math.floor((new Date(d.end)-new Date(d.start))/86400000)+1;
   if(count>0&&count<=365)f.elements.days.value=count;
  }
 }
});
window.addEventListener('popstate',async()=>{try{await setRoute(moduleFromUrl(),true)}catch(e){flash(errMsg(e),true)}});
(async()=>{
 try{const s=await api('session');demo=Boolean(s.demo);hostedInvite=Boolean(s.pilotInvite);if(s.user){if(lightweight(module))state=directoryShell(await setEntityCapability(s));else await refresh();}if(module==='settings'&&!admin())module='dashboard';draw()}
 catch(e){drawAuth();flash(errMsg(e),true)}
})();
