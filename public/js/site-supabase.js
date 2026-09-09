/* Public website and Supabase connector. Blog and Work content is published from Supabase only. */
(function () {
  'use strict';

  var sb = window.sb;
  if (!sb) {
    console.warn('[site] Supabase client is unavailable. Please reload to reconnect.');
    function unavailable(){document.querySelectorAll('.post-grid,#portfolioLiveGrid').forEach(function(n){if(n.hasAttribute('data-server-rendered'))return;n.innerHTML='<p class="content-state">Content could not load. Please refresh to reconnect.</p>';});}
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',unavailable,{once:true});else unavailable();
    return;
  }

  var rawPage = (location.pathname.split('/').filter(Boolean).pop() || 'index').toLowerCase();
  var page = rawPage.replace(/\.html$/, '');

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn, { once: true });
  }

  function icons() {
    if (window.lucide) window.lucide.createIcons();
  }

  function esc(value) {
    return (value == null ? '' : String(value)).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function safeUrl(value) {
    if (!value) return '';
    try {
      var url = new URL(String(value), location.origin);
      if (['http:', 'https:'].indexOf(url.protocol) === -1) return '';
      return url.href;
    } catch (error) {
      return '';
    }
  }

  function isCurrentlyPublished(item) {
    if (!item || item.status !== 'published') return false;
    if (!item.published_at) return true;
    var timestamp = new Date(item.published_at).getTime();
    return !Number.isNaN(timestamp) && timestamp <= Date.now();
  }

  function report(area, error) {
    if (error) console.error('[site] ' + area + ' could not load:', error.message || error);
  }

  function leadFromForm(form) {
    var data;
    try { data = new FormData(form); } catch (error) { return null; }
    var get = function (name) {
      var value = data.get(name);
      return value ? String(value).trim() : '';
    };
    var email = get('email');
    if (!email) return null;
    var source;
    var meta = {};
    if (form.id === 'acGateForm') {
      source = 'course_gate';
      var course = get('course');
      if (course) meta.course = course;
    } else if (form.querySelector('[name=message]') || form.querySelector('[name=brand]')) {
      source = 'contact_form';
      ['brand', 'platform', 'goal', 'budget'].forEach(function (key) {
        var value = get(key);
        if (value) meta[key] = value;
      });
    } else {
      source = 'newsletter';
    }
    return {
      name: get('name') || null,
      email: email,
      source: source,
      message: get('message') || null,
      meta: meta
    };
  }

  document.addEventListener('submit', function (event) {
    var form = event.target;
    if (!form || form.tagName !== 'FORM' || !form.checkValidity() || form.elements._gotcha?.value) return;
    var lead = leadFromForm(form);
    if (!lead) return;
    try {
      sb.from('leads').insert(lead).then(function (result) {
        report('lead capture', result.error);
      });
    } catch (error) {
      report('lead capture', error);
    }
  }, true);

  async function allRows(table, select, configure) {
    let rows=[], offset=0;
    for(;;){let q=sb.from(table).select(select);if(configure)q=configure(q);const r=await q.range(offset,offset+499);if(r.error)throw r.error;rows.push(...(r.data||[]));if(!r.data||r.data.length<500)return rows;offset+=500;}
  }
  function existingTitles(selector) {
    var titles = {};
    document.querySelectorAll(selector).forEach(function (node) {
      titles[node.textContent.trim().toLowerCase()] = true;
    });
    return titles;
  }

  var blogsBusy=false;
  async function loadBlogs() {
    var grid=document.querySelector('.post-grid');if(!grid||blogsBusy)return;blogsBusy=true;
    var home=grid.hasAttribute('data-home-preview'), search=document.getElementById('insightsSearch'), select=document.getElementById('insightsCategory'), more=document.getElementById('moreArticles'), empty=document.getElementById('insightsEmpty');
    try {
      var items=[],offset=0,size=home?3:200,part;
      const initial=document.getElementById('blogInitialData');
      if(initial){items=JSON.parse(initial.textContent);initial.remove();}
      else {
      do {
        var result=await sb.from('blogs').select('slug,title,excerpt,category,cover_url,published_at,status,featured').eq('status','published').or('published_at.is.null,published_at.lte.'+new Date().toISOString()).order('published_at',{ascending:false,nullsFirst:false}).order('slug',{ascending:true}).range(offset,offset+size-1);
        if(result.error)throw result.error;part=result.data||[];items=items.concat(part.filter(isCurrentlyPublished));offset+=size;
      } while(!home&&part.length===size);
      }
      var limit=24;
      function card(b,feature){
        var url='/blog-post?slug='+encodeURIComponent(b.slug),image=safeUrl(b.cover_url);
        var cover='<div class="post-cover">'+(image?'<img src="'+esc(image)+'" alt="'+esc(b.title)+'" loading="lazy" decoding="async">':'<span class="k">'+esc(b.category||'Insights')+'</span>')+'</div>';
        return '<a class="'+(feature?'featured-story':'post')+'" href="'+url+'">'+cover+'<div class="post-body"><span class="post-cat">'+(b.featured?'Featured · ':'')+esc(b.category||'Insights')+'</span><'+(feature?'h2':'h3')+'>'+esc(b.title)+'</'+(feature?'h2':'h3')+'><p>'+esc(b.excerpt||'')+'</p><span class="post-foot">Read article <i data-lucide="arrow-right"></i></span></div></a>';
      }
      var featured=document.getElementById('featuredArticles'),featureGrid=document.getElementById('featuredArticleGrid');
      if(featured&&featureGrid){var selected=items.filter(b=>b.featured);featureGrid.innerHTML=selected.map(b=>card(b,true)).join('');featured.hidden=!selected.length;}
      if(select){var current=select.value;var categories=[...new Set(items.map(b=>b.category).filter(Boolean))].sort();select.innerHTML='<option value="">All topics</option>'+categories.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('');if(categories.includes(current))select.value=current;}
      function render(){
        var q=search?search.value.trim().toLowerCase():'',cat=select?select.value:'';
        var filtered=items.filter(b=>(!cat||b.category===cat)&&[b.title,b.excerpt,b.category].join(' ').toLowerCase().includes(q));
        grid.innerHTML=filtered.slice(0,home?3:limit).map(b=>card(b,false)).join('');
        if(!items.length)grid.innerHTML='<p class="content-state">New articles will appear here when published.</p>';
        if(empty)empty.hidden=!!filtered.length||!items.length;
        if(more)more.hidden=filtered.length<=limit;icons();
      }
      if(search)search.oninput=()=>{limit=24;render();};if(select)select.onchange=()=>{limit=24;render();};if(more)more.onclick=()=>{limit+=24;render();};render();
    } catch(error){report('blogs',error);if(!grid.hasAttribute('data-server-rendered'))grid.innerHTML='<p class="content-state">Articles could not load. Please refresh to try again.</p>';}finally{blogsBusy=false;}
  }

  async function loadProducts() {
    const grid=document.querySelector('[data-product-grid]');if(!grid)return;
    try{
      const products=await allRows('nh_product_catalog','*',q=>q.eq('status','published').order('sort_order',{ascending:true}).order('id'));
      const live=products.filter(isCurrentlyPublished);
      grid.replaceChildren();
      if(!live.length){grid.innerHTML='<div class="product-empty" role="status"><strong>No products are published yet.</strong><span>New products will appear here as soon as they are published from the admin dashboard.</span></div>';icons();return;}
      NHCatalog.hero(live,'products');
      live.forEach(p=>{const card=document.createElement('article');card.className='book';card.dataset.liveProduct=p.id;card.dataset.price=p.access==='free'?0:Number(p.price||0);card.dataset.access=p.access;card.dataset.productSlug=p.slug;card.dataset.section=NHCatalog.section(p,'products');card.innerHTML=NHCatalog.card(p);grid.append(card);});
      icons();
    }catch(e){grid.innerHTML='<div class="product-empty" role="status"><strong>Products could not load.</strong><span>Please refresh to reconnect to the product library.</span></div>';report('products',e);}
  }

  function youtubeEmbed(value) {
    if (!value) return '';
    var match = String(value).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{6,})/i);
    return match ? 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(match[1]) : '';
  }

  function assetMarkup(asset, index) {
    var url = safeUrl(asset.file_url);
    if (!url) return '';
    if (asset.asset_type === 'video') {
      return '<figure class="work-gallery-card"><video class="work-gallery-media" controls preload="metadata" src="' + esc(url) + '"></video><figcaption>' + esc(asset.caption || ('Project video ' + (index + 1))) + '</figcaption></figure>';
    }
    if (asset.asset_type === 'pdf') {
      return '<button type="button" class="work-gallery-file" data-pdf="' + esc(url) + '" data-title="' + esc(asset.caption || 'Project document') + '"><span><i data-lucide="file-text"></i></span><div><strong>' + esc(asset.caption || ('Project document ' + (index + 1))) + '</strong><small>Read PDF on this page</small></div><i data-lucide="maximize-2"></i></button>';
    }
    return '<figure class="work-gallery-card"><button type="button" class="work-gallery-open" data-work-image="' + esc(url) + '" data-work-caption="' + esc(asset.caption || ('Project image ' + (index + 1))) + '"><img src="' + esc(url) + '" alt="' + esc(asset.caption || 'Project media') + '" loading="lazy" decoding="async"><span><i data-lucide="maximize-2"></i></span></button><figcaption>' + esc(asset.caption || ('Project image ' + (index + 1))) + '</figcaption></figure>';
  }

  var workItems=[],workAssets={},workIndex=0,workTrigger=null;
  function openWorkViewer(item, assets) {
    workIndex=workItems.findIndex(x=>x.id===item.id);
    if(!document.body.classList.contains('modal-open'))workTrigger=document.activeElement;
    var modal = document.getElementById('workViewer');
    var detail=document.getElementById('workDetailContent');
    if (!modal&&!detail) return;
    var content = detail||modal.querySelector('.work-viewer-content');
    var blocks = [];
    var embed = youtubeEmbed(item.youtube_url);
    var fileUrl = safeUrl(item.file_url);
    var coverUrl = safeUrl(item.cover_url);
    var externalUrl = safeUrl(item.external_url);
    var details = [];
    if (item.client_label) details.push('<span><i data-lucide="building-2"></i><small>Client</small><strong>' + esc(item.client_label) + '</strong></span>');
    if (item.platform) details.push('<span><i data-lucide="layers-3"></i><small>Platform</small><strong>' + esc(item.platform) + '</strong></span>');
    if (item.year) details.push('<span><i data-lucide="calendar-days"></i><small>Year</small><strong>' + esc(item.year) + '</strong></span>');
    var tags = Array.isArray(item.tags) ? item.tags : [];
    blocks.push('<header class="work-case-header"><span class="work-case-kicker">' + esc(item.category || 'Selected work') + '</span><h2 id="workViewerTitle">' + esc(item.title || 'Selected work') + '</h2>' + (item.short_description ? '<p>' + esc(item.short_description) + '</p>' : '') + (details.length ? '<div class="work-case-meta">' + details.join('') + '</div>' : '') + (tags.length ? '<div class="work-case-tags">' + tags.map(function(tag){return '<span>' + esc(tag) + '</span>';}).join('') + '</div>' : '') + '</header>');
    if (coverUrl && !(item.media_type === 'image' && coverUrl === fileUrl)) blocks.push('<button type="button" class="work-main-image" data-work-image="' + esc(coverUrl) + '" data-work-caption="' + esc(item.title || 'Project cover') + '"><img src="' + esc(coverUrl) + '" alt="' + esc(item.title || 'Project cover') + '"><span><i data-lucide="maximize-2"></i> View full image</span></button>');
    if (item.metrics && typeof item.metrics === 'object' && !Array.isArray(item.metrics) && Object.keys(item.metrics).length) blocks.push('<section class="work-result-section"><div class="work-section-label"><span>Measured outcomes</span><small>Project metrics</small></div><div class="work-metrics">' + Object.keys(item.metrics).slice(0, 8).map(function(key){return '<div><strong>' + esc(item.metrics[key]) + '</strong><span>' + esc(key) + '</span></div>';}).join('') + '</div></section>');
    if (embed) blocks.push('<section class="work-media-section"><div class="work-section-label"><span>Project video</span><small>Watch the work</small></div><div class="work-video"><iframe src="' + esc(embed) + '" title="' + esc(item.nh_details?.cover_alt||item.title) + '" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div></section>');
    if (fileUrl && item.media_type === 'image') blocks.push('<section class="work-media-section"><div class="work-section-label"><span>Primary proof</span><small>Click to enlarge</small></div><button type="button" class="work-main-image" data-work-image="' + esc(fileUrl) + '" data-work-caption="' + esc(item.title || 'Project image') + '"><img class="work-main-media" src="' + esc(fileUrl) + '" alt="' + esc(item.title) + '"><span><i data-lucide="maximize-2"></i> View full image</span></button></section>');
    if (fileUrl && item.media_type === 'video') blocks.push('<section class="work-media-section"><div class="work-section-label"><span>Primary video</span><small>Project media</small></div><video class="work-main-media" controls preload="metadata" src="' + esc(fileUrl) + '"></video></section>');
    if (fileUrl && item.media_type === 'pdf') blocks.push('<button type="button" class="work-primary-file" data-pdf="' + esc(fileUrl) + '" data-title="' + esc(item.title || 'Project PDF') + '"><span><i data-lucide="file-text"></i></span><div><strong>Open project PDF</strong><small>Read the complete document here</small></div><i data-lucide="maximize-2"></i></button>');
    const info=item.nh_details||{};
    const summary=[['role','My role'],['industry','Industry'],['duration','Duration'],['tools','Tools']].filter(([k])=>info[k]);
    if(summary.length)blocks.push('<dl class="project-facts">'+summary.map(([k,label])=>'<div><dt>'+label+'</dt><dd>'+esc(info[k])+'</dd></div>').join('')+'</dl>');
    [['challenge','The challenge'],['approach','The approach'],['deliverables','Deliverables'],['results','Results'],['evidence','Evidence and context']].forEach(([k,label])=>{if(info[k])blocks.push('<section class="work-story-section"><h3>'+label+'</h3><div class="work-story">'+esc(info[k]).replace(/\n/g,'<br>')+'</div></section>');});
    if (item.content) blocks.push('<section class="work-story-section"><div class="work-section-label"><span>Case study</span><small>Challenge, strategy and result</small></div><div class="work-story">' + esc(item.content).replace(/\n/g, '<br>') + '</div></section>');
    if (assets && assets.length) blocks.push('<section class="work-gallery-section"><div class="work-section-label"><span>Project gallery</span><small>' + assets.length + (assets.length === 1 ? ' item' : ' items') + '</small></div><div class="work-gallery">' + assets.map(assetMarkup).join('') + '</div></section>');
    if (externalUrl) blocks.push('<div class="work-case-footer"><a class="btn btn-primary" href="' + esc(externalUrl) + '" target="_blank" rel="noopener">View live project <i data-lucide="external-link"></i></a></div>');
    content.innerHTML = blocks.join('') || '<p>Project details are being prepared.</p>';
    if(detail){content.innerHTML=content.innerHTML.replace('<h2 id="workViewerTitle">','<h1 id="workViewerTitle">').replace('</h2>','</h1>');document.title=(item.nh_details?.seo_title||item.title)+' | Work | Nobir Hossen';document.querySelector('meta[name=description]')?.setAttribute('content',item.nh_details?.seo_description||item.short_description||item.title);document.getElementById('detailCanonical')?.setAttribute('href','https://nobirstrategy.online/work-detail/?project='+encodeURIComponent(item.slug));icons();return;}
    modal.hidden = false;
    content.scrollTop=0;const panel=modal.querySelector('.work-viewer-panel');if(panel)panel.scrollTop=0;
    document.body.classList.add('modal-open');
    var close = modal.querySelector('.work-viewer-close');
    if (close) close.focus();
    icons();
  }

  function loadResume() {
    var view = document.getElementById('cvView');
    var download = document.getElementById('cvDownload');
    if (!view || !download) return;
    sb.from('nv_site_settings').select('value').eq('key', 'resume').limit(1).then(function(result){
      if (result.error || !result.data || !result.data.length) return;
      var value = result.data[0].value || {};
      var url = safeUrl(value.url);
      if (!url) return;
      var downloadUrl = safeUrl(value.download_url) || url;
      view.setAttribute('data-pdf', url);
      view.setAttribute('data-title', value.title || 'Nobir Hossen, Resume');
      download.setAttribute('href', downloadUrl);
    }).catch(function(){ /* Keep the bundled resume as a safe fallback. */ });
  }

  function loadWork() {
    var section = document.getElementById('livePortfolio');
    var grid = document.getElementById('portfolioLiveGrid');
    var filters = document.getElementById('portfolioFilters');
    if (!section || !grid || !filters) return;

    Promise.all([
      allRows('portfolio_items','*',q=>q.eq('status','published').order('sort_order').order('id')).then(data=>({data})).catch(error=>({error})),
      Promise.resolve({data:[]})
    ]).then(function (results) {
      var itemResult = results[0];
      var assetResult = results[1];
      report('portfolio', itemResult.error);
      if (itemResult.error || !itemResult.data){section.hidden=false;grid.innerHTML='<p class="content-state">Projects could not load. Please refresh to try again.</p>';return;}
      var items = itemResult.data.filter(isCurrentlyPublished);
      if (!items.length){section.hidden=false;grid.innerHTML='<p class="content-state">New work will appear here when published.</p>';return;}
      items.sort((a,b)=>Number(b.featured)-Number(a.featured)||Number(a.sort_order)-Number(b.sort_order));
      if(section.hasAttribute('data-home-preview'))items=items.slice(0,3);
      var assetsByItem = {};
      (assetResult.data || []).forEach(function (asset) {
        if (!assetsByItem[asset.portfolio_id]) assetsByItem[asset.portfolio_id] = [];
        assetsByItem[asset.portfolio_id].push(asset);
      });
      workItems=items;workAssets=assetsByItem;NHCatalog.hero(items,'work');
      var categories = ['All'];
      items.forEach(function (item) {
        if (item.category && categories.indexOf(item.category) === -1) categories.push(item.category);
      });
      filters.innerHTML = categories.map(function (category, index) {
        return '<button type="button" class="portfolio-filter' + (index === 0 ? ' is-active' : '') + '" data-category="' + esc(category) + '">' + esc(category) + '</button>';
      }).join('');
      function cardMarkup(item) {
        var cover = safeUrl(item.cover_url);
        var tags = Array.isArray(item.tags) ? item.tags.slice(0, 3) : [];
        return '<article class="portfolio-live-card" data-category="' + esc(item.category || 'Other') + '">' +
          '<a class="portfolio-card-trigger" href="work-detail.html?project='+encodeURIComponent(item.slug)+'">' +
          '<span class="portfolio-live-cover">' + (cover ? '<img src="' + esc(cover) + '" alt="' + esc(item.nh_details?.cover_alt||item.title) + '" loading="lazy" decoding="async">' : '<i data-lucide="briefcase-business"></i>') + '</span>' +
          '<span class="portfolio-live-body"><span class="portfolio-live-meta">' + esc(item.category || 'Selected work') + (item.year ? ' · ' + esc(item.year) : '') + '</span>' +
          '<strong>' + esc(item.title) + '</strong><span>' + esc(item.short_description || '') + '</span>' +
          (tags.length ? '<span class="portfolio-live-tags">' + tags.map(function (tag) { return '<em>' + esc(tag) + '</em>'; }).join('') + '</span>' : '') +
          '<span class="portfolio-live-action">View case study <i data-lucide="arrow-up-right"></i></span></span></a></article>';
      }
      if(section.hasAttribute('data-home-preview'))grid.innerHTML=items.map(cardMarkup).join('');else{grid.classList.add('catalog-stack');const groups=new Map();items.forEach(item=>{const label=NHCatalog.section(item,'work');if(!groups.has(label))groups.set(label,[]);groups.get(label).push(item);});grid.innerHTML=Array.from(groups,([label,rows],index)=>'<section class="collection-section"><header class="collection-heading"><span class="collection-number">'+String(index+1).padStart(2,'0')+'</span><h3>'+esc(label)+'</h3><span>'+rows.length+' projects</span></header><div class="portfolio-live-grid">'+rows.map(cardMarkup).join('')+'</div></section>').join('');}
      section.hidden = false;
      var requested=new URLSearchParams(location.search).get('project'),match=items.find(x=>x.slug===requested);if(match)allRows('portfolio_assets','*',q=>q.eq('portfolio_id',match.id).order('sort_order').order('id')).then(a=>{workAssets[match.id]=a;openWorkViewer(match,a);}).catch(()=>openWorkViewer(match,[]));
      filters.onclick = function (event) {
        var button = event.target.closest('[data-category]');
        if (!button) return;
        filters.querySelectorAll('.portfolio-filter').forEach(function (node) { node.classList.remove('is-active'); });
        button.classList.add('is-active');
        var category = button.getAttribute('data-category');
        grid.querySelectorAll('.portfolio-live-card').forEach(function (card) {
          card.hidden = category !== 'All' && card.getAttribute('data-category') !== category;
        });
        grid.querySelectorAll('.collection-section').forEach(s=>s.hidden=!s.querySelector('.portfolio-live-card:not([hidden])'));
      };
      grid.onclick = function (event) {
        var trigger = event.target.closest('[data-work-id]');
        if (!trigger) return;
        var id = trigger.getAttribute('data-work-id');
        var item = items.find(function (entry) { return String(entry.id) === String(id); });
        if (item) {
          if(section.hasAttribute('data-home-preview')){location.href='work.html?project='+encodeURIComponent(item.slug);return;}
          openWorkViewer(item, assetsByItem[item.id] || []);
        }
      };
      icons();
    });
  }

  function bindWorkViewer() {
    var modal = document.getElementById('workViewer');
    if (!modal) return;
    function close() {
      modal.hidden = true;
      document.body.classList.remove('modal-open');
      var content = modal.querySelector('.work-viewer-content');
      if (content) content.innerHTML = '';
      if(workTrigger?.focus)workTrigger.focus();
    }
    const closeButton=modal.querySelector('.work-viewer-close');
    if(closeButton){const toolbar=document.createElement('div');toolbar.className='work-viewer-toolbar';closeButton.before(toolbar);toolbar.innerHTML='<button type="button" data-work-prev aria-label="Previous project">←</button><button type="button" data-work-next aria-label="Next project">→</button>';toolbar.append(closeButton);}
    modal.addEventListener('click', function (event) {
      if(event.target.closest('[data-work-prev],[data-work-next]')){if(!workItems.length)return;const i=(workIndex+(event.target.closest('[data-work-prev]')?-1:1)+workItems.length)%workItems.length;openWorkViewer(workItems[i],workAssets[workItems[i].id]||[]);return;}
      var imageButton = event.target.closest('[data-work-image]');
      if (imageButton) {
        var lightbox = document.getElementById('lightbox');
        var image = lightbox && lightbox.querySelector('img');
        var caption = lightbox && lightbox.querySelector('.cap');
        if (lightbox && image) {
          image.src = imageButton.getAttribute('data-work-image');
          image.alt = imageButton.getAttribute('data-work-caption') || 'Expanded project image';
          if (caption) caption.textContent = imageButton.getAttribute('data-work-caption') || '';
          lightbox.classList.add('open');
        }
        return;
      }
      if (event.target.matches('[data-work-close]') || event.target.closest('.work-viewer-close')) close();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !modal.hidden && !window.NHDocumentOpen) close();
      if(event.key==='Tab'&&!modal.hidden&&!window.NHDocumentOpen){const nodes=Array.from(modal.querySelectorAll('button,a[href],input,iframe,video[controls]')).filter(n=>!n.disabled&&n.getClientRects().length);const first=nodes[0],last=nodes[nodes.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}
    });
  }

  async function loadWorkDetail(){const root=document.getElementById('workDetailContent');if(!root)return;try{const slug=new URLSearchParams(location.search).get('project');if(!slug)throw Error('Choose a project from the Work page.');const r=await sb.from('portfolio_items').select('*').eq('slug',slug).eq('status','published').maybeSingle();if(r.error)throw r.error;if(!r.data||!isCurrentlyPublished(r.data))throw Error('This project is not available.');const assets=await allRows('portfolio_assets','*',q=>q.eq('portfolio_id',r.data.id).order('sort_order').order('id'));openWorkViewer(r.data,assets);root.addEventListener('click',e=>{const b=e.target.closest('[data-work-image]');if(b)window.open(b.dataset.workImage,'_blank','noopener');});}catch(e){root.innerHTML='<h1>Project details</h1><p class="content-state">'+esc(e.message)+'</p>';}}
  ready(function () {
    loadWorkDetail();
    if (page === 'blog' || page === 'index') {loadBlogs();document.addEventListener('visibilitychange',function(){if(!document.hidden)loadBlogs();});setInterval(function(){if(!document.hidden)loadBlogs();},60000);}
    if (page === 'products') loadProducts();
    if (page === 'work' || page === 'index') {
      bindWorkViewer();
      loadWork();
      if (page === 'work') loadResume();
    }
  });
})();
