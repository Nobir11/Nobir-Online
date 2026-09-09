// Deploy once to Supabase as "site-visit" with JWT verification OFF.
// This public, consent-only collector does not require or accept an admin token.
// Service credentials remain in Supabase server secrets, never in a ZIP frontend.
const origins=(Deno.env.get('ALLOWED_ORIGINS')||'https://nobirstrategy.online,https://www.nobirstrategy.online').split(',').map(x=>x.trim());
Deno.serve(async (req:Request)=>{
 const origin=req.headers.get('origin')||'';
 const headers={'Access-Control-Allow-Origin':origins.includes(origin)?origin:'null','Access-Control-Allow-Headers':'content-type,apikey','Access-Control-Allow-Methods':'POST,OPTIONS','Vary':'Origin','Cache-Control':'no-store'};
 if(!origins.includes(origin))return new Response('Origin not allowed',{status:403,headers});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return new Response('Method not allowed',{status:405,headers});
 if(Number(req.headers.get('content-length')||0)>1024)return new Response('Too large',{status:413,headers});
 try{
  const text=await req.text();if(text.length>1024)return new Response('Too large',{status:413,headers});
  const body=JSON.parse(text);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.visitor||'')||typeof body.path!=='string'||!body.path.startsWith('/')||body.path.length>240)return new Response('Invalid visit',{status:400,headers});
  let country='Unknown',region='Unknown';
  // The gateway supplies client-IP headers. Do not log or persist them.
  const ip=(req.headers.get('x-forwarded-for')||'').split(',')[0].trim();
  const token=Deno.env.get('IPINFO_TOKEN');
  if(token&&ip&&/^[0-9a-f:.]+$/i.test(ip)){
   try{const r=await fetch('https://api.ipinfo.io/lookup/'+encodeURIComponent(ip)+'?token='+encodeURIComponent(token),{signal:AbortSignal.timeout(1800)});if(r.ok){const g=await r.json();const geo=g.geo||g;if(typeof geo.country_code==='string')country=geo.country_code;else if(typeof geo.country==='string')country=geo.country;if(typeof geo.region==='string')region=geo.region;}}catch(e){/* Unknown is intentional; never invent a location. */}
  }
  const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');if(!url||!key)return new Response('Collector setup incomplete',{status:503,headers});
  const r=await fetch(url+'/rest/v1/rpc/nv_record_located_visit',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({p_visitor:body.visitor,p_path:body.path.split('?')[0],p_country:country,p_region:region})});
  if(!r.ok)return new Response('Could not record visit',{status:503,headers});
  return new Response(null,{status:204,headers});
 }catch(e){return new Response('Invalid request',{status:400,headers});}
});
