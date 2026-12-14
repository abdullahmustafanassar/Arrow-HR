import {createProfileControls} from './records-ui.mjs';
import {mountTalent} from './talent-ui.mjs';
const $=id=>document.getElementById(id);
const dict={
 en:{enterprise:'Enterprise preview',overview:'Overview',directory:'People directory',leave:'Leave and approvals',workspace:'Workspace',role:'Demo role',emp:'Employee',mgr:'Line manager',hr:'Group HR',gulf:'Other manager',cedar:'Separate company · HR',heroLabel:'People operations · Enterprise foundation',hero:'Your workforce, one workspace',intro:'Review a multi-entity directory and test a leave request from submission through two separate approvals. All records are fictional and reset on restart.',org:'Organisation',operations:'Workforce operations',search:'Name or job title',filter:'Filter',name:'Name',job:'Job title',entity:'Legal entity',region:'Region',prev:'Previous',next:'Next page',type:'Leave type',annual:'Annual leave',unpaid:'Unpaid leave',starts:'Start date',ends:'End date',submit:'Submit request',dates:'Dates',state:'State',actions:'Actions',close:'Close',audit:'Decision history',manager:'Line manager review',approved:'Approved',declined:'Declined',withdrawn:'Withdrawn',stageHR:'HR review',approve:'Approve',decline:'Decline',withdraw:'Withdraw',history:'History',empty:'No matching records.',sent:'Request recorded.',updated:'Decision saved.',all:'All legal entities',peoplePage:'People on this page',entities:'Visible legal entities',pending:'Open requests shown',theme:'Switch theme',worker:'Language',error:'The request could not be completed.'},
 ar:{enterprise:'معاينة المؤسسات',overview:'نظرة عامة',directory:'دليل الموظفين',leave:'الإجازات والموافقات',workspace:'مساحة العمل',role:'الدور التجريبي',emp:'موظف',mgr:'مدير مباشر',hr:'الموارد البشرية للمجموعة',gulf:'مدير آخر',cedar:'شركة مستقلة · الموارد البشرية',heroLabel:'عمليات الموارد البشرية · أساس المؤسسات',hero:'موظفوك في مساحة عمل واحدة',intro:'استعرض دليل الموظفين عبر الكيانات القانونية وجرّب تقديم طلب إجازة يمر بموافقتين مستقلتين. جميع البيانات افتراضية وتُعاد تهيئتها عند إعادة التشغيل.',org:'الهيكل التنظيمي',operations:'عمليات القوى العاملة',search:'الاسم أو المسمى الوظيفي',filter:'تصفية',name:'الاسم',job:'المسمى الوظيفي',entity:'الكيان القانوني',region:'المنطقة',prev:'السابق',next:'الصفحة التالية',type:'نوع الإجازة',annual:'إجازة سنوية',unpaid:'إجازة بدون راتب',starts:'تاريخ البدء',ends:'تاريخ الانتهاء',submit:'تقديم الطلب',dates:'التواريخ',state:'الحالة',actions:'الإجراءات',close:'إغلاق',audit:'سجل القرارات',manager:'مراجعة المدير المباشر',approved:'تمت الموافقة',declined:'مرفوض',withdrawn:'تم السحب',stageHR:'مراجعة الموارد البشرية',approve:'موافقة',decline:'رفض',withdraw:'سحب الطلب',history:'السجل',empty:'لا توجد سجلات مطابقة.',sent:'تم تسجيل الطلب.',updated:'تم حفظ القرار.',all:'جميع الكيانات القانونية',peoplePage:'الموظفون في هذه الصفحة',entities:'الكيانات القانونية المتاحة',pending:'الطلبات المفتوحة المعروضة',theme:'تبديل المظهر',worker:'اللغة',error:'تعذر إتمام الطلب.'}
};
let lang=localStorage.getItem('arrow-hr-v2-lang')==='ar'?'ar':'en',theme=localStorage.getItem('arrow-hr-v2-theme')==='light'?'light':'dark';
let cursor=[''],last,next=null,generation=0;
const t=k=>dict[lang][k]||k, status=k=>t(k==='hr'?'stageHR':k);

const lifecycleLabels={
 en:{life:'Employee journeys',assign:'Assign checklist',onboard:'Onboarding',offboard:'Offboarding',holder:'Employee',done:'Complete',history:'Activity history',assigned:'Assigned','review-policy':'Review introduction and policies','welcome-meeting':'Hold welcome meeting','confirm-documents':'Confirm onboarding documents','return-equipment':'Return work equipment','handover':'Review work handover','review-closure':'Review closure checklist',progress:'completed',empty:'No employee journeys yet.'},
 ar:{life:'مسارات الموظفين',assign:'تعيين قائمة المهام',onboard:'تهيئة الموظف الجديد',offboard:'إنهاء الخدمة',holder:'الموظف',done:'إكمال',history:'سجل النشاط',assigned:'تم التعيين','review-policy':'مراجعة التعريف والسياسات','welcome-meeting':'عقد اجتماع الترحيب','confirm-documents':'تأكيد مستندات التهيئة','return-equipment':'إعادة معدات العمل','handover':'مراجعة تسليم العمل','review-closure':'مراجعة قائمة إنهاء الخدمة',progress:'مكتملة',empty:'لا توجد مسارات للموظفين بعد.'}
};
const lt=k=>lifecycleLabels[lang][k]||k;
let lifecycleGeneration=0;
async function loadJourneys(){
 const gen=++lifecycleGeneration, box=$('journeys-results');
 box.replaceChildren();
 try{
  const data=await api('/api/lifecycle');
  if(gen!==lifecycleGeneration)return;
  $('journeys-title').textContent=lt('life');
  $('journeys-nav').textContent=lt('life');
  if(data.canAssign&&data.eligible.length){
   const form=el('form',undefined,'controls leave-form'), names=el('select'), kinds=el('select');
   names.setAttribute('aria-label',lt('holder')); kinds.setAttribute('aria-label',lt('assign'));
   names.replaceChildren(...data.eligible.map(p=>new Option(p.name,p.id)));
   kinds.replaceChildren(...['onboard','offboard'].map(k=>new Option(lt(k),k)));
   form.append(names,kinds,button('assign',async()=>{await api('/api/lifecycle',{person:names.value,kind:kinds.value});await loadJourneys();}));
   form.lastChild.textContent=lt('assign');
   box.append(form);
  }
  if(!data.records.length)box.append(el('p',lt('empty')));
  for(const j of data.records){
   const card=el('article',undefined,'panel'), tasks=el('ul'), history=el('details'), events=el('ol');
   const n=j.tasks.filter(t=>t.completed).length;
   card.append(el('h3',j.name+' · '+lt(j.kind)),el('p',new Intl.NumberFormat(lang).format(n)+' / '+new Intl.NumberFormat(lang).format(j.tasks.length)+' '+lt('progress')));
   for(const step of j.tasks){
    const item=el('li',lt(step.step)+' · '+step.owner+' ');
    if(step.completed)item.append(el('span','✓'));
    else if(step.can_complete){const b=button('done',async()=>{await api('/api/lifecycle/'+j.id+'/'+step.step,{});await loadJourneys();});b.textContent=lt('done');item.append(b);}
    tasks.append(item);
   }
   history.append(el('summary',lt('history')),events);
   for(const e of j.events)events.append(el('li',lt(e.step)+' · '+e.actor+' · '+new Date(e.at).toLocaleString(lang)));
   card.append(tasks,history);box.append(card);
  }
 }catch(e){if(gen===lifecycleGeneration)note(e.message);}
}
function localize(){
 profile.clear();
 document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';document.documentElement.dataset.theme=theme;
 for(const el of document.querySelectorAll('[data-l]'))el.textContent=t(el.dataset.l);
 for(const el of document.querySelectorAll('[data-placeholder]'))el.placeholder=t(el.dataset.placeholder);
 $ ('language').textContent=lang==='en'?'🇪🇬 العربية':'🇺🇸 English';
 $ ('theme').textContent=theme==='dark'?'☀':'☾';$('theme').setAttribute('aria-label',t('theme'));
 $('search').setAttribute('aria-label',t('search'));$('entity').setAttribute('aria-label',t('entity'));
 if(last){render(last);void loadJourneys();void loadTalent();}
}
async function api(path,body){
 const res=await fetch(path,{headers:{'x-arrow-demo-role':$('role').value,...(body?{'Content-Type':'application/json'}:{})},...(body?{method:'POST',body:JSON.stringify(body)}:{})});
 const data=await res.json();if(!res.ok)throw Error(data.error||t('error'));return data;
}
function el(tag,contents,cls){const x=document.createElement(tag);if(contents!==undefined)x.textContent=contents;if(cls)x.className=cls;return x;}
function button(label,handler){const b=el('button',t(label));b.type='button';b.addEventListener('click',async()=>{b.disabled=true;try{await handler();}catch(e){note(e.message);}finally{b.disabled=false;}});return b;}
function note(s){$('notice').textContent=s;}
function row(value){const tr=el('tr');for(const v of value){const td=el('td');if(v instanceof Node)td.append(v);else td.textContent=v;tr.append(td);}return tr;}
function empty(table,cols){const tr=el('tr');const td=el('td',t('empty'));td.colSpan=cols;tr.append(td);table.append(tr);}
function render(data){
 const {workspace,viewer,entities,people,requests}=data;
 $('workspace').textContent=workspace.name;$('identity').textContent=viewer.name+' · '+viewer.title;
 const ent=$('entity'),old=ent.value;
 ent.replaceChildren(new Option(t('all'),''),...entities.map(i=>new Option(i.name,i.id)));
 if([...ent.options].some(i=>i.value===old))ent.value=old;
 $('metrics').replaceChildren(...[[entities.length,'entities'],[people.length,'peoplePage'],[requests.filter(a=>['manager','hr'].includes(a.state)).length,'pending']].map(([n,k])=>{
  const box=el('div',undefined,'metric');box.append(el('strong',new Intl.NumberFormat(lang).format(n)),el('small',t(k)));return box;}));
 const pp=$('people');pp.replaceChildren(...people.map(p=>row([p.name,p.title,p.entity,p.region,profile.button(p.id)])));if(!people.length)empty(pp,5);
 const rr=$('requests');rr.replaceChildren(...requests.map(a=>{
  const actions=el('div');
  if(a.can_decide)actions.append(button('approve',()=>decision(a,'approve')),button('decline',()=>decision(a,'decline')));
  if(a.mine&&['manager','hr'].includes(a.state))actions.append(button('withdraw',()=>decision(a,'withdraw')));
  actions.append(button('history',async()=>{
   const h=await api('/api/leave/'+a.id);
   $('history').replaceChildren(...h.map(r=>el('li',r.name+' · '+status(r.to_state)+' · '+new Date(r.at).toLocaleString(lang))));$('dialog').showModal();
  }));
  const dates=el('bdi',a.starts+' – '+a.ends);
  return row([a.name,t(a.kind),dates,el('span',status(a.state),'pill'),actions]);
 }));if(!requests.length)empty(rr,5);
 $('request').hidden=!viewer.can_request;
 $('next').disabled=!next;$('previous').disabled=cursor.length<=1;
}
async function refresh(){
 const run=++generation;$('next').disabled=true;$('previous').disabled=true;
 const params=new URLSearchParams({entity:$('entity').value,after:cursor.at(-1),q:$('search').value});
 try{const data=await api('/api/workspace?'+params);if(run!==generation)return;last=data;next=data.next;render(data);}catch(e){if(run===generation)note(e.message);}
}
async function decision(a,action){await api('/api/leave/'+a.id,{version:a.version,action});note(t('updated'));await refresh();}
$('request').addEventListener('submit',async e=>{
 e.preventDefault();const b=e.submitter;b.disabled=true;
 try{await api('/api/leave',{kind:$('kind').value,starts:$('starts').value,ends:$('ends').value});e.target.reset();note(t('sent'));await refresh();}
 catch(err){note(err.message);}finally{b.disabled=false;}
});
$('role').addEventListener('change',()=>{profile.clear();cursor=[''];$('entity').value='';$('search').value='';$('history').replaceChildren();if($('dialog').open)$('dialog').close();last=null;$('people').replaceChildren();$('requests').replaceChildren();note('');refresh();void loadJourneys();void loadTalent({reset:true});});
$('filters').addEventListener('submit',e=>{e.preventDefault();cursor=[''];refresh();});
$('next').addEventListener('click',()=>{if(next){cursor.push(next);refresh();}});
$('previous').addEventListener('click',()=>{if(cursor.length>1){cursor.pop();refresh();}});
$('close').addEventListener('click',()=>$('dialog').close());
$('language').addEventListener('click',()=>{lang=lang==='en'?'ar':'en';localStorage.setItem('arrow-hr-v2-lang',lang);localize();});
$('theme').addEventListener('click',()=>{theme=theme==='dark'?'light':'dark';localStorage.setItem('arrow-hr-v2-theme',theme);localize();});
const profile=createProfileControls({api,el,note,lang:()=>lang});
const loadTalent=mountTalent({api,el,note,lang:()=>lang});
localize();await Promise.all([refresh(),loadJourneys(),loadTalent()]);
