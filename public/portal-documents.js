'use strict';
const documentUI=(()=>{
 const definition=['Employee documents','وثائق الموظفين','Private file upload and download pilot.','تجربة خاصة لرفع الملفات وتنزيلها.'];
 const path='/api/employee-documents', names={contract:['Contract','عقد'],certificate:['Certificate','شهادة'],other:['Other','أخرى']};
 function render({L,esc,heading,card,info,field,allowed}){
  if(!allowed)return heading('documents')+info(L('Employee document uploads are not enabled in this workspace.','لم يتم تفعيل رفع وثائق الموظفين في مساحة العمل هذه.'),true);
  const t=(en,ar)=>esc(L(en,ar));
  return heading('documents')+card(L('Upload a fictional document','رفع وثيقة تجريبية'),info(L('This preview accepts only the example PDF below. Do not upload personal or employee files.','تقبل هذه النسخة التجريبية ملف PDF أدناه فقط. لا ترفع ملفات شخصية أو وثائق موظفين.'),true)+
   '<p><a class="btn" href="'+path+'/fixture" download>'+t('Download the example PDF','نزّل ملف PDF التجريبي')+'</a></p>'+
   '<form class="form" id="document-upload">'+field('category',L('Category','الفئة'),{options:Object.entries(names).map(([k,label])=>[k,L(...label)])})+
   '<label class="field"><span>'+t('Example PDF','ملف PDF التجريبي')+'</span><input type="file" name="file" accept="application/pdf,.pdf" required></label>'+
   '<button class="btn primary" type="submit">'+t('Upload document','رفع الوثيقة')+'</button><p id="document-status" role="status" aria-live="polite"></p></form>')+
   card(L('Private documents','الوثائق الخاصة'),'<div id="document-results" aria-busy="true"></div>');
 }
 function mount({L,esc,date,api}){
  const form=document.querySelector('#document-upload'), box=document.querySelector('#document-results'), note=document.querySelector('#document-status');
  if(!form||!box)return;
  const load=async()=>{
   box.setAttribute('aria-busy','true');
   try{
    const d=await api('employee-documents');if(!box.isConnected)return;
    box.innerHTML=d.items.length?'<ul>'+d.items.map(x=>'<li class="actions"><span>'+esc(L(...(names[x.category]||names.other)))+' · '+date(x.created)+'</span><a class="btn sm" href="'+path+'/download?'+new URLSearchParams({id:x.id})+'" download>'+esc(L('Download PDF','تنزيل PDF'))+'</a></li>').join('')+'</ul>':'<p>'+esc(L('No files uploaded yet.','لم تُرفع ملفات بعد.'))+'</p>';
   }catch{if(box.isConnected)box.textContent=L('Unable to load documents. Sign in and try again.','تعذّر تحميل الوثائق. سجّل الدخول وحاول مجددًا.');}
   finally{box.setAttribute('aria-busy','false');}
  };
  form.addEventListener('submit', async e=>{
   e.preventDefault();const file=form.elements.file.files[0],button=form.querySelector('button[type=submit]');
   if(!file||button.disabled)return;
   button.disabled=true;note.textContent=L('Uploading…','جارٍ الرفع…');
   try{
    const r=await fetch(path+'?'+new URLSearchParams({category:form.elements.category.value}),{method:'POST',headers:{'Content-Type':'application/pdf'},body:file,credentials:'same-origin'});
    if(!r.ok)throw Error(String(r.status));
    form.reset();note.textContent=L('Fictional document uploaded.','تم رفع الوثيقة التجريبية.');await load();
   }catch(e){
    note.textContent=e.message==='422'?L('Upload the example PDF provided above.','ارفع ملف PDF التجريبي المتاح أعلاه.'):L('Could not upload. Check your session and try again.','تعذّر الرفع. تحقّق من الجلسة وحاول مجددًا.');
   }finally{button.disabled=false;}
  });
  load();
 }
 return {definition,render,mount};
})();
