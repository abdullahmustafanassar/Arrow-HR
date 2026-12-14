const labels={
 en:{open:'Work profile',phone:'Work phone',department:'Department',cost_center:'Cost center',title:'Job title',manager:'Reports to',entity:'Legal entity',save:'Save profile',log:'Change history',saved:'Profile saved.'},
 ar:{open:'ملف العمل',phone:'هاتف العمل',department:'القسم',cost_center:'مركز التكلفة',title:'المسمى الوظيفي',manager:'المدير المباشر',entity:'الكيان القانوني',save:'حفظ الملف',log:'سجل التغييرات',saved:'تم حفظ الملف.'}
};
export function createProfileControls({api,el,note,lang}){
 const d=document.querySelector('#profile-dialog'), content=d.querySelector('article');
 let gen=0;
 function clear(){gen++;if(d.open)d.close();content.replaceChildren();}
 function button(id){
  const t=labels[lang()], b=el('button',t.open);b.type='button';
  b.addEventListener('click',async()=>{
   const seq=++gen;
   try{
    const data=await api('/api/profiles/'+id);if(seq!==gen)return;
    const form=el('form',undefined,'leave-form'), values={}, errors=el('p');errors.setAttribute('role','alert');
    content.replaceChildren(el('h2',data.name));
    for(const k of ['title','entity','manager'])content.append(el('p',t[k]+': '+(data[k]??'—')));
    for(const k of ['phone','department','cost_center']){
     const label=el('label',t[k]),input=el('input');
     input.type=k==='phone'?'tel':'text';input.maxLength=k==='phone'?24:64;
     input.value=data[k]??'';input.readOnly=!(k==='phone'?data.canEdit:data.canHR);
     if(!input.readOnly)values[k]=input;
     label.append(input);form.append(label);
    }
    if(data.canEdit){
     const save=el('button',t.save);form.append(save);
     form.addEventListener('submit',async e=>{
      e.preventDefault();save.disabled=true;
      try{
       await api('/api/profiles/'+id,{version:data.version,...Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v.value]))});
       if(seq===gen){clear();note(t.saved);}
      }catch(e){if(seq===gen)errors.textContent=e.message;}finally{save.disabled=false;}
     });
    }
    content.append(form,errors);
    if(data.events.length){
     const history=el('ol');
     for(const item of data.events)history.append(el('li',item.name+' · '+item.fields.map(k=>t[k]).join(', ')+' · '+new Date(item.at).toLocaleString(lang())));
     content.append(el('h3',t.log),history);
    }
    if(!d.open)d.showModal();
   }catch(e){if(seq===gen)note(e.message);}
  });
  return b;
 }
 return {clear,button};
}
