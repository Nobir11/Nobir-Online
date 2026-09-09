// Deploy as admin-invite. Secrets stay on the server; never put a service key in a browser file.
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get('origin')||'';const allowed=(Deno.env.get('ADMIN_ORIGINS')||'').split(',').map(x=>x.trim()).filter(Boolean);
 const headers={'Content-Type':'application/json','Vary':'Origin','Access-Control-Allow-Origin':allowed.includes(origin)?origin:'null','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
 const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers});
 if(!allowed.includes(origin))return reply(403,{error:'Admin origin is not configured in ADMIN_ORIGINS.'});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});if(req.method!=='POST')return reply(405,{error:'POST required.'});
 const base=Deno.env.get('SUPABASE_URL')||'',key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',auth=req.headers.get('authorization')||'';
 try{
  if(!/^Bearer\s+\S+$/i.test(auth))return reply(401,{error:'Please sign in again before sending an invitation.'});
  const verify=await fetch(base+'/auth/v1/user',{headers:{apikey:key,Authorization:auth}});if(!verify.ok)return reply(401,{error:'Your session has expired. Please sign in again.'});
  const guard=await fetch(base+'/rest/v1/rpc/nh_admin',{method:'POST',headers:{apikey:key,Authorization:auth,'Content-Type':'application/json'},body:'{}'});if(!guard.ok||await guard.json()!==true)return reply(403,{error:'Only an administrator can invite users.'});
  if(Number(req.headers.get('content-length')||0)>4096)return reply(413,{error:'Invitation is too large.'});const text=await req.text();if(text.length>4096)return reply(413,{error:'Invitation is too large.'});const input=JSON.parse(text);
  const email=String(input.email||'').trim().toLowerCase(),name=String(input.full_name||'').trim().slice(0,120),role=input.role||'student';
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return reply(400,{error:'Enter a valid email address.'});if(!['student','member','editor','admin'].includes(role))return reply(400,{error:'Choose a valid role.'});
  const site=Deno.env.get(role==='admin'?'ADMIN_SITE_URL':'PUBLIC_SITE_URL');if(!site||new URL(site).protocol!=='https:')return reply(500,{error:'Configure HTTPS ADMIN_SITE_URL and PUBLIC_SITE_URL secrets first.'});
  const redirect=new URL(role==='admin'?'/accept-invite.html':'/account.html?mode=activate',site).href;
  const response=await fetch(base+'/auth/v1/invite?redirect_to='+encodeURIComponent(redirect),{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({email,data:{full_name:name}})});const result=await response.json();
  if(!response.ok){const code=result.error_code||result.code||'';let message=result.msg||result.message||result.error_description||'Invitation could not be sent.';if(/smtp|email.*send|unexpected_failure/i.test(code+' '+message))message='Email delivery failed. Check Supabase Auth SMTP credentials, sender verification and email logs.';if(response.status===429)message='Email sending limit reached. Try later or configure your SMTP provider.';return reply(response.status>=500?502:response.status,{error:message,code});}
  const id=result.id||result.user?.id;if(!id)return reply(502,{error:'Auth returned no user ID. Check the Supabase Auth logs before retrying.'});
  const profile=await fetch(base+'/rest/v1/rpc/nh_finish_invitation',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates'},body:JSON.stringify({p_user:id,p_name:name,p_role:role,p_email:email})});
  if(!profile.ok)return reply(409,{error:'The invitation email was sent, but the profile role could not be saved. Open Users and correct this account before re-sending.',user_id:id});
  return reply(200,{ok:true,user_id:id});
 }catch{return reply(500,{error:'Invitation could not complete. Check the function configuration and Supabase Auth logs.'});}
});
