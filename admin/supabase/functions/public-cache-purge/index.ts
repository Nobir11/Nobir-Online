// Optional server-only Netlify CDN purge. No management token reaches the browser.
const headersFor=(origin:string)=>({'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Content-Type':'application/json','Cache-Control':'no-store'});
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get('origin')||'';
 const allowed=(Deno.env.get('ADMIN_ORIGINS')||'').split(',').map(x=>x.trim()).filter(Boolean);
 if(!allowed.includes(origin))return new Response('Origin not allowed',{status:403});
 const headers=headersFor(origin);const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply({error:'Method not allowed'},405);
 const authorization=req.headers.get('authorization')||'';
 if(!/^Bearer .+/.test(authorization))return reply({error:'Sign in required'},401);
 const base=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_ANON_KEY');
 if(!base||!key)return reply({error:'Server configuration missing'},503);
 try{
  const admin=await fetch(base+'/rest/v1/rpc/nh_admin',{method:'POST',headers:{Authorization:authorization,apikey:key,'Content-Type':'application/json'},body:'{}'});
  if(!admin.ok||await admin.json()!==true)return reply({error:'Admin access required'},403);
  const token=Deno.env.get('NETLIFY_PURGE_TOKEN'),site=Deno.env.get('NETLIFY_PUBLIC_SITE_ID');
  if(!token||!site)return reply({error:'CDN purge is not configured'},503);
  const res=await fetch('https://api.netlify.com/api/v1/purge',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({site_id:site}),signal:AbortSignal.timeout(15000)});
  if(!res.ok)return reply({error:'Netlify rejected the purge request',status:res.status},502);
  return reply({ok:true});
 }catch(e){return reply({error:'Purge service is temporarily unavailable'},502);}
});
