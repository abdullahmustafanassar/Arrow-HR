'use strict';
const employeeUI=(()=>{
 document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement&&e.target.closest('.employee-avatar'))e.target.remove()},true);
 const socials=[
  ['facebook','Facebook',['facebook.com','www.facebook.com','m.facebook.com']],
  ['instagram','Instagram',['instagram.com','www.instagram.com']],
  ['twitter','X / Twitter',['x.com','www.x.com','twitter.com','www.twitter.com']],
  ['linkedin','LinkedIn',['linkedin.com','www.linkedin.com']]
 ];
 const roleName=(role,L)=>({admin:L('Administrator','مدير النظام'),manager:L('Manager','مدير'),employee:L('Employee','موظف')})[role]||'—';
 const name=(r,ar)=>{const d=r?.data||{};return (ar?d.nameAr||d.nameEn:d.nameEn||d.nameAr)||r?.title||'—'};
 function avatar(r,{esc,initials,arabic},large=false){
  const d=r.data||{}, size=large?' employee-avatar-large':'';
  const image=d.hasPhoto?'<img src="/api/employee-photo?id='+encodeURIComponent(r.id)+(d.photoUpdatedAt?'&amp;v='+encodeURIComponent(d.photoUpdatedAt):'')+'" alt="" width="'+(large?72:32)+'" height="'+(large?72:32)+'" '+(!large?'loading="lazy" ':'')+'decoding="async">':'';
  return '<span aria-hidden="true" class="avatar employee-avatar'+size+'"><span>'+esc(initials(name(r,arabic)))+'</span>'+image+'</span>';
 }
 const msg=()=>'<p class="msg-error employee-error" role="alert"></p>';
 const group=(title,body)=>'<section class="employee-section"><h3>'+title+'</h3>'+body+'</section>';
 const accept='.jpg,.jpeg,.png,image/jpeg,image/png';
 function editor(r,E){
  const {L,esc,btn,field}=E, d=r?.data||{};
  const f=(key,en,ar,opt={})=>field(key,L(en,ar),{value:d[key],...opt});
  const en=d.nameEn||(!/[\u0600-\u06ff]/u.test(r?.title||'')?r?.title:'');
  const ar=d.nameAr||(/[\u0600-\u06ff]/u.test(r?.title||'')?r?.title:'');
  const t=(en,ar)=>esc(L(en,ar));
  const work=field('status',L('Employment status','الحالة الوظيفية'),{options:[['active',L('Active','نشط')],['inactive',L('Inactive','غير نشط')]],value:r?.status||'active'});
  const details=f('position','Job title','المسمى الوظيفي',{max:120})+work+f('location','Site / city','الموقع / المدينة',{max:120})+f('startDate','Start date','تاريخ البدء',{type:'date',value:d.startDate||d.hireDate||''})+(d.departmentId?'<p class="employee-wide fine">'+t('Managed department: ','القسم المُدار: ')+esc(d.department)+' · '+t('Change assignments in Departments after saving.','غيّر التعيينات من صفحة الأقسام بعد الحفظ.')+'</p>':f('department','Department label','مسمى القسم',{max:100,hint:L('Use Departments to create and assign managed departments.','استخدم صفحة الأقسام لإنشاء الأقسام المُدارة وتعيين الموظفين فيها.')})); 
  const photo=r?'<div class="employee-edit-image">'+avatar(r,E,true)+'<div><strong>'+t('Profile photo','الصورة الشخصية')+'</strong><p class="fine">'+t('Use the profile photo action to upload or remove a picture.','استخدم إجراء الصورة الشخصية لرفع صورة أو إزالتها.')+'</p></div></div>':'<p class="note">'+t('After saving, open the profile to upload a photo or create a login.','بعد الحفظ، افتح الملف لرفع صورة أو إنشاء حساب دخول.')+'</p>';
  return '<form class="form employee-panel" data-employee-panel data-employee-form="profile" data-id="'+esc(r?.id||'')+'">'+photo+
   group(t('Names and contact','الاسم وبيانات التواصل'),'<p class="fine">'+t('Enter at least one name. The portal uses the name that matches its language when available.','أدخل اسمًا واحدًا على الأقل. تعرض البوابة الاسم المطابق للغتها عند توفره.')+'</p><div class="form-grid">'+f('nameEn','English name','الاسم بالإنجليزية',{value:en,max:120})+f('nameAr','Arabic name','الاسم بالعربية',{value:ar,max:120})+f('email','Work email','البريد الوظيفي',{type:'email',max:180,hint:L('Changing the profile email does not change an existing login.','تغيير بريد الملف لا يغيّر حساب الدخول الحالي.')})+f('mobile','Mobile','رقم الهاتف المحمول',{type:'tel',max:32,auto:'tel'})+'</div>')+
   group(t('Employment details','البيانات الوظيفية'),'<div class="form-grid">'+details+'</div>')+
   group(t('Online profiles and bio','الحسابات الاجتماعية والنبذة'),'<div class="form-grid">'+socials.map(([k,label])=>f(k,label,label,{type:'url',max:350,placeholder:'https://'})).join('')+'</div>'+f('bio','About','نبذة',{type:'textarea',max:1500}))+
   (r?.data?.hasAccount?'<p class="fine">'+t('Portal role and access status are managed in Users & Permissions.','يُدار دور البوابة وحالة الوصول من المستخدمين والصلاحيات.')+'</p>':'')+msg()+
   '<div class="form-end">'+(r?btn(L('Archive','أرشفة'),'archive@employees',{id:r.id,cls:'danger'}):'')+btn(L('Cancel','إلغاء'),'close-dialog')+'<button class="btn primary" type="submit">'+t('Save profile','حفظ الملف')+'</button></div></form>';
 }
 function permittedUrl(value,hosts){
  try{const u=new URL(value);return u.protocol==='https:'&&hosts.includes(u.hostname.toLowerCase())&&!u.username&&!u.password&&!u.port?u.href:null}
  catch{return null}
 }
 function profile(r,E){
  const {L,esc,btn,badge,icon,arabic,admin}=E,d=r.data||{}, t=(en,ar)=>esc(L(en,ar));
  const line=(en,ar,val,bdi=false)=>'<div><dt>'+t(en,ar)+'</dt><dd'+(bdi?' dir="auto"':'')+'>'+esc(val||'—')+'</dd></div>';
  const genderNeutralAccount=d.hasAccount===true;
  const ns=new Intl.NumberFormat(arabic?'ar':'en');
  const n=v=>Number.isFinite(v)?ns.format(v):'—';
  const links=socials.flatMap(([k,label,hosts])=>{const url=permittedUrl(d[k],hosts);return url?['<a class="btn ghost sm" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>']:[]}).join('');
  const actions=admin?'<div class="actions">'+btn(L('Edit profile','تعديل الملف'),'edit@employees',{id:r.id,cls:'sm primary'})+btn(L('Manage photo','إدارة الصورة'),'employee-photo@employees',{id:r.id,cls:'sm ghost'})+'</div>':'';
  const access=(admin||d.hasAccount!==undefined)?group(t('Portal access','الوصول إلى البوابة'),genderNeutralAccount?
   '<dl class="employee-details">'+line('Login email','بريد تسجيل الدخول',d.accountEmail,true)+line('Portal role','دور البوابة',roleName(d.accountRole,L))+line('Account status','حالة الحساب',d.accountActive?L('Enabled','مفعّل'):L('Disabled','معطّل'))+line('Active sessions','الجلسات النشطة',n(d.sessionCount))+line('Approved browsers','المتصفحات المعتمدة',n(d.approvedDeviceCount))+line('Pending browser approvals','المتصفحات بانتظار الموافقة',n(d.pendingDeviceCount))+'</dl><p class="fine">'+t('Passwords and session tokens are never displayed.','لا تُعرض كلمات المرور أو رموز الجلسات مطلقًا.')+'</p>'+
   (admin?'<div class="actions">'+(d.accountRole!=='admin'?btn(L('Set new password','تعيين كلمة مرور جديدة'),'employee-security@employees',{id:r.id,cls:'sm'}):'')+'<a href="?module=users" data-route="users" class="btn sm ghost">'+t('Users & Permissions','المستخدمون والصلاحيات')+'</a></div>':'')
   :'<p class="muted">'+t('No portal login has been created for this profile.','لم يُنشأ حساب دخول لهذا الملف بعد.')+'</p>'+(admin?btn(L('Create login','إنشاء حساب دخول'),'invite@employees',{id:r.id,cls:'sm'}):'')):'';
  return '<div class="employee-panel" data-employee-panel><header class="employee-hero">'+avatar(r,E,true)+'<div><h3 dir="auto">'+esc(name(r,arabic))+'</h3><p dir="auto">'+esc([d.position,d.department].filter(Boolean).join(' · ')||L('Employee profile','ملف الموظف'))+'</p>'+badge(r.status)+'</div>'+actions+'</header>'+
   group(t('Contact and employment','التواصل والبيانات الوظيفية'),'<dl class="employee-details">'+line('English name','الاسم بالإنجليزية',d.nameEn||(!/[\u0600-\u06ff]/u.test(r.title)?r.title:''),true)+line('Arabic name','الاسم بالعربية',d.nameAr||(/[\u0600-\u06ff]/u.test(r.title)?r.title:''),true)+line('Job title','المسمى الوظيفي',d.position,true)+line('Department','القسم',d.department,true)+line('Work email','البريد الوظيفي',d.email,true)+line('Mobile','رقم الهاتف المحمول',d.mobile,true)+line('Site / city','الموقع / المدينة',d.location,true)+line('Start date','تاريخ البدء',d.startDate||d.hireDate,true)+'</dl>')+
   ((links||d.bio)?group(t('Online profiles and bio','الحسابات الاجتماعية والنبذة'),(d.bio?'<p class="employee-bio" dir="auto">'+esc(d.bio)+'</p>':'')+(links?'<div class="actions">'+links+'</div>':'')):'')+access+'</div>';
 }
 function photo(r,E){
  const {L,esc,btn}=E,t=(en,ar)=>esc(L(en,ar));
  return '<div class="employee-panel" data-employee-panel>'+avatar(r,E,true)+'<form class="form" data-employee-form="photo" data-id="'+esc(r.id)+'"><p>'+t('Choose a JPG, JPEG or PNG photo up to 8 MB. It will be resized and its metadata will be removed before upload.','اختر صورة JPG أو JPEG أو PNG بحدّ أقصى ٨ ميغابايت. سيُغيّر حجمها وتُزال بياناتها الوصفية قبل رفعها.')+'</p><label class="field">'+t('Choose profile photo','اختر الصورة الشخصية')+'<input name="photo" type="file" accept="'+accept+'"></label>'+msg()+'<div class="form-end">'+btn(L('Cancel','إلغاء'),'close-dialog')+(r.data?.hasPhoto?'<button type="submit" value="remove" class="btn danger">'+t('Remove photo','إزالة الصورة')+'</button>':'')+'<button type="submit" value="upload" class="btn primary">'+t('Upload photo','رفع الصورة')+'</button></div></form></div>';
 }
 function cover(r,{L,esc,btn,blog=false}){
  return '<form class="form" data-employee-form="'+(blog?'blog-cover':'cover')+'" data-id="'+esc(r.id)+'"><p>'+esc(L('Visible only to signed-in members of this workspace. Choose a JPG, JPEG or PNG up to 8 MB.','تظهر الصورة فقط لأعضاء مساحة العمل المسجّلين. اختر صورة JPG أو JPEG أو PNG حتى ٨ ميغابايت.'))+'</p><label class="field">'+esc(blog?L('Choose article cover','اختر غلاف المقال'):L('Choose event cover','اختر غلاف الفعالية'))+'<input name="photo" type="file" accept="'+accept+'"></label>'+msg()+'<div class="form-end">'+btn(L('Cancel','إلغاء'),'close-dialog')+(r.data?.hasCover?'<button type="submit" value="remove" class="btn danger">'+esc(L('Remove cover','إزالة الغلاف'))+'</button>':'')+'<button type="submit" value="upload" class="btn primary">'+esc(L('Upload cover','رفع الغلاف'))+'</button></div></form>';
 }
 function password(r,{L,esc,btn,field}){
  return '<form class="form employee-panel" data-employee-panel data-employee-form="password" data-id="'+esc(r.id)+'"><p class="note">'+esc(L('Setting a new password signs this account out everywhere. Use a unique password and share it only through your approved secure channel.','تعيين كلمة مرور جديدة ينهي جلسات الحساب على جميع الأجهزة. استخدم كلمة مرور فريدة وشاركها فقط عبر القناة الآمنة المعتمدة.'))+'</p>'+field('password',L('New password','كلمة المرور الجديدة'),{type:'password',min:12,max:128,required:true,auto:'new-password'})+field('confirm',L('Confirm new password','تأكيد كلمة المرور الجديدة'),{type:'password',min:12,max:128,required:true,auto:'new-password'})+msg()+'<div class="form-end">'+btn(L('Cancel','إلغاء'),'close-dialog')+'<button class="btn primary" type="submit">'+esc(L('Set new password','تعيين كلمة مرور جديدة'))+'</button></div></form>';
 }
 async function raster(file,cover=false){
  if(!file||!file.size||file.size>8*1024*1024||!/\.(?:jpe?g|png)$/i.test(file.name)||(!['','application/octet-stream','image/jpeg','image/png'].includes(file.type)))throw new Error('file');
  if(cover){
   const a=new Uint8Array(await file.slice(0,8).arrayBuffer());
   const png=[137,80,78,71,13,10,26,10].every((byte,i)=>a[i]===byte);
   const jpg=a[0]===255&&a[1]===216&&a[2]===255;
   if(/\.png$/i.test(file.name)?!png:!jpg)throw new Error('file');
  }
  const source=await createImageBitmap(file,{imageOrientation:'from-image'});
  try{
   if(source.width>8000||source.height>8000||source.width*source.height>25000000)throw new Error('file');
   const side=Math.min(source.width,source.height), canvas=document.createElement('canvas');
   const scale=Math.min(1,768/Math.max(source.width,source.height));
   canvas.width=cover?Math.max(1,Math.round(source.width*scale)):Math.min(side,512);
   canvas.height=cover?Math.max(1,Math.round(source.height*scale)):canvas.width;
   const c=canvas.getContext('2d',{alpha:false});c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);
   if(cover)c.drawImage(source,0,0,canvas.width,canvas.height);
   else c.drawImage(source,(source.width-side)/2,(source.height-side)/2,side,side,0,0,canvas.width,canvas.height);
   for(const quality of [.84,.7,.55,.42]){
    const base64=canvas.toDataURL('image/jpeg',quality).split(',')[1];
    if(base64&&base64.length<=200*1024)return base64;
   }
   throw new Error('file');
  }finally{source.close()}
 }
 async function submit(f,{api,L,busy,errMsg,refresh,draw,flash,modal,submitter}){
  const action=f.dataset.employeeForm, id=f.dataset.id, err=f.querySelector('.msg-error'), buttons=[...f.querySelectorAll('button[type=submit]')];
  if(buttons.some(b=>b.disabled))return;
  const raw=Object.fromEntries(new FormData(f));
  for(const b of buttons)busy(b,true);err.textContent='';
  try{
   if(action==='profile'){
    const d=Object.fromEntries(Object.entries(raw).map(([key,v])=>[key,String(v).trim()]));
    if(!(d.nameEn||d.nameAr)){err.textContent=L('Enter an English or Arabic name.','أدخل اسمًا بالإنجليزية أو العربية.');f.elements.nameEn.focus();return}
    if(d.mobile&&(!/^\+?[\d ()-]+$/.test(d.mobile)||!/^\d{7,15}$/.test(d.mobile.replace(/[^\d]/g,'')))){err.textContent=L('Enter a mobile number with 7–15 digits.','أدخل رقم هاتف محمول يتكوّن من ٧ إلى ١٥ رقمًا.');f.elements.mobile.focus();return}
    for(const [key,label,hosts] of socials)if(d[key]&&!permittedUrl(d[key],hosts)){err.textContent=L('Enter an HTTPS '+label+' profile link.','أدخل رابط HTTPS صالحًا لملف '+label+'.');f.elements[key].focus();return}
    d.title=d.nameEn||d.nameAr;
    await api('action',{module:'employees',action:id?'update':'create',data:{...d,...(id?{id}:{})}});
   }else if(action==='password'){
    if(raw.password!==raw.confirm){err.textContent=L('The passwords don’t match.','كلمتا المرور غير متطابقتين.');f.elements.confirm.focus();return}
    await api('action',{module:'employees',action:'set-password',data:{id,password:raw.password}});
    f.reset();
   }else if(action==='photo'||action==='cover'||action==='blog-cover'){
    const blog=action==='blog-cover',cover=blog||action==='cover',endpoint=blog?'blog-cover':cover?'event-cover':'employee-photo';
    if(submitter?.value==='remove'){
     if(!confirm(blog?L('Remove this article cover?','هل تريد إزالة غلاف هذا المقال؟'):cover?L('Remove this event cover?','هل تريد إزالة غلاف هذه الفعالية؟'):L('Remove this employee’s profile photo?','هل تريد إزالة الصورة الشخصية لهذا الموظف؟')))return;
     await api(endpoint,{id,remove:true});
    }else{
     let base64;try{base64=await raster(raw.photo,cover)}catch{err.textContent=L('Choose a valid JPG, JPEG or PNG photo under 8 MB and 25 megapixels.','اختر صورة JPG أو JPEG أو PNG صالحة تقل عن ٨ ميغابايت و٢٥ ميغابكسل.');return}
     await api(endpoint,{id,mime:'image/jpeg',base64});
    }
   }
   await refresh(); if(modal.open)modal.close(); draw(); flash(L('Changes saved.','تم حفظ التغييرات.'));
  }catch(e){err.textContent=L(errMsg(e),'تعذر حفظ التغييرات. راجع البيانات والصلاحيات وحاول مرة أخرى.')}
  finally{for(const b of buttons)busy(b,false)}
 }
 return {name,avatar,editor,profile,photo,cover,password,submit};
})();
