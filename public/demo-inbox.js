const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text??''});
const $=id=>document.getElementById(id);
let token='',next=null,revision=0;
function lock(){
 revision++;token='';next=null;$('key').value='';$('requests').replaceChildren();
 $('inbox').hidden=true;$('unlock').hidden=false;$('info').textContent='Inbox locked.';$('key').focus();
}
async function request(path='',method='GET'){
 const result=await fetch('/api/demo-requests'+path,{method,headers:{authorization:'Bearer '+token},cache:'no-store'});
 if(!result.ok)throw new Error(result.status===404?'Inbox locked or request not found.':'Could not complete that action.');
 return result.status===204?null:result.json();
}
function card(row){
 const article=el('article');article.className='plan';
 article.append(el('h2',row.company),el('p',row.name+' · '+row.country+' · '+row.headcount+' people'),
  el('p','Preferred: '+row.preferred_date+' '+row.preferred_time+' ('+row.timezone+')'),
  el('p',row.handled?'Contacted':'Awaiting contact'));
 const mail=el('a',row.email);mail.href='mailto:'+encodeURIComponent(row.email)+'?subject='+encodeURIComponent('Your Arrow HR demo request');article.append(mail);
 const mailLabel={pending:'Queued',accepted:'Accepted by mail provider',failed:'Not sent'};
 if(row.mail?.length)article.append(el('p',row.mail.map(entry=>(entry.channel==='team'?'Team':'Customer')+': '+(mailLabel[entry.status]||'Unknown')).join(' · ')));
 if(row.phone)article.append(el('p',row.phone));
 if(row.company_website)article.append(el('p',row.company_website));
 const mark=el('button','Mark contacted');mark.type='button';mark.disabled=!!row.handled;
 const remove=el('button','Delete request');remove.type='button';
 mark.addEventListener('click',async()=>{mark.disabled=true;try{await request('/'+row.id,'PATCH');await refresh();}catch(e){$('info').textContent=e.message;mark.disabled=false;}});
 remove.addEventListener('click',async()=>{
  if(!confirm('Permanently delete this demo request?'))return;
  remove.disabled=true;try{await request('/'+row.id,'DELETE');await refresh();}catch(e){$('info').textContent=e.message;remove.disabled=false;}
 });
 article.append(el('p'),mark,remove);return article;
}
async function refresh(cursor=null){
 const turn=++revision;
 try{
  const data=await request(cursor?'?before='+encodeURIComponent(cursor):'');
  if(turn!==revision||!token)return;
  if(!cursor)$('requests').replaceChildren();
  $('requests').append(...data.requests.map(card));next=data.next;$('more').hidden=!next;
  $('inbox').hidden=false;$('unlock').hidden=true;
  $('info').textContent=data.requests.length?'Requests loaded.':'No demo requests.';
 }catch(e){if(turn===revision)$('info').textContent=e.message;}
}
$('unlock').addEventListener('submit',async event=>{event.preventDefault();token=$('key').value;$('key').value='';await refresh();});
$('lock').addEventListener('click',lock);
$('reload').addEventListener('click',()=>refresh());
$('more').addEventListener('click',()=>{if(next)refresh(next);});
window.addEventListener('pagehide',()=>{token='';$('requests').replaceChildren();});
