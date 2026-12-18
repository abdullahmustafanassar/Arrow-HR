'use strict';
const documentUI=(()=>{
 const definition=['Employee documents','وثائق الموظفين','Private file upload and download pilot.','تجربة خاصة لرفع الملفات وتنزيلها.'];
 const path='/api/employee-documents', names={contract:['Contract','عقد'],certificate:['Certificate','شهادة'],other:['Other','أخرى']};
 function render({L,esc,heading,card,info,field,allowed,mimeMode,hosted}){
  if(!allowed)return heading('documents')+info(L('Employee document uploads are not enabled in this workspace.','لم يتم تفعيل رفع وثائق الموظفين في مساحة العمل هذه.'),true);
  const t=(en,ar)=>esc(L(en,ar));
  return heading('documents')+card(hosted?L('Upload private documents','رفع الوثائق الخاصة'):L('Upload a fictional document','رفع وثيقة تجريبية'),info(hosted?L('Select up to five PDF, PNG, JPG or JPEG files, up to 2 MB each. Only you can download these files.','اختر ما يصل إلى خمسة ملفات PDF أو PNG أو JPG أو JPEG بحد أقصى ٢ ميجابايت للملف. يمكنك وحدك تنزيلها.'):mimeMode?L('Use only sample PDF, PNG, JPG or JPEG files in this local preview.','استخدم ملفات PDF أو PNG أو JPG أو JPEG تجريبية فقط في هذه المعاينة المحلية.'):L('This preview accepts only the example PDF below. Do not upload personal or employee files.','تقبل هذه النسخة التجريبية ملف PDF أدناه فقط. لا ترفع ملفات شخصية أو وثائق موظفين.'),true)+
   (hosted?'':'<p><a class="btn" href="'+path+'/fixture" download>'+t('Download the example PDF','نزّل ملف PDF التجريبي')+'</a></p>')+
   '<form class="form" id="document-upload">'+field('category',L('Category','الفئة'),{options:Object.entries(names).map(([k,label])=>[k,L(...label)])})+
   uploadUI.render({L,esc,name:'file',label:hosted?L('Files','الملفات'):L('Sample files','ملفات تجريبية'),kind:mimeMode?'documents':'fixture',required:true})+
   '<button class="btn primary" type="submit">'+t('Upload document','رفع الوثيقة')+'</button><p id="document-status" role="status" aria-live="polite"></p></form>')+
   card(L('Private documents','الوثائق الخاصة'),'<div id="document-results" aria-busy="true"></div>');
 }
 function mount({L,esc,date,api,mimeMode,hosted}){
  const form=document.querySelector('#document-upload'), box=document.querySelector('#document-results'), note=document.querySelector('#document-status');
  if(!form||!box)return;
  const load=async()=>{
   box.setAttribute('aria-busy','true');
   try{
    const d=await api('employee-documents');if(!box.isConnected)return;
    const button=(id,retry=false)=>'<button type="button" class="btn sm" data-doc-delete="'+esc(id)+'"'+(retry?' data-retry':'')+'>'+esc(retry?L('Retry cleanup','أعد محاولة الحذف'):L('Delete file','حذف الملف'))+'</button>';
    const items=d.items.map(x=>'<li class="actions"><span>'+esc(L(...(names[x.category]||names.other)))+' · '+date(x.created)+'</span><a class="btn sm" href="'+path+'/download?'+new URLSearchParams({id:x.id})+'" download>'+esc(L('Download file','تنزيل الملف'))+'</a>'+(x.canDelete?button(x.id):'')+'</li>');
    for(const x of d.cleanup||[])items.push('<li class="actions"><span>'+esc(L('Hidden; storage cleanup pending','الملف مخفي؛ تنظيف التخزين قيد الانتظار'))+'</span>'+button(x.id,true)+'</li>');
    box.innerHTML=items.length?'<ul>'+items.join('')+'</ul>':'<p>'+esc(L('No files uploaded yet.','لم تُرفع ملفات بعد.'))+'</p>';
   }catch{if(box.isConnected)box.textContent=L('Unable to load documents. Sign in and try again.','تعذّر تحميل الوثائق. سجّل الدخول وحاول مجددًا.');}
   finally{box.setAttribute('aria-busy','false');}
  };
  form.addEventListener('submit', async e=>{
   e.preventDefault();const files=uploadUI.files(form,'file'),button=form.querySelector('button[type=submit]');
   if(button.disabled)return;
   if(!files.length){note.textContent=L('Choose a file first.','اختر ملفًا أولًا.');form.elements.file.focus();return;}
   if(files.length>5){note.textContent=L('Choose up to five files.','اختر خمسة ملفات على الأكثر.');return;}
   button.disabled=true;uploadUI.setBusy(form,true);note.textContent=L('Uploading…','جارٍ الرفع…');
   let uploaded=0,rejected=0,failed=0;
   try{
    for(const file of files){
     const params=new URLSearchParams({category:form.elements.category.value});
     if(mimeMode)params.set('filename',hosted?'file.'+(/\.(pdf|png|jpe?g)$/i.exec(file.name)?.[1].toLowerCase()||''):file.name);
     try{
      const r=await fetch(path+'?'+params,{method:'POST',headers:{'Content-Type':mimeMode?(file.type||'application/octet-stream'):'application/pdf'},body:file,credentials:'same-origin'});
      if(r.ok)uploaded++;else if([415,422].includes(r.status))rejected++;else failed++;
     }catch{failed++;}
    }
    if(uploaded){form.reset();uploadUI.clear(form);}
    note.textContent=mimeMode?L(uploaded+' uploaded, '+rejected+' wrong file type, '+failed+' not uploaded.',uploaded+' تم رفعها، '+rejected+' بنوع غير مقبول، '+failed+' لم تُرفع.'):
      uploaded?L('Fictional document uploaded.','تم رفع الوثيقة التجريبية.'):rejected?L('Upload the example PDF provided above.','ارفع ملف PDF التجريبي المتاح أعلاه.'):L('Could not upload. Check your session and try again.','تعذّر الرفع. تحقّق من الجلسة وحاول مجددًا.');
    await load();
   }finally{uploadUI.setBusy(form,false);button.disabled=false;}
  });
  box.addEventListener('click',async e=>{
   const control=e.target.closest('button[data-doc-delete]');if(!control||control.disabled)return;
   if(!control.hasAttribute('data-retry')&&!window.confirm(L('Delete this file?','هل تريد حذف هذا الملف؟')))return;
   control.disabled=true;
   try{
    const r=await fetch(path+'/delete?'+new URLSearchParams({id:control.dataset.docDelete}),{method:'POST',credentials:'same-origin'});
    note.textContent=r.ok?L('File deleted.','تم حذف الملف.'):r.status===503?L('File hidden. You can retry storage cleanup.','تم إخفاء ملف PDF. يمكنك إعادة محاولة تنظيف التخزين.'):L('Could not delete the file.','تعذّر حذف ملف PDF.');
   }catch{note.textContent=L('Could not confirm deletion. Check the list and retry.','تعذّر تأكيد الحذف. تحقّق من القائمة وحاول مجددًا.');}
   finally{control.disabled=false;await load();}
  });
  load();
 }
 return {definition,render,mount};
})();
