const CTIP_ENGINEERING_API='https://ctip-bot.onrender.com/api/engineering';
let engineeringActiveOrder=null;
function engineeringEsc(v){return window.escapeHtml(String(v==null?'':v));}
async function engineeringApi(path='',options={}){
 const headers={...(options.headers||{})};
 const {data:{session}}=await _supabase.auth.getSession();
 if(session?.access_token)headers.Authorization='Bearer '+session.access_token;
 if(options.body&&!(options.body instanceof FormData)&&!headers['Content-Type'])headers['Content-Type']='application/json';
 const res=await fetch(CTIP_ENGINEERING_API+path,{...options,headers,cache:'no-store',credentials:'omit'});
 const raw=await res.text();let data=null;try{data=raw?JSON.parse(raw):null}catch(_){}
 if(!res.ok)throw Error(data?.message||data?.error||raw||'CTIP Engineering is temporarily unavailable.');
 return data;
}
async function loadEngineering(){
 const servicesBox=document.getElementById('engineering-services-container');
 const ordersBox=document.getElementById('engineering-orders-container');
 if(!servicesBox||!ordersBox)return;
 mountCategories(document.getElementById('legacy-service'),'service');
 const form=document.getElementById('engineering-service-form');
 const {data:{session}}=await _supabase.auth.getSession();
 if(form&&session?.access_token)void serviceManager(form,engineeringApi);
 if(form&&!form.dataset.bound){form.dataset.bound='1';form.addEventListener('submit',saveEngineeringService);}
 servicesBox.innerHTML='<p class="empty-state">' + ctipText('LOADING ENGINEERS…') + '</p>';
 ordersBox.innerHTML='<p class="empty-state">' + ctipText('SIGN IN AND LINK YOUR CTIP ACCOUNT TO VIEW ORDERS.') + '</p>';
 try{
  void mountMarket(servicesBox,'services',q=>engineeringApi('/services?'+q),s=>'<article class="track-card"><div class="request-meta"><small>'+engineeringEsc(s.engineer?.ctip_id||ctipText('CTIP MEMBER'))+'</small><small>'+engineeringEsc(s.pricing_mode.toUpperCase())+'</small></div><h3>'+engineeringEsc(s.engineer?.name||'CTIP Engineer')+'</h3><h4>'+engineeringEsc(s.service_type.replaceAll('_',' ').toUpperCase())+'</h4><p>'+engineeringEsc(s.description||'No description provided.')+'</p><p class="form-hint">'+(s.fixed_price!=null?'$'+engineeringEsc(s.fixed_price)+' USD':ctipText('Custom quote'))+'</p><button class="btn btn-fill" data-eng-order="'+engineeringEsc(s.id)+'">' + ctipText('REQUEST SERVICE') + '</button></article>', (card,s)=>{
    card.querySelector('[data-eng-order]').onclick=()=>openEngineeringOrder(s.id);
  });
 }catch(e){servicesBox.innerHTML='<p class="empty-state">'+engineeringEsc(e.message)+'</p>';}
 if(!session?.access_token)return;
 try{
  const orders=await engineeringApi('/orders');
  ordersBox.innerHTML=orders.map(o=>'<article class="track-card"><div class="request-meta"><small>'+engineeringEsc(o.is_artist?'ARTIST ORDER':'ENGINEER ORDER')+'</small><small>'+engineeringEsc(o.status.toUpperCase())+'</small></div><h3>'+engineeringEsc(o.service_type.replaceAll('_',' ').toUpperCase())+'</h3><p>'+engineeringEsc(o.brief)+'</p><p class="form-hint">'+(o.proposed_price!=null?'$'+engineeringEsc(o.proposed_price)+' '+engineeringEsc(o.currency||'USD'):'QUOTE PENDING')+'</p><button class="btn btn-outline" data-eng-manage="'+engineeringEsc(o.id)+'">' + ctipText('MANAGE ORDER') + '</button></article>').join('')||'<p class="empty-state">' + ctipText('NO ENGINEERING ORDERS YET.') + '</p>';
  orders.forEach((o,i)=>{if(o.is_artist&&o.service_id)marketReview(ordersBox.children[i],'service','engineering',o);});
  ordersBox.querySelectorAll('[data-eng-manage]').forEach(b=>b.addEventListener('click',()=>openEngineeringOrderDetails(b.dataset.engManage)));
 }catch(e){ordersBox.innerHTML='<p class="empty-state">'+engineeringEsc(e.message)+'</p>';}

}
async function saveEngineeringService(e){
 e.preventDefault();const form=e.currentTarget;if(!form.reportValidity())return;
 const b=form.querySelector('button[type="submit"]');b.disabled=true;b.textContent=ctipText('SAVING…');
 const d=Object.fromEntries(new FormData(form).entries());
 try{await engineeringApi('/services',{method:'POST',body:JSON.stringify({...d,is_active:d.is_active!=='false',fixed_price:d.pricing_mode==='quote'?null:d.fixed_price})});alert('Engineering service saved.');await loadEngineering();}
 catch(x){alert(x.message);}finally{b.disabled=false;b.textContent=ctipText('PUBLISH / UPDATE SERVICE');}
}
async function openEngineeringOrder(serviceId){
 const {data:{session}}=await _supabase.auth.getSession();
 if(!session?.access_token){openModal('login');return;}
 const modal=document.getElementById('engineering-order-modal');const form=document.getElementById('engineering-order-form');
 if(!modal||!form)return;form.reset();form.elements.service_id.value=serviceId;modal.style.display='flex';
}
function closeEngineeringOrder(){const m=document.getElementById('engineering-order-modal');if(m)m.style.display='none';}
document.addEventListener('DOMContentLoaded',()=>{
 const form=document.getElementById('engineering-order-form');
 if(form)form.addEventListener('submit',async e=>{
  e.preventDefault();if(!form.reportValidity())return;const b=form.querySelector('button[type="submit"]');b.disabled=true;b.textContent='SENDING…';
  try{const fd=new FormData(form);await engineeringApi('/orders',{method:'POST',body:fd});closeEngineeringOrder();alert('Engineering order sent.');await loadEngineering();}
  catch(x){alert(x.message);}finally{b.disabled=false;b.textContent=ctipText('SEND ORDER');}
 });
});
async function engineeringAction(id,action,body,host=null,back=loadEngineering){
 await engineeringApi('/orders/'+encodeURIComponent(id)+'/'+action,{method:'POST',body:body?JSON.stringify(body):undefined});
 await openEngineeringOrderDetails(id,host,back);
}
async function engineeringDownloadFile(id,kind,filename){
 const button=document.getElementById(kind==='source'?'eng-source-btn':'eng-delivery-download-btn');
 const original=button?.textContent;
 if(button){button.disabled=true;button.textContent='DOWNLOADING…';}
 try{
  const {data:{session}}=await _supabase.auth.getSession();
  if(!session?.access_token)throw Error('Sign in to your Website account to download this file.');
  const response=await fetch(CTIP_ENGINEERING_API+'/orders/'+encodeURIComponent(id)+'/files/'+kind,{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store',credentials:'omit'});
  if(!response.ok){const raw=await response.text();let data=null;try{data=raw?JSON.parse(raw):null}catch(_){}throw Error(data?.message||data?.error||raw||'Could not download the Engineering file.');}
  const blob=await response.blob();
  if(!blob.size)throw Error('The downloaded file is empty.');
  const url=URL.createObjectURL(blob);const link=document.createElement('a');
  link.href=url;link.download=filename||('ctip-'+kind+'-'+id);link.style.display='none';
  document.body.appendChild(link);link.click();link.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),60000);
  if(button)button.textContent='DOWNLOADED';
 }catch(e){if(button)button.textContent=original||'DOWNLOAD FILE';throw e;}
 finally{if(button)button.disabled=false;}
}
async function openEngineeringOrderDetails(id,host=null,back=loadEngineering){
 try{
  const orders=await engineeringApi(host?'/orders?view=engineer':'/orders');const o=orders.find(x=>x.id===id);if(!o)throw Error('Order not found.');
  const isEngineer=o.is_engineer===true;
  const actions=[];
  if(isEngineer&&o.status==='pending'){actions.push('<button class="btn btn-outline" id="eng-quote-btn">SEND / UPDATE QUOTE</button>','<button class="btn btn-outline" id="eng-decline-btn">DECLINE</button>');}
  if(isEngineer&&['accepted','in_progress'].includes(o.status)){actions.push('<button class="btn btn-outline" id="eng-start-btn">START / CONTINUE</button>','<label class="btn btn-outline">DELIVER FILE <input id="eng-delivery-file" type="file" accept="audio/*,.wav,.mp3,.flac" hidden></label>');}
  if(!isEngineer&&o.status==='pending'&&o.proposed_price!=null)actions.push('<button class="btn btn-fill" id="eng-pay-btn">PAY & ACCEPT QUOTE</button>');
  if(!isEngineer&&o.status==='review')actions.push('<button class="btn btn-fill" id="eng-approve-btn">APPROVE DELIVERY</button>');
  if(isEngineer&&o.source_file_name)actions.push('<button class="btn btn-outline" id="eng-source-btn">DOWNLOAD SOURCE FILE</button>','<button class="btn btn-outline" id="eng-source-telegram-btn">SEND SOURCE TO TELEGRAM</button>');
  if(!isEngineer&&o.delivery_file_name)actions.push('<button class="btn btn-outline" id="eng-delivery-download-btn">DOWNLOAD DELIVERY FILE</button>','<button class="btn btn-outline" id="eng-delivery-telegram-btn">SEND DELIVERY TO TELEGRAM</button>');
  const details='<section class="track-card"><div class="request-meta"><small>ORDER '+engineeringEsc(o.id)+'</small><small>'+engineeringEsc(o.status.toUpperCase())+'</small></div><h2>'+engineeringEsc(o.service_type.replaceAll('_',' ').toUpperCase())+'</h2><p>'+engineeringEsc(o.brief)+'</p><p class="form-hint">Quote: '+(o.proposed_price!=null?'$'+engineeringEsc(o.proposed_price)+' '+engineeringEsc(o.currency||'USD'):'Not set')+'</p><p class="form-hint">Reference: '+engineeringEsc(o.reference_url||'Not provided')+'</p><p class="form-hint">Source: '+engineeringEsc(o.source_file_name||'Not attached')+'</p><p class="form-hint">Delivery: '+engineeringEsc(o.delivery_file_name||'Not delivered')+'</p><div class="track-actions">'+actions.join('')+'</div><button class="btn btn-outline" id="eng-back-btn">' + ctipText('BACK TO ENGINEERING') + '</button></section>';
  const act=(order,op,data)=>engineeringAction(order,op,data,host,back);
  const page=host||document.getElementById('engineering-orders-container');
  if(!page?.isConnected)return;
  page.innerHTML=details;
  page.querySelector('#eng-quote-btn')?.addEventListener('click',()=>{const price=prompt('Enter your quote in USD:');if(price)act(id,'quote',{price}).catch(e=>alert(e.message));});
  page.querySelector('#eng-decline-btn')?.addEventListener('click',()=>act(id,'status',{status:'declined'}).catch(e=>alert(e.message)));
  page.querySelector('#eng-start-btn')?.addEventListener('click',()=>act(id,'status',{status:'in_progress'}).catch(e=>alert(e.message)));
  page.querySelector('#eng-pay-btn')?.addEventListener('click',()=>act(id,'pay').then(()=>alert('Quote paid from CTIP Balance.')).catch(e=>alert(e.message)));
  page.querySelector('#eng-approve-btn')?.addEventListener('click',()=>act(id,'approve').then(()=>alert('Delivery approved and escrow released.')).catch(e=>alert(e.message)));
  page.querySelector('#eng-delivery-file')?.addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;const fd=new FormData();fd.append('file',file);try{await engineeringApi('/orders/'+encodeURIComponent(id)+'/delivery',{method:'POST',body:fd});alert('Delivery sent for review.');await openEngineeringOrderDetails(id,host,back);}catch(x){alert(x.message);}});
  page.querySelector('#eng-source-btn')?.addEventListener('click',()=>engineeringDownloadFile(id,'source',o.source_file_name).catch(e=>alert(e.message)));
  page.querySelector('#eng-delivery-download-btn')?.addEventListener('click',()=>engineeringDownloadFile(id,'delivery',o.delivery_file_name).catch(e=>alert(e.message)));
  page.querySelector('#eng-source-telegram-btn')?.addEventListener('click',()=>engineeringSendToTelegram(id,'source').catch(e=>alert(e.message)));
  page.querySelector('#eng-delivery-telegram-btn')?.addEventListener('click',()=>engineeringSendToTelegram(id,'delivery').catch(e=>alert(e.message)));
  page.querySelector('#eng-back-btn')?.addEventListener('click',back);
 }catch(e){alert(e.message);}
}
async function engineeringSendToTelegram(id,kind){
 const button=document.getElementById(kind==='source'?'eng-source-telegram-btn':'eng-delivery-telegram-btn');
 if(button){button.disabled=true;button.textContent='SENDING TO TELEGRAM…';}
 try{
  await engineeringApi('/orders/'+encodeURIComponent(id)+'/files/'+kind+'/send',{method:'POST'});
  if(button)button.textContent='SENT TO TELEGRAM';
  const link=document.createElement('a');link.href='https://t.me/CTIPtm_bot';link.target='_blank';link.rel='noopener noreferrer';link.textContent='OPEN @CTIPtm_bot TO GET YOUR FILE';link.className='form-hint';link.style.display='inline-block';link.style.marginTop='10px';
  button?.insertAdjacentElement('afterend',link);
 }catch(e){if(button){button.disabled=false;button.textContent=kind==='source'?'SEND SOURCE TO TELEGRAM':'SEND DELIVERY TO TELEGRAM';}throw e;}
}
window.loadEngineering=loadEngineering;window.closeEngineeringOrder=closeEngineeringOrder;
