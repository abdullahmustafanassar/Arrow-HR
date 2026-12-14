const labels={
 en:{title:'Performance & growth',search:'Search by employee or review cycle',find:'Search',employee:'Employee',cycle:'Review cycle',goal:'Goal',assign:'Assign review',empty:'No reviews match.',findEmployee:'Search by employee name to assign a review.',self:'Self-assessment',manager:'Manager review',complete:'Review complete',progress:'Goal progress (%)',save:'Save progress',submit:'Submit self-assessment',reflection:'Reflection',feedback:'Manager feedback',development:'Development action (optional)',finish:'Complete review',done:'Mark development action complete',closed:'Development action completed',history:'Audit history',load:'Load history',previous:'Previous',more:'Next',action_assign:'Assigned',action_progress:'Progress saved',action_submit:'Self-assessment submitted',action_review:'Review completed',action_develop:'Development action completed'},
 ar:{title:'الأداء والتطوير',search:'البحث باسم الموظف أو دورة التقييم',find:'بحث',employee:'الموظف',cycle:'دورة التقييم',goal:'الهدف',assign:'تعيين تقييم',empty:'لا توجد تقييمات مطابقة.',findEmployee:'ابحث باسم الموظف لتعيين تقييم.',self:'التقييم الذاتي',manager:'تقييم المدير',complete:'اكتمل التقييم',progress:'نسبة إنجاز الهدف',save:'حفظ التقدم',submit:'إرسال التقييم الذاتي',reflection:'التقييم الذاتي',feedback:'ملاحظات المدير',development:'إجراء التطوير (اختياري)',finish:'إكمال التقييم',done:'إكمال إجراء التطوير',closed:'اكتمل إجراء التطوير',history:'سجل التدقيق',load:'عرض السجل',previous:'السابق',more:'التالي',action_assign:'تم التعيين',action_progress:'تم حفظ التقدم',action_submit:'تم إرسال التقييم الذاتي',action_review:'اكتمل التقييم',action_develop:'اكتمل إجراء التطوير'}
};
export function mountTalent({api,el,note,lang}){
 let gen=0,q='',page=0;
 const $=id=>document.getElementById(id);
 let formId=0;
 const label=(name,field)=>{const id='talent-field-'+(++formId);field.id=id;const l=el('label');l.htmlFor=id;l.append(el('span',name),field);return l;};
 const control=(name,run)=>{const x=el('button',name);x.type='button';x.addEventListener('click',async()=>{x.disabled=true;try{await run();}catch(e){note(e.message);}finally{x.disabled=false;}});return x;};
 const field=(tag,max,required=true)=>{const f=el(tag);f.required=required;if(max)f.maxLength=max;return f;};
 async function load({reset=false}={}){
  if(reset){q='';page=0;}
  const seq=++gen, locale=lang(), t=k=>labels[locale][k]||k;
  const box=$('talent-content');box.replaceChildren();$('talent-title').textContent=$('talent-nav').textContent=t('title');
  try{
   const data=await api('/api/talent?'+new URLSearchParams({q,page}));if(seq!==gen)return;
   const tools=el('form',undefined,'controls leave-form'),search=field('input',80,false);
   search.type='search';search.value=q;
   tools.append(label(t('search'),search),el('button',t('find')));
   tools.addEventListener('submit',e=>{e.preventDefault();q=search.value.trim();page=0;void load();});box.append(tools);
   const mutate=async(path,body)=>{await api(path,body);if(seq===gen){note('');await load();}};
   const bind=(form,name,fn)=>{
    const b=el('button',name);form.append(b);
    form.addEventListener('submit',async e=>{e.preventDefault();b.disabled=true;try{await fn(e);}catch(err){note(err.message);}finally{b.disabled=false;}});
   };
   if(data.eligible.length){
    const form=el('form',undefined,'controls leave-form'), person=field('select'),cycle=field('input',80),goal=field('input',240);
    for(const p of data.eligible)person.add(new Option(p.name+' · '+p.entity,p.id));
    form.append(label(t('employee'),person),label(t('cycle'),cycle),label(t('goal'),goal));
    bind(form,t('assign'),()=>mutate('/api/talent',{person:person.value,cycle:cycle.value,goal:goal.value}));box.append(form);
   }else if(data.canAssign)box.append(el('p',t('findEmployee')));
   if(!data.reviews.length)box.append(el('p',t('empty')));
   for(const r of data.reviews){
    const card=el('article',undefined,'panel'), path='/api/talent/'+r.id;
    const action=(a,extras)=>mutate(path,{action:a,version:r.version,...extras});
    card.append(el('h3',r.name+' · '+r.cycle),el('p',r.goal),el('span',t(r.stage),'pill'));
    const meter=el('progress');meter.max=100;meter.value=r.progress;meter.setAttribute('aria-label',t('progress'));
    const progress=el('p');progress.append(meter,el('span',' '+new Intl.NumberFormat(locale,{style:'percent'}).format(r.progress/100)));card.append(progress);
    for(const key of ['reflection','feedback','development'])if(r[key])card.append(el('h4',t(key)),el('p',r[key]));
    if(r.canSelf||r.canReview){
     const form=el('form',undefined,'controls leave-form'),msg=field('textarea',1000);
     if(r.canSelf){
      const percent=field('input');percent.type='number';percent.min='0';percent.max='100';percent.value=r.progress;
      form.append(label(t('progress'),percent),control(t('save'),async()=>{if(percent.reportValidity())await action('progress',{progress:percent.valueAsNumber});}),label(t('reflection'),msg));
      bind(form,t('submit'),()=>action('submit',{progress:percent.valueAsNumber,note:msg.value}));
     }else{
      const dev=field('textarea',320,false);
      form.append(label(t('feedback'),msg),label(t('development'),dev));
      bind(form,t('finish'),()=>action('review',{note:msg.value,development:dev.value}));
     }
     card.append(form);
    }
    if(r.canDevelop)card.append(control(t('done'),()=>action('develop',{})));
    if(r.development_done)card.append(el('p',t('closed')));
    const history=el('details'),events=el('ol');
    history.append(el('summary',t('history')),control(t('load'),async()=>{
     const data=await api(path);if(seq!==gen)return;
     events.replaceChildren(...data.map(e=>el('li',t('action_'+e.action)+' · '+e.name+' · '+new Date(e.at).toLocaleString(locale))));
    }),events);
    card.append(history);box.append(card);
   }
   const pager=el('div',undefined,'pager');
   if(page>0)pager.append(control(t('previous'),()=>{page--;return load();}));
   if(data.next)pager.append(control(t('more'),()=>{page++;return load();}));
   box.append(pager);
  }catch(e){if(seq===gen)note(e.message);}
 }
 return load;
}
