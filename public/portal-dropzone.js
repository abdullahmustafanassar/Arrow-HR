'use strict';
// Dropzone owns selection only. Existing authenticated handlers send the bytes.
if(typeof window.Dropzone==='function')window.Dropzone.autoDiscover=false;
const uploadUI=(()=>{
 const instances=new WeakMap(), originals=new WeakMap();
 function render({L,esc,name,label,kind='images',required=false}){
  const accept=kind==='images'?'.png,.jpg,.jpeg,image/png,image/jpeg':kind==='documents'?'.pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg':'.pdf,application/pdf';
  return '<div class="upload-picker" data-upload-picker="'+kind+'"><label class="field"><span>'+esc(label)+'</span><input name="'+esc(name)+'" type="file" accept="'+accept+'"'+(kind==='documents'?' multiple':'')+(required?' required':'')+'></label><p data-drop-hint hidden>'+esc(L('Drop files here or use the file picker above.','أفلت الملفات هنا أو استخدم أداة اختيار الملفات أعلاه.'))+'</p><ul data-upload-list hidden></ul><p class="fine" data-upload-status role="status" aria-live="polite" hidden></p></div>';
 }
 function mount(root,L){
  if(typeof window.Dropzone!=='function')return;
  for(const box of root.querySelectorAll('[data-upload-picker]')){
   if(instances.has(box))continue;
   const input=box.querySelector('input'),list=box.querySelector('[data-upload-list]'),status=box.querySelector('[data-upload-status]'),hint=box.querySelector('[data-drop-hint]');
   const kind=box.dataset.uploadPicker,multiple=input.multiple,max=multiple?5:1,limit=kind==='images'?8:2;
   let zone,busy=false;
   const draw=()=>{
    list.replaceChildren();
    for(const file of zone.getAcceptedFiles()){
     const li=document.createElement('li'),filename=document.createElement('bdi'),remove=document.createElement('button');
     filename.textContent=file.name;
     remove.type='button';remove.className='btn sm';remove.textContent=L('Remove','إزالة');
     remove.setAttribute('aria-label',L('Remove ','إزالة ')+file.name);remove.disabled=busy;
     remove.addEventListener('click',()=>{if(busy)return;zone.removeFile(file);input.focus();});
     li.append(filename,remove);list.append(li);
    }
    list.hidden=!list.childElementCount;
   };
   const add=files=>{
    if(busy||!files.length)return;
    status.textContent='';
    if(files.length+zone.getAcceptedFiles().length>max&&multiple){
     status.textContent=L('Choose up to five files.','اختر خمسة ملفات على الأكثر.');return;
    }
    if(!multiple&&files.length!==1){status.textContent=L('Choose one file.','اختر ملفًا واحدًا.');return;}
    if(!multiple)zone.removeAllFiles();
    for(const file of files)zone.addFile(file);
    draw();
   };
   try{
    zone=new window.Dropzone(box,{
     url:location.pathname,clickable:false,autoProcessQueue:false,autoQueue:false,disablePreviews:true,createImageThumbnails:false,acceptedFiles:input.accept,maxFiles:max,maxFilesize:limit,
     dictInvalidFileType:L('Unsupported file type.','نوع الملف غير مدعوم.'),
     dictFileTooBig:L('File exceeds the size limit.','الملف يتجاوز الحد المسموح به.'),
     dictMaxFilesExceeded:L('Too many files.','عدد الملفات أكبر من المسموح.'),
    });
   }catch{return}
   // Flat files only; do not walk folders or hand files to Dropzone's network transport.
   zone.drop=e=>{zone.emit('drop',e);add(Array.from(e.dataTransfer?.files||[]));};
   zone.on('error',(file,message)=>{status.textContent=message;zone.removeFile(file);});
   zone.on('removedfile',draw);
   const onChange=()=>{const chosen=Array.from(input.files||[]);input.value='';add(chosen);};
   input.addEventListener('change',onChange);
   originals.set(input,input.required);
   input.required=false;
   box.dataset.enhanced='true';
   hint.hidden=false;status.hidden=false;
   instances.set(box,{zone,input,onChange,setBusy(value){busy=value;input.disabled=value;draw();}});
  }
 }
 function files(form,name){
  const input=form.elements[name],instance=input?.closest('[data-upload-picker]');
  return instances.get(instance)?.zone.getAcceptedFiles()||Array.from(input?.files||[]);
 }
 function clear(form){
  for(const box of form.querySelectorAll('[data-upload-picker]'))instances.get(box)?.zone.removeAllFiles();
 }
 function setBusy(form,value){
  for(const box of form.querySelectorAll('[data-upload-picker]'))instances.get(box)?.setBusy(value);
 }
 function unmount(root){
  for(const box of root.querySelectorAll('[data-upload-picker]')){
   const record=instances.get(box);if(!record)continue;
   instances.delete(box);record.input.removeEventListener('change',record.onChange);
   record.input.required=originals.get(record.input);record.input.disabled=false;record.zone.destroy();
   delete box.dataset.enhanced;box.querySelector('[data-drop-hint]').hidden=true;
   box.querySelector('[data-upload-status]').hidden=true;
  }
 }
 return {render,mount,files,clear,setBusy,unmount};
})();
