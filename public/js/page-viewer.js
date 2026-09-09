(async function(){
 'use strict';const root=document.getElementById('pageRoot');
 function fail(message){root.innerHTML='';const box=document.createElement('div');box.className='page-state';const h=document.createElement('h1');h.textContent=message;const a=document.createElement('a');a.href='/';a.textContent='Back to Nobir Hossen';box.append(h,a);root.append(box);document.title=message+' | Nobir Hossen';}
 const slug=new URLSearchParams(location.search).get('slug')||location.pathname.split('/').filter(Boolean)[1];if(!slug||!window.sb)return fail('Page not found');
 try{const r=await sb.from('landing_pages').select('title,description,kind,html,base_url,file_url,status,published_at').eq('slug',slug).eq('status','published').maybeSingle();if(r.error)throw r.error;const p=r.data;if(!p||(p.published_at&&new Date(p.published_at)>new Date()))return fail('Page not found');
 document.title=p.title+' | Nobir Hossen';const canonical=document.createElement('link');canonical.rel='canonical';canonical.href='https://nobirstrategy.online/p/'+encodeURIComponent(slug);document.head.append(canonical);const schema=document.createElement('script');schema.type='application/ld+json';schema.textContent=JSON.stringify({'@context':'https://schema.org','@type':'WebPage',name:p.title,description:p.description||p.title,url:canonical.href});document.head.append(schema);document.querySelector('meta[name=description]').content=p.description||p.title;document.getElementById('pageRobots').content='index,follow';root.innerHTML='';
 const frame=document.createElement('iframe');frame.className='page-frame';frame.title=p.title;frame.referrerPolicy='strict-origin-when-cross-origin';
 if(p.kind==='pdf'){
  const url=new URL(p.file_url);if(url.protocol!=='https:')throw Error('Invalid document URL');
  const head=document.createElement('header');head.className='pdf-head';const title=document.createElement('h1');title.textContent=p.title;const open=document.createElement('a');open.href=url.href;open.target='_blank';open.rel='noopener';open.textContent='Open PDF';head.append(title,open);root.append(head);
  const hint=document.createElement('p');hint.className='pdf-hint';hint.textContent='If the document does not appear on your phone, tap Open PDF.';root.append(hint);frame.classList.add('pdf-frame');frame.src=url.href;
 }else{
  const base=new URL(p.base_url);if(base.protocol!=='https:')throw Error('Invalid page asset URL');
  frame.setAttribute('sandbox','allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads');
  const doc=new DOMParser().parseFromString(p.html,'text/html');doc.querySelectorAll('base').forEach(n=>n.remove());const b=doc.createElement('base');b.href=base.href;doc.head.prepend(b);
  const bridge=doc.createElement('script');bridge.textContent="document.addEventListener('click',function(e){var a=e.target.closest('a[href]');if(!a)return;var h=a.getAttribute('href');if(h&&h.charAt(0)==='#'){e.preventDefault();var t=document.getElementById(decodeURIComponent(h.slice(1)));if(t)t.scrollIntoView({behavior:'smooth'});}});";doc.body.append(bridge);
  frame.srcdoc='<!doctype html>\n'+doc.documentElement.outerHTML;
 }
 const summary=document.createElement('section');summary.className='landing-summary';const heading=document.createElement('h1');heading.textContent=p.title;const description=document.createElement('p');description.textContent=p.description||'';summary.append(heading,description);if(p.kind==='html')root.append(summary);root.append(frame);
 }catch(e){console.error('Page unavailable:',e.message);fail('Page could not load');}
})();
