'use strict';
const ar=/^\/ar(?:\/|$)/.test(location.pathname),root=document.documentElement,$=s=>document.querySelector(s);
const words={skip:'تخطَّ إلى المحتوى',modules:'الوحدات',pricing:'الأسعار',faq:'الأسئلة الشائعة',signin:'تسجيل الدخول',eyebrow:'الموارد البشرية والحضور والرواتب في مكان واحد',headline:'نظام إدارة الموارد البشرية من Arrow HR',lede:'أدر شؤون الموظفين والحضور والإجازات والرواتب والتطوير في مساحة عمل واحدة.',trial:'ابدأ شهرك المجاني',browse:'استكشف الوحدات',trialNote:'تجربة لمدة شهر بدعوة. تُستخدم بيانات وهمية ولا يُحصّل أي مبلغ.',workflows:'وحدة أساسية للموارد البشرية',languages:'الإنجليزية والعربية',oneMonth:'شهر واحد',freeTrial:'تجربة مجانية',moduleTitle:'تعرّف على وحدات Arrow HR.',moduleIntro:'تصفّح شاشات البوابة من إدارة الموظفين والحضور إلى التوظيف والمزايا. تعرض اللقطات بيانات افتراضية.',settings:'إعدادات الشركة',rulesTitle:'شركتك، سياساتك.',rulesIntro:'اضبط سياسات مساحة عملك. راجع الاشتراطات المحلية قبل تشغيل سياسات العمل والرواتب فعلياً.',ruleOne:'أيام العمل والمناطق الزمنية',ruleTwo:'أدوار الموافقة والصلاحيات',ruleThree:'قواعد الموقع والأجهزة المعتمدة للحضور',ruleFour:'تقديرات الرواتب والبدلات والاستقطاعات',pricingTitle:'اختر مدة الاشتراك المناسبة.',priceIntro:'الأسعار بالدولار الأمريكي وتشمل كامل المدة الموضّحة. يمكنك البدء بتجربة مجانية لمدة شهر.',billingNote:'الدفع الإلكتروني غير مفعّل في هذه النسخة التجريبية.',questions:'قبل أن تبدأ.',q1:'كيف أضبط سياسات الشركة؟',a1:'اضبط المنطقة الزمنية وأيام العمل والموقع المعتمد للحضور. راجع توافق الإعدادات مع المتطلبات المحلية قبل بدء الاستخدام.',q2:'هل يتتبع النظام موقع الموظفين طوال اليوم؟',a2:'لا. يطلب النظام الموقع لحظة تسجيل الحضور أو الانصراف فقط إذا تطلبت السياسة ذلك. وضّح هذه الإعدادات للموظفين.',q3:'هل يمكن تبديل اللغة والمظهر؟',a3:'نعم. اختر الإنجليزية أو العربية بتخطيط من اليمين إلى اليسار، والمظهر الداكن أو الفاتح.',copyright:'© 2026 Arrow HR. أحد منتجات Arrow Solutions.'};
if(ar){
 root.lang='ar';root.dir='rtl';document.querySelectorAll('[data-i]').forEach(e=>{if(words[e.dataset.i])e.textContent=words[e.dataset.i]});document.title='Arrow HR | نظام الموارد البشرية للشركات';$('meta[name=description]').content=words.lede;
 $('#brand').href='/ar/';$('#footerBrand').href='/ar/';$('#nav').setAttribute('aria-label','القائمة الرئيسية');
 document.querySelectorAll('[data-trial]').forEach(x=>x.href='/portal/ar/?trial=1');document.querySelectorAll('[data-portal]').forEach(x=>x.href='/portal/ar/');$('#previewClose').setAttribute('aria-label','إغلاق لقطة الشاشة');
}
const theme=$('#theme');
function paintTheme(){const d=root.dataset.theme==='dark';theme.textContent=d?'☼':'☾';theme.setAttribute('aria-label',ar?(d?'التبديل إلى المظهر الفاتح':'التبديل إلى المظهر الداكن'):(d?'Switch to light theme':'Switch to dark theme'))}
try{const s=localStorage.getItem('arrowhr-theme');if(['dark','light'].includes(s))root.dataset.theme=s}catch{}
paintTheme();theme.addEventListener('click',()=>{root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem('arrowhr-theme',root.dataset.theme)}catch{}paintTheme()});
function el(tag,cls,txt){const v=document.createElement(tag);if(cls)v.className=cls;if(txt)v.textContent=txt;return v}
const modules=[
['dashboard','People dashboard','لوحة مؤشرات الموارد البشرية','View attendance trends, leave decisions, team breakdowns and recent activity.','تابع اتجاهات الحضور وقرارات الإجازات وتوزيع الموظفين على الأقسام وآخر الأنشطة.'],
['employees','Employee records','بيانات الموظفين','Keep bilingual profiles, work contacts, team assignments and account details in one place.','احتفظ بملفات الموظفين باللغتين وبيانات الاتصال وفرق العمل وتفاصيل الحساب في مكان واحد.'],
['hierarchy','Organisation hierarchy','الهيكل التنظيمي','See how teams report to each other. Administrators can update reporting lines.','اطّلع على التسلسل الإداري للفرق. يمكن لمديري النظام تحديث علاقات الإشراف.'],
['departments','Departments','الأقسام','Manage departments and assign employees from the same workspace.','أدر الأقسام وعيّن الموظفين فيها من مساحة العمل نفسها.'],
['clock','Location and device check-in','الحضور والانصراف','Record punches using company-approved location and browser enrollment rules.','سجّل الحضور والانصراف وفق قواعد المواقع والمتصفحات المعتمدة.'],
['attendance','Attendance reports','تقارير الحضور','Review employee punches and attendance records.','راجع أوقات الحضور والانصراف.'],
['payroll','Payroll','إدارة الرواتب','Review, approve and lock internal pay estimates. This does not send payments or file taxes.','راجع تقديرات الرواتب الداخلية واعتمدها وأقفلها دون صرف المدفوعات أو تقديم الإقرارات.'],
['salary','Salary calculations','احتساب الرواتب','Break down base pay, allowances and deductions.','راجع الراتب الأساسي والبدلات والاستقطاعات.'],
['leave','Leave requests','طلبات الإجازة','Submit, review and decide leave requests.','قدّم طلبات الإجازة وراجعها واتخذ القرار.'],
['vacations','Vacation balances','أرصدة الإجازات','Review approved time off and the configured workspace allowance.','راجع الإجازات المعتمدة والرصيد الافتراضي المحدد للشركة.'],
['academy','Training academy','أكاديمية التدريب','Organize courses and track training progress.','نظّم الدورات التدريبية وتابع التقدّم.'],
['events','Events','إدارة الفعاليات','Plan internal activities and manage event records.','خطّط للفعاليات الداخلية وأدر سجلاتها.'],
['lifecycle','Employee lifecycle','دورة حياة الموظف','Track onboarding, role changes and offboarding activities.','تابع التهيئة الوظيفية وتغييرات الأدوار وإنهاء الخدمة.'],
['projects','Projects','إدارة المشاريع','Track project work and its status.','تابع الأعمال والمشاريع وحالتها.'],
['skills','Skills','إدارة المهارات','Maintain a skills inventory for your team.','احتفظ بسجل مهارات فريقك.'],
['recruiting','Recruiting','التوظيف','Open internal requisitions and move candidates through screening, interviews, offers and hiring.','افتح طلبات التوظيف وتابع المرشحين خلال الفرز والمقابلات والعروض والتعيين.'],
['benefits','Benefits','المزايا','Set enrollment dates, let employees request available plans and review enrollments.','حدّد فترات التسجيل وأتح للموظفين طلب الاشتراك في الخطط المتاحة وراجع الطلبات.'],
['expenses','Expense claims','مطالبات المصروفات','Submit claims and route them for approval without initiating payments.','قدّم مطالبات المصروفات واعتمدها دون تنفيذ مدفوعات.'],
['relations','Employee relations','علاقات الموظفين','Submit confidential workplace concerns and track their review and resolution.','قدّم بلاغات العمل بسرّية وتابع مراجعتها وتسويتها.'],
['performance','Performance reviews','تقييم الأداء','Assign a review, collect an employee reflection and record manager or HR feedback.','عيّن مراجعة للأداء واجمع التقييم الذاتي للموظف وسجّل ملاحظات المدير أو الموارد البشرية.'],
['succession','Succession planning','تخطيط التعاقب الوظيفي','Track nominations and development readiness for key roles.','تابع الترشيحات وخطط التطوير والجاهزية للأدوار الرئيسية.'],
['engagement','Engagement polls','استطلاعات الموظفين','Publish internal polls with identified answers restricted to authorised viewers.','انشر استطلاعات داخلية لا يطّلع على إجاباتها المحددة الهوية إلا الأشخاص المخوّلون.'],
['users','Users & permissions','المستخدمون والصلاحيات','Review roles and linked employee profiles, and manage account access with an audit trail.','راجع الأدوار وملفات الموظفين المرتبطة وأدر صلاحية الدخول مع سجل للتغييرات.'],
['country-policy','Country policy settings','إعدادات سياسات الدولة','Preview Egypt’s operating defaults or keep manual settings. Policy versions preserve historical records.','راجع إعدادات مصر التشغيلية أو احتفظ بالإعدادات اليدوية، مع حفظ الإصدارات للسجلات السابقة.'],
['workflow','Workflow inbox','صندوق إجراءات العمل','Enable built-in HR handoffs, assign reviewers, and track who moves each task forward.','فعّل إجراءات التسليم المدمجة في الموارد البشرية، وعيّن المراجعين وتابع حالة كل مهمة.'],
['entities','Legal entities','الكيانات القانونية','Maintain registered entities and their parent relationships within your workspace.','أدر الكيانات المسجلة والعلاقات بينها داخل مساحة العمل.'],
['positions','Positions','الوظائف التنظيمية','Connect enterprise positions to an entity and an optional department.','اربط الوظائف التنظيمية بكيان قانوني وقسم اختياري.'],
['assignments','Employment assignments','التعيينات الوظيفية','Plan assignments with effective dates and retain their history.','خطّط للتعيينات بتواريخ سريان واحتفظ بسجلها.']
];
const dialog=$('#preview'),previewImg=$('#previewImage'),screens=[];
const themePath=(file)=>'/media/'+(root.dataset.theme==='light'?'light/':'')+file+'.webp';
function updateScreens(){
 for(const {file,img,button,placeholder} of screens){
  button.disabled=true; img.hidden=false; placeholder.hidden=false;
  placeholder.textContent=ar?'جارٍ تحميل لقطة الشاشة…':'Loading screenshot…';
  img.src=themePath(file);
 }
}
for(const [file,en,arabic,enDesc,arDesc] of modules){
 const name=ar?arabic:en,card=el('article','module'),button=el('button','media'),placeholder=el('span'),img=el('img'),copy=el('div','module-copy');
 button.disabled=true;button.type='button';img.decoding='async';img.loading='lazy';img.alt=ar?'لقطة تجريبية: '+name:name+' screen with fictional data';
 button.append(placeholder,img);button.setAttribute('aria-label',ar?'تكبير لقطة الشاشة: '+name:'Enlarge screenshot: '+name);
 img.addEventListener('load',()=>{if(img.currentSrc!==img.src)return;img.hidden=false;placeholder.hidden=true;button.disabled=false});
 img.addEventListener('error',()=>{placeholder.textContent=ar?'لقطة الشاشة غير متاحة':'Screenshot unavailable';img.hidden=true;placeholder.hidden=false;button.disabled=true});
 button.addEventListener('click',()=>{if(button.disabled)return;$('#previewTitle').textContent=name;previewImg.src=img.currentSrc;previewImg.alt=img.alt;dialog.showModal()});
 copy.append(el('h3',null,name),el('p',null,ar?arDesc:enDesc));card.append(button,copy);$('#moduleGrid').append(card);screens.push({file,img,button,placeholder});
}
updateScreens();
theme.addEventListener('click',updateScreens);
// Keep the original module cards and preview dialog; only the browsing layout changes.
const moduleRail=$('#moduleGrid');
if(moduleRail&&moduleRail.children.length>1){
 const cards=[...moduleRail.children], controlBar=el('div','module-slider-controls');
 const previous=el('button','button ghost module-slider-arrow'),next=el('button','button ghost module-slider-arrow');
 const counter=el('p','module-slider-counter');
 const format=new Intl.NumberFormat(ar?'ar-EG':'en');
 const setBtn=(button,label,arrow)=>{
  button.type='button';button.setAttribute('aria-controls','moduleGrid');
  const icon=el('span','module-slider-icon',arrow);icon.setAttribute('aria-hidden','true');
  button.append(icon,el('span','module-slider-label',label));
 };
 setBtn(previous,ar?'السابق':'Previous',ar?'→':'←');
 setBtn(next,ar?'التالي':'Next',ar?'←':'→');
 counter.setAttribute('role','status');
 counter.setAttribute('aria-live','polite');
 controlBar.append(previous,counter,next);
 moduleRail.before(controlBar);
 moduleRail.classList.add('module-slider');
 moduleRail.setAttribute('role','region');
 moduleRail.setAttribute('aria-roledescription',ar?'معرض شرائح':'carousel');
 moduleRail.setAttribute('aria-label',ar?'وحدات مساحة العمل':'Workspace modules');
 moduleRail.tabIndex=0;
 const columns=()=>Math.max(1,Number(getComputedStyle(moduleRail).getPropertyValue('--gallery-columns'))||1);
 const boxStart=r=>ar?r.right:r.left;
 function firstVisible(){
  const start=boxStart(moduleRail.getBoundingClientRect());
  let first=0,closest=Infinity;
  for(const [i,card] of cards.entries()){
   const diff=Math.abs(boxStart(card.getBoundingClientRect())-start);
   if(diff<closest){closest=diff;first=i}
  }
  return Math.min(first,Math.max(0,cards.length-columns()));
 }
 let target=null,settling;
 function updateCount(){
  const first=firstVisible(),span=columns(), end=Math.min(cards.length,first+span);
  const interval=span===1?format.format(first+1):format.format(first+1)+'–'+format.format(end);
  const text=ar?'الوحدات '+interval+' من '+format.format(cards.length):'Modules '+interval+' of '+format.format(cards.length);
  if(counter.textContent!==text)counter.textContent=text;
  previous.setAttribute('aria-disabled',String(first===0));
  next.setAttribute('aria-disabled',String(end>=cards.length));
 }
 function move(step){
  const start=target??firstVisible(), max=Math.max(0,cards.length-columns());
  const after=Math.max(0,Math.min(max,start+step*columns()));
  if(after===start)return;
  target=after;
  clearTimeout(settling);
  settling=setTimeout(()=>{target=null;updateCount()},420);
  const delta=boxStart(cards[after].getBoundingClientRect())-boxStart(moduleRail.getBoundingClientRect());
  moduleRail.scrollBy({left:delta,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 }
 previous.addEventListener('click',()=>move(-1));
 next.addEventListener('click',()=>move(1));
 moduleRail.addEventListener('keydown',event=>{
  if(event.target!==moduleRail||!['ArrowLeft','ArrowRight'].includes(event.key))return;
  event.preventDefault();
  move((event.key==='ArrowRight'?1:-1)*(ar?-1:1));
 });
 moduleRail.addEventListener('scroll',()=>{
  clearTimeout(settling);settling=setTimeout(()=>{target=null;updateCount()},120);
 },{passive:true});
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>{target=null;updateCount()}).observe(moduleRail);
 else window.addEventListener('resize',updateCount);
 updateCount();
}


// Enhance the existing enquiry section without duplicating its form or its fallback.
const demoCard = $('#demo');
if (demoCard?.closest('.demo-wrap') && typeof HTMLDialogElement !== 'undefined' &&
    typeof HTMLDialogElement.prototype.showModal === 'function') {
  const demoWrap = demoCard.closest('.demo-wrap');
  const demoDialog = el('dialog','demo-modal');
  const demoTitle = demoCard.querySelector('h2');
  const dismiss = el('button','demo-modal-close','×');
  let opener = null;
  demoDialog.id = 'demo';
  demoTitle.id = 'demo-modal-title';
  demoTitle.tabIndex = -1;
  demoDialog.setAttribute('aria-labelledby',demoTitle.id);
  dismiss.type = 'button';
  dismiss.setAttribute('aria-label',ar?'إغلاق طلب العرض التوضيحي':'Close demo request');
  demoCard.removeAttribute('id');
  demoCard.prepend(dismiss);
  demoDialog.append(demoCard);
  demoWrap.replaceWith(demoDialog);
  function openDemo(trigger) {
    if (demoDialog.open) return;
    opener = trigger || null;
    demoDialog.showModal();
    demoDialog.scrollTop = 0;
    demoTitle.focus({preventScroll:true});
  }
  for (const link of document.querySelectorAll('a[href="#demo"]')) {
    link.setAttribute('aria-haspopup','dialog');
    link.setAttribute('aria-controls','demo');
    link.addEventListener('click',event=>{
      if (event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
      event.preventDefault();
      openDemo(link);
    });
  }
  dismiss.addEventListener('click',()=>demoDialog.close());
  demoDialog.addEventListener('close',()=>{
    if (location.hash==='#demo') {
      try {history.replaceState(history.state,'',location.pathname+location.search);} catch {}
    }
    if (opener?.isConnected) opener.focus({preventScroll:true});
    else $('#brand')?.focus({preventScroll:true});
    opener = null;
  });
  function openDemoFromHash(){if(location.hash==='#demo')openDemo(null);}
  window.addEventListener('hashchange',openDemoFromHash);
  openDemoFromHash();
}

const demoForm = document.querySelector('#demo-form');
if (demoForm) {
  fetch('/api/demo-request',{cache:'no-store'}).then(async response=>{
    if(response.status!==405)return;
    const data=await response.json();
    if(data.code!=='METHOD')return;
    demoForm.hidden=false;
    const fallback=document.querySelector('#demo-email-fallback');
    if(fallback)fallback.hidden=true;
  }).catch(()=>{});

  const isArabic = document.documentElement.lang === 'ar';
  const message = (en, arabic) => isArabic ? arabic : en;
  const steps = [...demoForm.querySelectorAll('.demo-step')];
  const previous = document.querySelector('#demo-back');
  const next = document.querySelector('#demo-next');
  const submit = demoForm.querySelector('button[type="submit"]');
  const feedback = document.querySelector('#demo-result');
  const progress = document.querySelector('#demo-progress');
  const summary = document.querySelector('#demo-summary');
  const timezone = demoForm.elements.namedItem('timezone');
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (localZone && ![...timezone.options].some(x=>x.value===localZone)) timezone.add(new Option(localZone, localZone));
  if (localZone) timezone.value = localZone;
  let step = 0;
  let sent = false;
  const keys = ['email','firstName','lastName','company','headcount','country','companyWebsite','phone','preferredDate','preferredTime','timezone'];
  const get = key => demoForm.elements.namedItem(key);
  const values = () => Object.fromEntries(keys.map(key=>[key,get(key).value.trim()]).filter(([key,value])=>value || !['phone','companyWebsite'].includes(key)));
  function render(moveFocus) {
    steps.forEach((el,i)=>{el.hidden=el.disabled=i!==step;});
    previous.hidden=step===0;
    next.hidden=step===steps.length-1;
    submit.hidden=!next.hidden;
    progress.textContent=message('Step '+(step+1)+' of '+steps.length+' · ','الخطوة '+(step+1)+' من '+steps.length+' · ')+steps[step].dataset.title;
    if (step===steps.length-1) {
      summary.replaceChildren();
      for (const [key,value] of Object.entries(values())) {
        const label=document.createElement('dt'),data=document.createElement('dd');
        label.textContent=get(key).labels?.[0]?.childNodes[0]?.textContent.trim() ?? key;
        data.textContent=value;data.dir='auto';summary.append(label,data);
      }
    }
    if (moveFocus) steps[step].querySelector('legend').focus();
  }
  function proceed() { if (!demoForm.reportValidity()) return; feedback.textContent=''; if (step<steps.length-1) {step++;render(true);} }
  previous.addEventListener('click',()=>{if(submit.disabled)return;feedback.textContent='';step--;render(true);});
  next.addEventListener('click',proceed);
  demoForm.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&event.target.matches('input:not([type=checkbox])')&&step<steps.length-1){event.preventDefault();proceed();}
  });
  demoForm.addEventListener('submit', async event=>{
    event.preventDefault();
    if(sent||submit.disabled)return;
    if(step<steps.length-1){proceed();return;}
    if(!demoForm.reportValidity())return;
    submit.disabled=previous.disabled=true;
    feedback.textContent=message('Sending your request…','جارٍ إرسال طلبك…');
    try {
      const {firstName,lastName,...details}=values();
      if(!firstName||!lastName)throw new Error('INVALID');
      const response=await fetch('/api/demo-request',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...details,name:firstName+' '+lastName,consent:get('consent').checked,locale:isArabic?'ar':'en'})});
      const result=await response.json().catch(()=>null);
      if(!response.ok) throw new Error(result?.code??String(response.status));
      if(typeof result?.id!=='string'||!result.id.trim())throw new Error('RECEIPT_MISSING');
      sent=true;demoForm.reset();summary.replaceChildren();
      for(const el of [...steps,previous,next,submit,progress,...demoForm.querySelectorAll('.demo-note')])el.hidden=true;
      feedback.textContent=message('Demo request received. We’ll contact you to arrange a demo.','استلمنا طلب العرض التوضيحي. سنتواصل معك لترتيب الموعد.');
      feedback.tabIndex=-1;feedback.focus();
    } catch(error) {
      feedback.textContent=error.message==='DEMO_UNAVAILABLE' ? message('Online demo requests are unavailable right now. Please try again later.','طلبات العرض عبر الإنترنت غير متاحة حاليًا. يرجى المحاولة لاحقًا.') : responseTooMany(error) ? message('Too many requests. Please wait before trying again.','طلبات كثيرة. انتظر قليلًا قبل المحاولة مجددًا.') : message('We couldn’t confirm receipt. Please check your details or try again.','لم نتمكن من تأكيد استلام الطلب. تحقّق من بياناتك أو حاول مجددًا.');
    } finally { submit.disabled=previous.disabled=false; }
  });
  function responseTooMany(error){return ['429','RATE_LIMITED'].includes(error.message);}
  render(false);
}

const storyShots = document.querySelectorAll('[data-story-shot]');
function paintStoryShots(){
 for(const img of storyShots) img.src=themePath(img.dataset.storyShot);
}
if(storyShots.length){paintStoryShots();theme.addEventListener('click',paintStoryShots);}
const scenarios=document.querySelector('#scenario-slides');
if(scenarios){
 const cards=[...scenarios.children],controls=document.querySelector('.carousel-controls'),status=document.querySelector('#scenario-progress');
 let active=0;
 function renderScenario(){
   cards.forEach((card,index)=>{card.hidden=index!==active;});
   status.textContent=ar ? 'مثال '+(active+1)+' من '+cards.length : 'Example '+(active+1)+' of '+cards.length;
 }
 controls.hidden=false;scenarios.dataset.carousel='';
 for(const button of controls.querySelectorAll('[data-scenario-dir]')) button.addEventListener('click',()=>{
   active=(active+Number(button.dataset.scenarioDir)+cards.length)%cards.length;renderScenario();
 });
 renderScenario();
}
