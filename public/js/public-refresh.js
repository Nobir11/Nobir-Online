(function(){
'use strict';
let baseline,checking=false,edited=false,queued=false;
document.addEventListener('input',e=>{if(e.target.closest('form'))edited=true;});
async function check(){
 if(!window.sb||document.hidden||checking||queued)return;checking=true;
 try{const r=await sb.from('nv_site_settings').select('value').eq('key','public_revision').maybeSingle();if(r.error)return;const revision=r.data?.value?.revision;if(!revision)return;if(!baseline){baseline=revision;return;}if(baseline===revision)return;queued=true;
  const refresh=async()=>{if('caches'in window){const names=await caches.keys();await Promise.all(names.filter(n=>n.startsWith('nh-public-')).map(n=>caches.delete(n)));}const url=new URL(location.href);url.searchParams.set('nhrev',revision);location.replace(url.href);};
  if(!edited&&!document.body.classList.contains('modal-open'))await refresh();
  else{const banner=document.createElement('div');banner.setAttribute('role','status');banner.style.cssText='position:fixed;bottom:20px;left:20px;right:20px;z-index:9000;background:#111;color:#fff;padding:16px 20px;border-radius:12px;display:flex;align-items:center;justify-content:space-between;gap:16px;font:16px sans-serif';const text=document.createElement('span');text.textContent='Updated content is available. Your current form has been kept.';const button=document.createElement('button');button.textContent='Refresh now';button.style.cssText='background:#fff;color:#111;border:0;border-radius:8px;padding:12px;cursor:pointer';button.onclick=refresh;banner.append(text,button);document.body.append(banner);}
 }catch(e){/* A missing migration or temporary network failure does not block the site. */}finally{checking=false;}
}
check();setInterval(check,60000);document.addEventListener('visibilitychange',check);
})();
