const ORIGIN='https://arrowsolutions-eg.com';
const DESTINATION='info@arrowsolutions-eg.com';
const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const social=[['Facebook','f'],['Instagram','◎'],['X','X'],['LinkedIn','in']];
const copy={
 en:{lang:'en',dir:'ltr',slogan:'Together we can',office:'Heliopolis, Cairo, Egypt',social:'Social profiles · links coming soon',rights:'All rights reserved.',privacy:'Privacy notice',website:'Visit the website',received:'We received your enquiry',thanks:'Thanks for reaching out to Arrow Solutions. Your enquiry is with our team. We’ll review it and reply to this email address.',contact:'If you need to add anything, just reply to this email.',subject:'We received your Arrow Solutions enquiry'},
 ar:{lang:'ar',dir:'rtl',slogan:'معًا نستطيع',office:'مصر الجديدة، القاهرة، مصر',social:'حسابات التواصل الاجتماعي · الروابط قريبًا',rights:'جميع الحقوق محفوظة.',privacy:'إشعار الخصوصية',website:'زيارة الموقع',received:'استلمنا استفسارك',thanks:'شكرًا لتواصلك مع Arrow Solutions. وصل استفسارك إلى فريقنا وسنراجعه ونردّ على عنوان البريد الإلكتروني هذا.',contact:'إذا أردت إضافة أي تفاصيل، يمكنك الردّ على هذه الرسالة.',subject:'استلمنا استفسارك لدى Arrow Solutions'}
};
function layout(title,preheader,body,language='en'){
 const l=copy[language];
 const base=ORIGIN+(language==='ar'?'/ar':'');
 const icons=social.map(([name,mark])=>'<td style="padding:5px 3px 0"><span role="img" aria-label="'+esc(name)+'" title="'+esc(name)+'" style="display:inline-block;width:31px;line-height:31px;text-align:center;border-radius:50%;border:1px solid #68598a;color:#eadfff;font-family:Arial,sans-serif;font-size:15px;font-weight:bold">'+mark+'</span></td>').join('');
 return '<!doctype html><html lang="'+l.lang+'" dir="'+l.dir+'"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title></head>'+
 '<body style="margin:0;padding:0;background:#f4f0fc;color:#141025;font-family:Arial,sans-serif"><div style="display:none;max-height:0;overflow:hidden;mso-hide:all">'+esc(preheader)+'</div>'+
 '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#f4f0fc"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#ffffff;border:1px solid #ded7ed;border-radius:14px;overflow:hidden">'+
 '<tr><td bgcolor="#141025" style="padding:0"><img src="'+ORIGIN+'/assets/arrow-email-banner.jpg" width="618" height="229" alt="Arrow Solutions — '+esc(l.slogan)+'" style="display:block;width:100%;max-width:618px;height:auto;border:0;color:#ffffff;font-size:19px"></td></tr>'+
 '<tr><td bgcolor="#141025" style="background:#141025;padding:15px 26px 20px;color:#ffffff;border-top:1px solid #493664">'+
 '<p style="margin:0;color:#beaaff;font-size:12px;font-weight:bold;letter-spacing:1px">'+(language==='ar'?'رسائل الموقع':'WEBSITE CORRESPONDENCE')+'</p>'+
 '<h1 style="color:#ffffff;font-size:26px;line-height:1.16;margin:6px 0 0">'+esc(title)+'</h1></td></tr>'+
 '<tr><td style="padding:24px 26px;background:#ffffff">'+body+'</td></tr>'+
 '<tr><td bgcolor="#211733" style="padding:22px 26px;color:#eae3ff"><strong style="color:#ffffff;font-size:15px">Arrow Solutions</strong><p style="margin:6px 0;color:#d4c8ee;font-size:13px;line-height:1.5">'+l.office+'</p>'+
 '<p style="margin:10px 0;color:#d4c8ee;font-size:12px"><a href="'+base+'/" style="color:#e7daff">'+l.website+'</a>&nbsp; · &nbsp;<a href="'+base+'/privacy/" style="color:#e7daff">'+l.privacy+'</a>&nbsp; · &nbsp;<a href="mailto:'+DESTINATION+'" style="color:#e7daff">'+DESTINATION+'</a></p>'+
 '<p style="margin:12px 0 0;font-size:11px;color:#d4c8ee">'+l.social+'</p><table role="presentation" cellspacing="0" cellpadding="0" dir="ltr"><tr>'+icons+'</tr></table>'+
 '<p style="margin:14px 0 0;color:#d4c8ee;font-size:11px">© '+new Date().getUTCFullYear()+' Arrow Solutions. '+l.rights+'</p></td></tr></table></td></tr></table></body></html>';
}

const FROM='Arrow Solutions <enquiries@arrowsolutions-eg.com>';
const PRODUCT='https://hr.arrowsolutions-eg.com';
const spacing='style="margin:0 0 14px;line-height:1.6"';
export function demoEmails(r){
 const rows=[['Contact',r.name],['Work email',r.email],['Organisation',r.company],['Team size',r.headcount],['Country',r.country],['Website',r.company_website],['Phone',r.phone],['Preferred time',r.preferred_date+' '+r.preferred_time+' ('+r.timezone+')'],['Reference',r.id]].filter(([,v])=>v);
 const title='New Arrow HR demo request';
 const intro='This request came from the Arrow HR website. The suggested time is not booked. Reply directly to contact the requester.';
 const table=rows.map(([k,v])=>'<tr><th scope="row" style="text-align:left;padding:8px;color:#625c73">'+esc(k)+'</th><td style="padding:8px;overflow-wrap:anywhere">'+esc(v)+'</td></tr>').join('');
 const team={from:FROM,to:[DESTINATION],reply_to:r.email,subject:title,html:layout(title,intro,'<p '+spacing+'>'+intro+'</p><table width="100%" cellspacing="0" cellpadding="0" style="background:#f9f7ff">'+table+'</table>'),text:[title,intro,...rows.map(([k,v])=>k+': '+v),PRODUCT].join('\n')};
 const lang=r.locale==='ar'?'ar':'en',l=copy[lang];
 const c=lang==='ar'?{
  title:'استلمنا طلب العرض التوضيحي لـ Arrow HR',
  body:'شكرًا لاهتمامك بـ Arrow HR. وصل طلبك إلى فريقنا وسنتواصل معك لترتيب الموعد. لم يُحجز موعد بعد.',
  ref:'رقم الطلب',site:'زيارة Arrow HR'
 }:{
  title:'We received your Arrow HR demo request',
  body:'Thanks for your interest in Arrow HR. Our team will be in touch to arrange a time. This email does not confirm a booking.',
  ref:'Request reference',site:'Visit Arrow HR'
 };
 const letter='<p '+spacing+'>'+esc(c.body)+'</p><p '+spacing+'>'+esc(c.ref)+': <bdi>'+esc(r.id)+'</bdi></p><p '+spacing+'>'+esc(l.contact)+'</p><p><a href="'+PRODUCT+(lang==='ar'?'/ar/':'/')+'" style="color:#5940aa">'+esc(c.site)+'</a></p>';
 const customer={from:FROM,to:[r.email],reply_to:DESTINATION,subject:c.title,html:layout(c.title,c.body,letter,lang),text:[c.title,c.body,c.ref+': '+r.id,l.contact,PRODUCT].join('\n')};
 return [team,customer];
}
export function resendDemoMailer(key,{fetcher=fetch}={}){
 if(typeof key!=='string'||!/^re_[A-Za-z0-9_-]{10,}$/.test(key))return undefined;
 return async (row,channel)=>{
  const messages=demoEmails(row);
  const response=await fetcher('https://api.resend.com/emails',{
   method:'POST',redirect:'manual',signal:AbortSignal.timeout(5000),
   headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'arrow-hr-demo/v1/'+row.id+'/'+channel},
   body:JSON.stringify(messages[channel==='team'?0:1])
  });
  if(!response.ok){
   const error=new Error('Mail provider did not accept the message.');
   error.permanent=response.status>=300&&response.status<500&&![408,409,429].includes(response.status);
   throw error;
  }
  const result=await response.json();
  if(!result||typeof result.id!=='string'||!result.id)throw Error('Mail provider did not return an accepted ID.');
  return result.id;
 };
}
