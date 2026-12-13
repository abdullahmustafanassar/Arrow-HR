'use strict';
const ar=/^\/ar(?:\/|$)/.test(location.pathname),root=document.documentElement,$=s=>document.querySelector(s);
const words={skip:'تخطَّ إلى المحتوى',modules:'الوحدات',pricing:'الأسعار',faq:'الأسئلة الشائعة',signin:'تسجيل الدخول',eyebrow:'الموارد البشرية والحضور والرواتب في مكان واحد',headline:'نظام موارد بشرية يعمل بالطريقة التي تناسب شركتك.',lede:'أدر شؤون الموظفين والحضور والإجازات والرواتب والتطوير في مساحة عمل واحدة.',trial:'ابدأ شهرك المجاني',browse:'استكشف الوحدات',trialNote:'تجربة لمدة شهر بدعوة. تُستخدم بيانات وهمية ولا يُحصّل أي مبلغ.',workflows:'وحدة أساسية للموارد البشرية',languages:'الإنجليزية والعربية',oneMonth:'شهر واحد',freeTrial:'تجربة مجانية',moduleTitle:'من أول يوم عمل إلى يوم صرف الراتب.',moduleIntro:'تعرّف على الأدوات اليومية للموظفين والمديرين وفرق الموارد البشرية. تعرض لقطات الشاشة بيانات تجريبية.',settings:'إعدادات الشركة',rulesTitle:'شركتك، سياساتك.',rulesIntro:'اضبط سياسات مساحة عملك. راجع الاشتراطات المحلية قبل تشغيل سياسات العمل والرواتب فعلياً.',ruleOne:'أيام العمل والمناطق الزمنية',ruleTwo:'أدوار الموافقة والصلاحيات',ruleThree:'قواعد الموقع والأجهزة المعتمدة للحضور',ruleFour:'تقديرات الرواتب والبدلات والاستقطاعات',pricingTitle:'اختر مدة الاشتراك المناسبة.',priceIntro:'الأسعار بالدولار الأمريكي وتشمل كامل المدة الموضّحة. يمكنك البدء بتجربة مجانية لمدة شهر.',billingNote:'الدفع الإلكتروني غير مفعّل في هذه النسخة التجريبية.',questions:'قبل أن تبدأ.',q1:'كيف أضبط سياسات الشركة؟',a1:'اضبط المنطقة الزمنية وأيام العمل والموقع المعتمد للحضور. راجع توافق الإعدادات مع المتطلبات المحلية قبل بدء الاستخدام.',q2:'هل يتتبع النظام موقع الموظفين طوال اليوم؟',a2:'لا. يطلب النظام الموقع لحظة تسجيل الحضور أو الانصراف فقط إذا تطلبت السياسة ذلك. وضّح هذه الإعدادات للموظفين.',q3:'هل يمكن تبديل اللغة والمظهر؟',a3:'نعم. اختر الإنجليزية أو العربية بتخطيط من اليمين إلى اليسار، والمظهر الداكن أو الفاتح.',copyright:'© 2026 Arrow HR. أحد منتجات Arrow Solutions.'};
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
['employees','Employee records','بيانات الموظفين','Keep employee profiles and team details together.','اجمع ملفات الموظفين وبيانات الفرق في مكان واحد.'],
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
['skills','Skills','إدارة المهارات','Maintain a skills inventory for your team.','احتفظ بسجل مهارات فريقك.']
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
