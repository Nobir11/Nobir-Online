/*
=====================================================================
  NOBIR HOSSEN PLATFORM | ADMIN CORE (Phase 2 shared engine)
  Auth guard · sidebar · toasts · drawer forms · Supabase CRUD · uploads.
  Every admin page loads this after js/supabase.js + js/auth.js.
  Exposes window.AC.
=====================================================================
*/
(function () {
  'use strict';
  var sb = window.sb;

  /* ---------- tiny utils ---------- */
  function esc(s){ return (s==null?'':String(s)).replace(/[&<>"']/g,function(c){return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c];}); }
  function slugify(s){ return (s||'').toString().toLowerCase().trim().replace(/[^a-z0-9\s-]/g,'').replace(/\s+/g,'-').replace(/-+/g,'-').replace(/^-|-$/g,''); }
  function fmtDate(d){ if(!d) return '-'; try{ return new Date(d).toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'}); }catch(e){ return '-'; } }
  function fmtDateTime(d){ if(!d) return '-'; try{ return new Date(d).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}); }catch(e){ return '-'; } }
  function debounce(fn,ms){ var t; return function(){ var a=arguments,c=this; clearTimeout(t); t=setTimeout(function(){fn.apply(c,a);},ms||300); }; }
  function icons(){ if(window.lucide) lucide.createIcons(); }

  /* ---------- toast ---------- */
  function toast(msg, kind){
    var wrap = document.getElementById('ac-toasts');
    if(!wrap){ wrap=document.createElement('div'); wrap.id='ac-toasts'; document.body.appendChild(wrap); }
    var t=document.createElement('div'); t.className='ac-toast '+(kind||'ok'); t.textContent=msg;
    wrap.appendChild(t);
    setTimeout(function(){ t.classList.add('show'); },10);
    setTimeout(function(){ t.classList.remove('show'); setTimeout(function(){ t.remove(); },300); }, 3200);
  }

  /* ---------- confirm ---------- */
  function confirmBox(message){
    return new Promise(function(resolve){
      var ov=document.createElement('div'); ov.className='ac-modal open';
      ov.innerHTML='<div class="ac-modal-card"><h3>Are you sure?</h3><p>'+esc(message)+'</p>'+
        '<div class="ac-modal-actions"><button class="btn btn-g" data-no>Cancel</button><button class="btn btn-danger" data-yes>Continue</button></div></div>';
      document.body.appendChild(ov);
      ov.addEventListener('click',function(e){ if(e.target===ov||e.target.hasAttribute('data-no')){ ov.remove(); resolve(false);} if(e.target.hasAttribute('data-yes')){ ov.remove(); resolve(true);} });
    });
  }

  /* ---------- right-side drawer (editor forms) ---------- */
  var drawer, editorOptions={}, editorDirty=false, editorSaving=false, editorTrigger=null;
  function ensureDrawer(){
    if(drawer) return drawer;
    drawer=document.createElement('div'); drawer.className='ac-drawer'; drawer.id='ac-drawer';
    drawer.innerHTML='<div class="ac-drawer-bg" data-close></div><div class="ac-drawer-panel" role="dialog" aria-modal="true" aria-labelledby="ac-drawer-title"><div class="ac-drawer-head"><h2 id="ac-drawer-title">Edit</h2><button class="ac-x" data-close aria-label="Close"><i data-lucide="x"></i></button></div><form id="ac-drawer-form" class="ac-drawer-body"></form><div class="ac-drawer-foot"><button type="button" class="btn btn-g" data-close>Cancel</button><button type="submit" form="ac-drawer-form" class="btn btn-p" id="ac-drawer-save">Save</button></div></div>';
    document.body.appendChild(drawer);
    drawer.addEventListener('click',function(e){ if(e.target.closest('[data-close]')) closeDrawer(); });
    document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&drawer.classList.contains('open')) closeDrawer(); });
    return drawer;
  }
  function openEditor(opts){
    ensureDrawer();
    editorOptions=opts; editorDirty=false; editorSaving=false; editorTrigger=document.activeElement;
    drawer.classList.toggle('editor-wide',!!opts.wide);
    document.getElementById('ac-drawer-title').textContent = opts.title||'Edit';
    var form=document.getElementById('ac-drawer-form');
    form.innerHTML = opts.body||'';
    form.oninput=function(){editorDirty=true;};
    document.getElementById('ac-drawer-save').textContent = opts.saveLabel||'Save';
    icons();
    form.onsubmit=function(e){
      e.preventDefault();
      if(opts.onSave){
        if(editorSaving) return; editorSaving=true;
        var btn=document.getElementById('ac-drawer-save'); btn.disabled=true; var o=btn.textContent; btn.textContent='Saving…';
        Promise.resolve().then(function(){return opts.onSave(values(form));}).then(function(ok){ editorSaving=false; btn.disabled=false; btn.textContent=o; if(ok!==false) closeDrawer(true); })
          .catch(function(err){ editorSaving=false; btn.disabled=false; btn.textContent=o; toast((err&&err.message)||'Save failed','err'); });
      }
    };
    drawer.classList.add('open'); document.body.style.overflow='hidden';
    if(opts.onReady) opts.onReady(form);
    setTimeout(function(){ var f=form.querySelector('input,textarea,select'); if(f) f.focus(); },250);
  }
  function closeDrawer(force){
    if(editorSaving) return;
    if(!force&&editorOptions.canClose&&!editorOptions.canClose()){toast('Please wait for the current upload or file check.','info');return;}
    if(!force && editorDirty && !window.confirm('Discard unsaved changes?')) return;
    if(drawer){drawer.classList.remove('open');document.body.style.overflow='';if(editorOptions.onClose)editorOptions.onClose();if(editorTrigger&&editorTrigger.focus)editorTrigger.focus();}
  }
  window.addEventListener('beforeunload',function(e){if(drawer&&drawer.classList.contains('open')&&(editorDirty||editorSaving)){e.preventDefault();e.returnValue='';}});
  document.addEventListener('keydown',function(e){
    if(e.key!=='Tab'||!drawer||!drawer.classList.contains('open'))return;
    var nodes=Array.from(drawer.querySelectorAll('button,input:not([type=hidden]),textarea,select,a[href],[contenteditable=true],[tabindex="0"]')).filter(function(n){return !n.disabled&&n.getClientRects().length;});
    var first=nodes[0],last=nodes[nodes.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  });
  function values(form){
    var o={}; form.querySelectorAll('[name]').forEach(function(el){
      if(el.type==='checkbox'){ o[el.name]=el.checked; }
      else { o[el.name]=el.value; }
    }); return o;
  }

  /* ---------- Supabase data helpers ---------- */
  async function list(table, opts){
    opts=opts||{};let rows=[],offset=0,count;
    for(;;){let q=sb.from(table).select(opts.select||'*',opts.count?{count:'exact'}:undefined);
      if(opts.order)q=q.order(opts.order,{ascending:opts.asc!==false});
      if(opts.order!=='id')q=q.order('id');
      if(opts.eq)Object.keys(opts.eq).forEach(k=>q=q.eq(k,opts.eq[k]));
      if(opts.ilike)q=q.ilike(opts.ilike[0],'%'+opts.ilike[1]+'%');
      const remaining=opts.limit?opts.limit-rows.length:500;const size=Math.min(500,remaining);if(size<=0)break;
      const r=await q.range(offset,offset+size-1);if(r.error)return r;rows.push(...r.data);count=r.count;if(r.data.length<size||(opts.limit&&rows.length>=opts.limit))break;offset+=size;
    }return {data:rows,error:null,count};
  }
  function upsert(table, row){ return sb.from(table).upsert(row, {onConflict:'id'}).select().single(); }
  function insert(table, row){ return sb.from(table).insert(row).select().single(); }
  function update(table, id, row){ return sb.from(table).update(row).eq('id',id).select().single(); }
  function remove(table, id){ return sb.from(table).delete().eq('id',id).select('id').single(); }
  function count(table){ return sb.from(table).select('*',{count:'exact',head:true}); }

  /* ---------- Storage upload (uploads bucket) ---------- */
  function uploadFile(file, folder){
    if(!file||file.size>50*1024*1024)return Promise.reject(Error('Choose a file no larger than 50 MB.'));
    if(folder&&(/\.\.|[\\:#?%]/.test(folder)))return Promise.reject(Error('Use a simple folder name without special path characters.'));
    var bucket=(window.SUPABASE_CONFIG&&window.SUPABASE_CONFIG.bucket)||'uploads';
    var clean=(file.name||'file').replace(/[^a-zA-Z0-9._-]/g,'_');
    var path=(folder?folder.replace(/^\/|\/$/g,'')+'/':'')+crypto.randomUUID()+'_'+clean;
    return sb.storage.from(bucket).upload(path,file,{cacheControl:'3600',upsert:false}).then(function(res){
      if(res.error) throw res.error;
      var pub=sb.storage.from(bucket).getPublicUrl(path);
      var url=pub.data.publicUrl;
      // mirror into media_assets (best-effort)
      sb.auth.getUser().then(function(u){
        insert('media_assets',{ bucket:bucket, path:path, url:url, filename:file.name, mime_type:file.type, size_bytes:file.size, folder:folder||'', uploaded_by:(u.data.user&&u.data.user.id)||null }).then(function(){},function(){});
      });
      return { path:path, url:url };
    });
  }

  /* ---------- Sidebar + page shell ---------- */
  var NAV=[
    {k:'overview', t:'Overview', i:'layout-dashboard', href:'index.html', sec:null},
    {sec:'Content'},
    {k:'blogs', t:'Blogs', i:'pen-line', href:'blogs.html'},
    {k:'pages', t:'Landing Pages', i:'panels-top-left', href:'pages.html'},
    {k:'work', t:'Work', i:'briefcase-business', href:'work.html'},
    {k:'testimonials', t:'Client Voices', i:'message-square-quote', href:'testimonials.html'},
    {k:'products', t:'Products', i:'package', href:'products.html'},
    {k:'courses', t:'Courses', i:'graduation-cap', href:'courses.html'},
    {sec:'People'},
    {k:'users', t:'Users', i:'users', href:'users.html'},
    {k:'leads', t:'Leads', i:'inbox', href:'leads.html'},
    {sec:'System'},
    {k:'profile', t:'My profile', i:'user-round', href:'profile.html'},
    {k:'media', t:'Media', i:'image', href:'media.html'},
    {k:'site', t:'View Site', i:'external-link', href:'https://nobirstrategy.online/', blank:true}
  ];
  function buildSidebar(active, profile){
    var side=document.getElementById('side'); if(!side) return;
    var nav=NAV.map(function(n){
      if(n.sec) return '<div class="sec">'+esc(n.sec)+'</div>';
      return '<a href="'+n.href+'"'+(n.blank?' target="_blank"':'')+(n.k===active?' class="active"':'')+'><i data-lucide="'+n.i+'"></i> '+esc(n.t)+'</a>';
    }).join('');
    var who=(profile&&(profile.full_name||profile.email))||'Admin';
    side.className='adm-side'; side.id='side';
    side.innerHTML=
      '<div class="brandrow"><span class="adm-mark">N</span><div><b>Nobir Hossen</b><div class="tag">Platform Admin</div></div></div>'+
      '<nav class="adm-nav">'+nav+'</nav>'+
      '<div class="foot"><div class="who"><span class="av">'+esc((who.charAt(0)||'N').toUpperCase())+'</span><span>'+esc(profile&&profile.email||'')+'</span></div>'+
      '<button class="signout" id="ac-signout"><i data-lucide="log-out"></i> Sign out</button></div>';
    if(profile?.avatar_path)sb.storage.from('avatars').createSignedUrl(profile.avatar_path,3600).then(r=>{if(!r.error){const av=side.querySelector('.who .av');const img=document.createElement('img');img.src=r.data.signedUrl;img.alt='Your profile';img.style.cssText='width:100%;height:100%;object-fit:cover;border-radius:50%';av.replaceChildren(img);}});
    document.getElementById('ac-signout').addEventListener('click',function(){ NHAuth.signOut().then(function(){ location.replace('login.html'); }); });
    var burger=document.getElementById('burger');
    if(burger) burger.addEventListener('click',function(){ side.classList.toggle('open'); });
    icons();
  }

  /* ---------- init: guard + shell ---------- */
  function init(opts){
    opts=opts||{};
    return NHAuth.requireAdmin('login.html').then(function(profile){
      if(!profile) return null;
      buildSidebar(opts.active, profile);
      icons();
      if(opts.onReady) opts.onReady(profile);
      return profile;
    });
  }

  window.AC = {
    sb:sb, esc:esc, slugify:slugify, fmtDate:fmtDate, fmtDateTime:fmtDateTime, debounce:debounce, icons:icons,
    markDirty:function(){editorDirty=true;}, localDate:function(value){if(!value)return '';var d=new Date(value);if(!Number.isFinite(d.getTime()))return '';return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);},
    toast:toast, confirm:confirmBox, openEditor:openEditor, closeDrawer:closeDrawer,
    list:list, insert:insert, update:update, upsert:upsert, remove:remove, count:count, uploadFile:uploadFile,
    init:init, buildSidebar:buildSidebar
  };
})();
