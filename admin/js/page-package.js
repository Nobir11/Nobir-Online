(function(){
'use strict';
const MAX_SOURCE=20*1024*1024,MAX_TOTAL=50*1024*1024,MAX_HTML=1024*1024,MAX_FILES=500;
const types={css:'text/css',js:'text/javascript',mjs:'text/javascript',json:'application/json',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',avif:'image/avif',gif:'image/gif',svg:'image/svg+xml',ico:'image/x-icon',woff:'font/woff',woff2:'font/woff2',ttf:'font/ttf',otf:'font/otf',mp4:'video/mp4',webm:'video/webm',mp3:'audio/mpeg',wav:'audio/wav',pdf:'application/pdf',txt:'text/plain',map:'application/json',webmanifest:'application/manifest+json',wasm:'application/wasm'};
function safePath(name){return typeof name==='string'&&!!name&&!name.startsWith('/')&&!name.includes('\\')&&!name.split('/').some(x=>x==='..'||x==='.'||x.startsWith('.'))&&!/[\x00-\x1f\x7f:#?%]/.test(name);}
async function inspect(file){
 if(!file||file.size===0)throw Error('Choose a non-empty ZIP or PDF.');if(file.size>MAX_SOURCE)throw Error('Choose a ZIP or PDF no larger than 20 MB.');
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(/\.pdf$/i.test(file.name)){if(new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')throw Error('The selected file is not a PDF.');return {kind:'pdf',file,entries:[],total:file.size};}
 if(!/\.zip$/i.test(file.name))throw Error('Choose a .zip or .pdf file. Renaming another format does not convert it.');
 if(!window.JSZip)throw Error('The ZIP reader did not load. Reload the dashboard and try again.');
 let zip;try{zip=await JSZip.loadAsync(bytes,{createFolders:false});}catch(err){throw Error(/encrypt/i.test(err.message)?'Password-protected ZIPs are not supported. Export an unencrypted ZIP.':'The ZIP could not be read. Extract it on your computer and compress the built website folder again. '+err.message);}
 let files=Object.values(zip.files).filter(x=>!x.dir&&!/(^|\/)__MACOSX\//.test(x.name)&&!/(^|\/)\.(DS_Store|_|Thumbs)/.test(x.name));
 if(!files.length||files.length>MAX_FILES)throw Error('A landing page can contain 1 to '+MAX_FILES+' files. Upload the built export, not node_modules.');
 for(const entry of files){if(!safePath(entry.unsafeOriginalName||entry.name))throw Error('Unsafe or hidden file path: '+entry.name+'. Remove secrets and export a clean build.');if((Number(entry.unixPermissions)&0o170000)===0o120000)throw Error('Symbolic links are not supported.');}
 const indexes=files.filter(e=>/(^|\/)index\.html$/i.test(e.name)).sort((a,b)=>a.name.split('/').length-b.name.split('/').length);
 if(!indexes.length)throw Error('No index.html found. Export the built static site (usually dist, build or out), then ZIP that folder.');
 const best=indexes[0],depth=best.name.split('/').length;
 if(indexes.filter(x=>x.name.split('/').length===depth).length!==1)throw Error('Multiple website roots found. ZIP only the landing page you want to publish.');
 const root=best.name.slice(0,best.name.lastIndexOf('/')+1);files=files.filter(e=>e.name.startsWith(root));
 const entries=[];let total=0,html='';
 for(const entry of files){let name=entry.name.slice(root.length);const ext=name.split('.').pop().toLowerCase();if(/^(readme|license)(\.|$)/i.test(name))continue;
  if(entry.name===best.name)name='index.html';
  if(name!=='index.html'&&ext==='html')throw Error('This package contains multiple HTML pages. Upload a single landing page with its assets.');
  if(name!=='index.html'&&!types[ext])throw Error('Unsupported build file: '+name+'. PHP, server code and unbuilt React source cannot run here.');
  const declared=entry._data?.uncompressedSize;if(!Number.isSafeInteger(declared)||declared<0||total+declared>MAX_TOTAL)throw Error('The extracted package must be smaller than 50 MB.');total+=declared;
  if(name==='index.html'&&declared>MAX_HTML)throw Error('index.html must be smaller than 1 MB.');
  const data=await entry.async('uint8array');if(data.length!==declared)throw Error('ZIP size verification failed. Re-export the ZIP.');
  if(name==='index.html')html=new TextDecoder().decode(data);else entries.push({name,bytes:data,type:types[ext]});
 }
 if(!html.trim())throw Error('index.html is empty.');
 return {kind:'html',file,html,entries,total,root};
}
function rootAssets(html,base){
 const doc=new DOMParser().parseFromString(html,'text/html');doc.querySelectorAll('base').forEach(n=>n.remove());
 const b=doc.createElement('base');b.href=base;doc.head.prepend(b);
 doc.querySelectorAll('[src],link[href],video[poster]').forEach(n=>{for(const a of ['src','href','poster']){const v=n.getAttribute(a);if(v&&v.startsWith('/')&&!v.startsWith('//'))n.setAttribute(a,base+v.slice(1));}});
 doc.querySelectorAll('[srcset]').forEach(n=>n.setAttribute('srcset',n.getAttribute('srcset').replace(/(^|,\s*)\/(?!\/)/g,'$1'+base)));
 doc.querySelectorAll('style').forEach(n=>n.textContent=n.textContent.replace(/(url\(\s*["']?)\/(?!\/)/gi,'$1'+base));
 doc.querySelectorAll('[style]').forEach(n=>n.setAttribute('style',n.getAttribute('style').replace(/(url\(\s*["']?)\/(?!\/)/gi,'$1'+base)));
 return '<!doctype html>\n'+doc.documentElement.outerHTML;
}
window.NHPagePackage={inspect,safePath,rootAssets,types};
})();
