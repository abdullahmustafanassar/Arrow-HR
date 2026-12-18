'use strict';
const shiftUI=(()=>{
 const definition=['Shift schedule','جدول الورديات','Plan and review upcoming shifts in Cairo time.','خطّط للورديات القادمة وراجعها بتوقيت القاهرة.'];
 function render({L,esc,heading,card,info,field}){
  return heading('shifts')+info(L('The schedule includes shifts that overlap the selected dates in Cairo. The table shows the original start date. Shifts are planned work, not attendance or payroll records.','يعرض الجدول الورديات التي تتداخل مع التواريخ المحددة بتوقيت القاهرة. ويظهر تاريخ البدء الأصلي لكل وردية. الورديات عمل مخطط وليست سجلات حضور أو رواتب.'))+
   card(L('Schedule','الجدول'),'<form class="form" id="shift-window"><div class="form-grid">'+
    field('start',L('From','من'),{type:'date',required:true})+field('end',L('Through','إلى'),{type:'date',required:true})+
    '</div><button type="submit" class="btn">'+esc(L('Show shifts','عرض الورديات'))+'</button></form><p role="status" id="shift-status"></p><div id="shift-results"></div>'+
    '<div id="shift-pages" class="toolbar" hidden><button type="button" class="btn" id="shift-prev">'+esc(L('Previous','السابق'))+'</button> <button type="button" class="btn" id="shift-next">'+esc(L('Next','التالي'))+'</button></div>')+
   '<div id="shift-assignment" hidden>'+
   card(L('Assign a shift','تعيين وردية'),'<form class="form" id="shift-search">'+field('q',L('Find an active employee by name or work email','ابحث عن موظف نشط بالاسم أو البريد الوظيفي'),{max:120})+
   '<button type="submit" class="btn">'+esc(L('Search employees','بحث عن الموظفين'))+'</button></form>'+
   '<form class="form" id="shift-create" hidden>'+
   '<label class="field">'+esc(L('Employee','الموظف'))+'<select name="employeeId" required></select></label>'+
   '<button type="button" class="btn" id="shift-more" hidden>'+esc(L('More matching employees','المزيد من نتائج البحث'))+'</button>'+
   '<div class="form-grid">'+field('date',L('Shift date','تاريخ الوردية'),{type:'date',required:true})+
   field('startTime',L('Start time','وقت البداية'),{type:'time',required:true})+field('endTime',L('End time','وقت النهاية'),{type:'time',required:true})+'</div>'+
   field('overnight',L('Ends the following day','تنتهي في اليوم التالي'),{type:'checkbox'})+
   '<button type="submit" class="btn primary">'+esc(L('Assign shift','تعيين الوردية'))+'</button></form><p id="shift-editor-status" role="status"></p>')+'</div>';
 }
 function mount({L,esc,api}){
  const q=id=>document.getElementById(id), form=q('shift-window'), output=q('shift-results'), status=q('shift-status');
  const prev=q('shift-prev'), next=q('shift-next'), editor=q('shift-create'), employee=editor.elements.employeeId, editorStatus=q('shift-editor-status');
  let filters={}, trail=[null], nextCursor, employeeCursor, employeeQuery='', generation=0, searchVersion=0;
  const msg=e=>e.status===409?L('There is a conflict with an existing shift or approved leave, or the shift can no longer be cancelled.','يوجد تعارض مع وردية أو إجازة معتمدة، أو لم يعد إلغاء الوردية ممكنًا.'):
   e.status===422?L('Check the date, duration and Cairo time. The shift must start within 90 days and last at most 16 hours.','تحقّق من التاريخ والمدة وتوقيت القاهرة. يجب أن تبدأ الوردية خلال ٩٠ يومًا وألا تتجاوز ١٦ ساعة.'):
   L('Could not complete the request. Refresh and try again.','تعذّر إتمام الطلب. حدّث الصفحة وحاول مرة أخرى.');
  async function load(cursor){
   const token=++generation;
   status.textContent=L('Loading…','جارٍ التحميل…');prev.disabled=next.disabled=true;
   try{
    const query=new URLSearchParams(filters);if(cursor)query.set('cursor',cursor);
    const data=await api('shifts?'+query);
    if(!form.isConnected||token!==generation)return false;
    filters={start:data.start,end:data.end};form.elements.start.value=data.start;form.elements.end.value=data.end;
    q('shift-assignment').hidden=!data.canAssign;
    if(!editor.elements.date.value)editor.elements.date.value=data.start;
    nextCursor=data.nextCursor;
    const labels=[L('Employee','الموظف'),L('Shift date','تاريخ الوردية'),L('Cairo time','توقيت القاهرة'),L('Status','الحالة'),L('Action','الإجراء')];
    output.innerHTML=data.items.length?'<div class="scroll" tabindex="0"><table><thead><tr>'+labels.map(t=>'<th scope="col">'+esc(t)+'</th>').join('')+'</tr></thead><tbody>'+
     data.items.map(r=>'<tr><td>'+esc(r.employee)+'</td><td><bdi>'+esc(r.date)+'</bdi></td><td><bdi>'+esc(r.startTime+' – '+r.endTime)+'</bdi>'+(r.overnight?' '+esc(L('(next day)','(اليوم التالي)')):'')+'</td><td>'+
      esc(r.cancelled?L('Cancelled','ملغاة'):L('Scheduled','مجدولة'))+'</td><td>'+
      (r.canCancel?'<button type="button" class="btn sm danger" data-shift-cancel="'+esc(r.id)+'">'+esc(L('Cancel shift','إلغاء الوردية'))+'</button>':'—')+'</td></tr>').join('')+
     '</tbody></table></div>':'<p>'+esc(L('No shifts overlap this date range.','لا توجد ورديات تتداخل مع هذه الفترة.'))+'</p>';
    q('shift-pages').hidden=trail.length===1&&!nextCursor;prev.disabled=trail.length===1;next.disabled=!nextCursor;
    status.textContent='';return true;
   }catch(e){if(form.isConnected&&token===generation){output.textContent='';q('shift-pages').hidden=true;status.textContent=e.status===400?L('Choose a date range of one to 31 days.','اختر فترة من يوم واحد إلى ٣١ يومًا.'):msg(e);}return false;}
  }
  form.addEventListener('submit',e=>{e.preventDefault();filters=Object.fromEntries(new FormData(form));trail=[null];load(null);});
  next.addEventListener('click',()=>{if(nextCursor){trail.push(nextCursor);load(nextCursor);}});
  prev.addEventListener('click',()=>{if(trail.length>1){trail.pop();load(trail.at(-1));}});
  output.addEventListener('click',async e=>{
   const button=e.target.closest('[data-shift-cancel]');
   if(!button||!window.confirm(L('Cancel this upcoming shift?','هل تريد إلغاء هذه الوردية القادمة؟')))return;
   button.disabled=true;
   try{await api('shifts',{action:'cancel',id:button.dataset.shiftCancel});await load(trail.at(-1));if(form.isConnected&&!status.textContent)status.textContent=L('Shift cancelled.','تم إلغاء الوردية.');}
   catch(error){button.disabled=false;status.textContent=msg(error);}
  });
  async function findEmployees(cursor){
   const token=++searchVersion, more=q('shift-more');more.disabled=true;
   try{
    const query=new URLSearchParams({q:employeeQuery,status:'active',limit:'25'});if(cursor)query.set('cursor',cursor);
    const data=await api('employees?'+query);
    if(!form.isConnected||token!==searchVersion)return;
    if(!cursor)employee.replaceChildren(new Option(L('Select an employee','اختر موظفًا'),''));
    for(const item of data.items)employee.add(new Option(L(item.data.nameEn||item.title,item.data.nameAr||item.title),item.id));
    employeeCursor=data.nextCursor;more.hidden=!employeeCursor;more.disabled=false;
    editor.hidden=employee.options.length<2;
    editorStatus.textContent=editor.hidden?L('No active employees matched.','لم يتم العثور على موظفين نشطين.'):L('Select an employee, then enter the shift times.','اختر موظفًا، ثم أدخل أوقات الوردية.');
   }catch(e){if(form.isConnected&&token===searchVersion){more.disabled=false;editorStatus.textContent=msg(e);}}
  }
  q('shift-search').addEventListener('submit',e=>{e.preventDefault();editor.hidden=true;employeeCursor=null;employeeQuery=e.target.elements.q.value.trim();findEmployees(null);});
  q('shift-more').addEventListener('click',()=>{if(employeeCursor)findEmployees(employeeCursor);});
  editor.addEventListener('submit',async e=>{
   e.preventDefault();const d=Object.fromEntries(new FormData(editor));d.action='assign';d.overnight=editor.elements.overnight.checked;
   const button=editor.querySelector('[type=submit]');button.disabled=true;
   try{
    await api('shifts',d);
    if(!form.isConnected)return;
    editorStatus.textContent=L('Shift assigned.','تم تعيين الوردية.');
    filters={start:d.date,end:d.date};trail=[null];await load(null);
   }catch(error){editorStatus.textContent=msg(error);}
   finally{button.disabled=false;}
  });
  load(null);
 }
 return {definition,render,mount};
})();
