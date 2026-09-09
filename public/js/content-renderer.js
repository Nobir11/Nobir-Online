(function(){
  'use strict';
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  function url(v){try{const u=new URL(v,location.origin);return ['https:','http:','mailto:'].includes(u.protocol)?u.href:'';}catch(e){return '';}}
  function clean(html){
    if(!window.DOMPurify)return '<p>'+esc(html)+'</p>';
    const safe=DOMPurify.sanitize(html,{USE_PROFILES:{html:true},FORBID_TAGS:['form','input','button','textarea','select','iframe','style','script','object','embed'],FORBID_ATTR:['id','name','srcset']});
    const doc=new DOMParser().parseFromString(safe,'text/html');
    doc.querySelectorAll('[style]').forEach(n=>{const keep={};['color','background-color','text-align'].forEach(k=>{const v=n.style.getPropertyValue(k);if(v&&!/url|expression|var\(/i.test(v))keep[k]=v;});n.removeAttribute('style');Object.entries(keep).forEach(([k,v])=>n.style.setProperty(k,v));});
    doc.querySelectorAll('a').forEach(n=>{const u=url(n.getAttribute('href'));if(u){n.href=u;n.target='_blank';n.rel='noopener noreferrer';}else n.removeAttribute('href');});
    doc.querySelectorAll('img').forEach(n=>{const u=url(n.getAttribute('src'));if(!u||u.startsWith('mailto:')){n.remove();return;}n.src=u;n.loading='lazy';n.decoding='async';});
    return doc.body.innerHTML;
  }
  function markdown(v){return window.marked?marked.parse(String(v||''),{breaks:true,gfm:true}):'<p>'+esc(v).replace(/\n/g,'<br>')+'</p>';}
  function block(b){
    if(typeof b==='string')return markdown(b);
    if(!b)return '';
    if(b.type==='html')return b.value||'';
    if(b.type==='image')return '<figure><img src="'+esc(url(b.url||b.src||b.value))+'" alt="'+esc(b.alt||b.caption||'')+'"><figcaption>'+esc(b.caption||'')+'</figcaption></figure>';
    if(['heading','h2','h3'].includes(b.type)){const tag=b.type==='h3'?'h3':'h2';return '<'+tag+'>'+esc(b.text||b.value||'')+'</'+tag+'>';}
    if(b.type==='quote')return '<blockquote>'+esc(b.text||b.value||'')+'</blockquote>';
    if(b.type==='list')return '<ul>'+ (b.items||[]).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';
    return markdown(b.value!=null?b.value:(b.body!=null?b.body:(b.text||'')));
  }
  function render(content){const html=Array.isArray(content)?content.map(block).join(''):block(content);return clean(html);}
  window.NHContent={esc:esc,safeUrl:url,clean:clean,render:render};
})();
