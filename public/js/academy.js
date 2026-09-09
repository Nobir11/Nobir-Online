/*
=====================================================================
  NOBIR HOSSEN | ACADEMY ENGINE
  Enrollment + progress (localStorage), email gate (Formspree),
  and rendering for hub / detail / learn / dashboard pages.
  Self-contained. Does not touch existing site scripts.
=====================================================================
*/
(function () {
  'use strict';
  var A = window.ACADEMY;
  var courseLoadError = false;
  if (!A) return;

  var FORMSPREE = 'https://formspree.io/f/xredjkgb';
  var K_ENROLL = 'nh_enrollments';
  var K_PROG = 'nh_progress';
  var K_USER = 'nh_user';

  /* ---------------- storage helpers ---------------- */
  function read(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  function getUser() { return window.NHStudent?.user?{name:NHStudent.profile?.full_name||'',email:NHStudent.user.email}:read(K_USER, null); }
  function setUser(u) { write(K_USER, u); }
  function getEnrollments() { return read(K_ENROLL, {}); }
  function isEnrolled(id) { var c=courseById(id);return !!c&&(window.NHStudent?.user?NHStudent.has(c._dbId):c.access==='free'&&!!getEnrollments()[id]); }
  function enroll(id, name, email) {
    var e = getEnrollments();
    if (!e[id]) e[id] = { name: name || '', email: email || '', at: Date.now() };
    write(K_ENROLL, e);
    if (name || email) setUser({ name: name, email: email });
  }
  function getProgress(id) { return read(K_PROG, {})[id] || {}; }
  async function markLesson(id, lessonId, done) {
    if(window.NHStudent?.user){const c=courseById(id),lesson=flatLessons(c).find(x=>x.lesson.id===lessonId).lesson;await NHStudent.complete(c._dbId,lesson._dbId,done);}
    var p = read(K_PROG, {}); if (!p[id]) p[id] = {};
    if (done) p[id][lessonId] = true; else delete p[id][lessonId];
    write(K_PROG, p);
  }

  /* ---------------- course helpers ---------------- */
  function courseById(id) { for (var i = 0; i < A.courses.length; i++) if (A.courses[i].id === id) return A.courses[i]; return null; }
  function flatLessons(c) { var out = []; c.modules.forEach(function (m, mi) { m.lessons.forEach(function (l, li) { out.push({ lesson: l, module: m, mi: mi, li: li }); }); }); return out; }
  function lessonCount(c) { return flatLessons(c).length; }
  function progressPct(c) { var done = getProgress(c.id); var n = 0, t = lessonCount(c); flatLessons(c).forEach(function (x) { if (done[x.lesson.id]) n++; }); return t ? Math.round((n / t) * 100) : 0; }
  function doneCount(c) { var done = getProgress(c.id); var n = 0; flatLessons(c).forEach(function (x) { if (done[x.lesson.id]) n++; }); return n; }
  function firstUnfinished(c) { var done = getProgress(c.id); var fl = flatLessons(c); for (var i = 0; i < fl.length; i++) if (!done[fl[i].lesson.id]) return fl[i].lesson.id; return fl.length ? fl[fl.length - 1].lesson.id : null; }
  function esc(s) { return (s == null ? '' : String(s)).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function icons() { if (window.lucide) lucide.createIcons(); }

  /* ============================================================
     EMAIL GATE
     ============================================================ */
  function ensureGate() {
    if (document.getElementById('acGate')) return;
    var g = document.createElement('div');
    g.className = 'gate'; g.id = 'acGate';
    g.innerHTML =
      '<div class="gate-card" role="dialog" aria-modal="true" aria-label="Enroll for free">' +
        '<div class="gate-top">' +
          '<button class="gate-close" id="acGateClose" aria-label="Close"><i data-lucide="x"></i></button>' +
          '<div class="gate-ico"><i data-lucide="graduation-cap"></i></div>' +
          '<h3 id="acGateTitle">Enroll for free</h3>' +
          '<p class="gate-sub" id="acGateSub">Enter your details to unlock instant access. No payment, ever for this course.</p>' +
        '</div>' +
        '<form class="gate-form" id="acGateForm">' +
          '<input type="hidden" name="_subject" id="acGateSubject" value="New course enrollment from nobirstrategy.online">' +
          '<input type="hidden" name="course" id="acGateCourse" value="">' +
          '<div class="gf"><label for="acGateName">First name</label><input id="acGateName" name="name" type="text" required placeholder="Your first name"></div>' +
          '<div class="gf"><label for="acGateEmail">Email address</label><input id="acGateEmail" name="email" type="email" required placeholder="you@email.com"></div>' +
          '<button type="submit" class="btn btn-primary btn-lg" style="width:100%;" id="acGateBtn">Unlock Free Access <i data-lucide="arrow-right"></i></button>' +
          '<p class="fineprint">Guest progress stays in this browser. Use your invited account to sync across devices.</p>' +
        '</form>' +
      '</div>';
    document.body.appendChild(g);
    document.getElementById('acGateClose').addEventListener('click', closeGate);
    g.addEventListener('click', function (e) { if (e.target === g) closeGate(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeGate(); });
    document.getElementById('acGateForm').addEventListener('submit', onGateSubmit);
    icons();
  }
  var gateCtx = null;
  async function openGate(courseId, redirect) {
    ensureGate();
    var c = courseById(courseId);
    if(!c)return; if(c.access!=='free'){location.href='contact.html?service='+encodeURIComponent('course '+c.title);return;} if(!lessonCount(c)){alert('Lessons are not available yet. Please check back soon.');return;}
    if(window.NHStudent?.user){try{await NHStudent.enroll(c._dbId);location.href=redirect||('learn.html?course='+encodeURIComponent(c.id));}catch(e){alert(e.message);}return;}
    gateCtx = { id: courseId, redirect: redirect };
    document.getElementById('acGateCourse').value = c ? c.title : courseId;
    document.getElementById('acGateSubject').value = 'New enrollment: ' + (c ? c.title : courseId);
    var u = getUser();
    if (u) { document.getElementById('acGateName').value = u.name || ''; document.getElementById('acGateEmail').value = u.email || ''; }
    document.getElementById('acGate').classList.add('open');
    document.body.style.overflow = 'hidden';
    setTimeout(function () { document.getElementById('acGateName').focus(); }, 250);
  }
  function closeGate() { var g = document.getElementById('acGate'); if (g) g.classList.remove('open'); document.body.style.overflow = ''; }
  function onGateSubmit(e) {
    e.preventDefault();
    if (!gateCtx) return;
    var name = document.getElementById('acGateName').value.trim();
    var email = document.getElementById('acGateEmail').value.trim();
    var btn = document.getElementById('acGateBtn');
    btn.disabled = true; btn.innerHTML = '<i data-lucide="loader"></i> Unlocking…'; icons();
    // 1) Grant access instantly. Access never depends on the network.
    enroll(gateCtx.id, name, email);
    // 2) Send Name + Email to the existing Formspree endpoint in the background.
    //    keepalive lets the lead finish sending even as we move to the lesson page.
    try {
      fetch(FORMSPREE, { method: 'POST', body: new FormData(e.target), headers: { Accept: 'application/json' }, keepalive: true }).catch(function(){});
    } catch (err) {}
    // 3) Move straight into the course. The user never leaves the platform.
    window.location.href = gateCtx.redirect || ('learn.html?course=' + gateCtx.id);
  }

  /* ============================================================
     HUB PAGE | wire static course cards
     ============================================================ */
  function initHub() {
    document.querySelector('.crs-grid')?.addEventListener('click',e=>{if(e.target.closest('a,button'))return;const card=e.target.closest('[data-course-card]');if(card)location.href='course.html?id='+encodeURIComponent(card.dataset.courseCard);});
    appendDbCards();
    document.querySelectorAll('[data-enroll]').forEach(function (btn) {
      var id = btn.getAttribute('data-enroll');
      syncEnrollBtn(btn, id);
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        if (isEnrolled(id)) { window.location.href = 'learn.html?course=' + id + '&lesson=' + firstUnfinished(courseById(id)); }
        else { openGate(id, 'learn.html?course=' + id); }
      });
    });
    // enrolled tag on cards
    document.querySelectorAll('[data-course-card]').forEach(function (card) {
      var id = card.getAttribute('data-course-card');
      if (isEnrolled(id)) {
        var art = card.querySelector('.crs-thumb');
        if (art && !art.querySelector('.enrolled-tag')) {
          var t = document.createElement('span'); t.className = 'enrolled-tag';
          t.innerHTML = '<i data-lucide="check"></i> Enrolled'; art.appendChild(t);
        }
      }
    });
    icons();
  }
  function syncEnrollBtn(btn, id) {
    if (isEnrolled(id)) { btn.innerHTML = 'Continue Learning <i data-lucide="arrow-right"></i>'; }
  }

  /* ============================================================
     DETAIL PAGE
     ============================================================ */
  function initDetail() {
    var id = new URLSearchParams(location.search).get('id');
    var c = courseById(id);
    var root = document.getElementById('acDetail');
    if (!c) { var missingRobots=document.getElementById('courseRobots');if(missingRobots)missingRobots.setAttribute('content','noindex, follow');root.innerHTML = '<div class="ac-wrap" style="padding:160px 24px;text-align:center;"><h1>Course not found</h1><p class="lead mt-16">This course does not exist. <a href="academy.html" style="color:var(--primary);font-weight:600;">Back to the Academy</a></p></div>'; return; }
    document.title = c.title + ' | Nobir Hossen Academy';
    var md = document.querySelector('meta[name="description"]'); if (md) md.setAttribute('content', c.overview.slice(0, 155));
    var canonical='https://nobirstrategy.online/course/?id='+encodeURIComponent(c.id);
    var seoDescription=c.overview.slice(0,155);
    var canonicalNode=document.getElementById('courseCanonical');if(canonicalNode)canonicalNode.setAttribute('href',canonical);
    var seoValues={courseOgUrl:canonical,courseOgTitle:c.title+' | Nobir Hossen Academy',courseOgDescription:seoDescription,courseTwitterTitle:c.title+' | Nobir Hossen Academy',courseTwitterDescription:seoDescription};
    Object.keys(seoValues).forEach(function(key){var node=document.getElementById(key);if(node)node.setAttribute('content',seoValues[key]);});
    var schema=document.getElementById('courseSchema');if(schema)schema.textContent=JSON.stringify({
      '@context':'https://schema.org','@type':'Course',name:c.title,description:c.overview,url:canonical,
      provider:{'@type':'EducationalOrganization',name:'Nobir Hossen Academy',url:'https://nobirstrategy.online/academy/'},
      offers:{'@type':'Offer',price:c.price||0,priceCurrency:'USD',availability:'https://schema.org/InStock',url:canonical}
    });

    var enrolled = isEnrolled(c.id);
    var totalL = lessonCount(c);
    var save = c.originalPrice ? Math.round((1 - (c.price / c.originalPrice)) * 100) : 100;

    var learnHtml = c.learn.map(function (x) { return '<li><i data-lucide="check-circle-2"></i><span>' + esc(x) + '</span></li>'; }).join('');
    var audHtml = c.audience.map(function (x) { return '<li><i data-lucide="user-check"></i><span>' + esc(x) + '</span></li>'; }).join('');
    var outHtml = c.outcomes.map(function (x) { return '<li><i data-lucide="trophy"></i><span>' + esc(x) + '</span></li>'; }).join('');
    var resHtml = c.resources.map(function (r) { return (/^https:\/\//i.test(r.url||'')?'<a href="'+esc(r.url)+'" target="_blank" rel="noopener" class="res-card">':'<div class="res-card">')+'<span class="r-ico"><i data-lucide="' + esc(r.icon) + '"></i></span><div><div class="r-t">' + esc(r.title) + '</div><div class="r-s">' + esc(r.type) + '</div></div>'+(/^https:\/\//i.test(r.url||'')?'</a>':'</div>'); }).join('');

    var currHtml = c.modules.map(function (m, mi) {
      var lis = m.lessons.map(function (l) {
        return '<div class="les-row"><i data-lucide="' + (l.type === 'framework' ? 'layout-template' : l.type === 'checklist' ? 'list-checks' : 'file-text') + '" class="les-ico"></i>' +
          '<span class="les-title">' + esc(l.title) + '</span>' +
          (l.free ? '<span class="les-free">Free preview</span>' : '') +
          '<span class="les-dur">' + esc(l.duration) + '</span></div>';
      }).join('');
      return '<div class="mod' + (mi === 0 ? ' open' : '') + '"><button class="mod-head" type="button">' +
        '<span class="mh-left"><span class="mh-num">' + (mi + 1) + '</span><span><h4>' + esc(m.title) + '</h4><span class="mh-meta">' + m.lessons.length + ' lessons</span></span></span>' +
        '<i data-lucide="chevron-down" class="chev"></i></button>' +
        '<div class="mod-body" ' + (mi === 0 ? 'style="max-height:600px;"' : '') + '><div>' + lis + '</div></div></div>';
    }).join('');

    var ctaLabel = enrolled ? 'Continue Learning' : c.access==='free'?'Enroll Free':'Request Access';
    var resumeLesson = firstUnfinished(c);

    root.innerHTML =
      '<section class="cd-hero"><div class="ac-wrap">' +
        '<div class="lesson-crumb"><a href="academy.html">Academy</a> &nbsp;/&nbsp; ' + esc(c.categoryName) + '</div>' +
        '<div class="cd-layout">' +
          '<div class="cd-main">' +
            '<span class="ac-pill"><span class="dot"></span> ' + esc(c.categoryName) + '</span>' +
            '<h1>' + esc(c.title) + '</h1>' +
            '<p class="cd-sub">' + esc(c.tagline) + '</p>' +
            '<div class="meta-row" style="display:flex;flex-wrap:wrap;gap:18px;margin-top:22px;">' +
              '<span class="ac-meta-item"><i data-lucide="signal"></i> ' + esc(c.levelName) + '</span>' +
              '<span class="ac-meta-item"><i data-lucide="clock"></i> ' + esc(c.duration) + '</span>' +
              '<span class="ac-meta-item"><i data-lucide="play-circle"></i> ' + totalL + ' lessons</span>' +
              (c.certification?'<span class="ac-meta-item"><i data-lucide="award"></i> Certificate eligible</span>':'') +
            '</div>' +

            '<div class="cd-section"><h2>Course overview</h2><p class="lead" style="font-size:1.08rem;line-height:1.7;">' + esc(c.overview) + '</p></div>' +
            '<div class="cd-section"><h2>What you will learn</h2><ul class="cd-learn-grid">' + learnHtml + '</ul></div>' +
            '<div class="cd-section"><h2>Who it is for</h2><ul class="cd-list">' + audHtml + '</ul></div>' +
            '<div class="cd-section"><h2>Outcomes you walk away with</h2><ul class="cd-list">' + outHtml + '</ul></div>' +
            '<div class="cd-section"><h2>Curriculum</h2><div class="curr-stats"><span>' + c.modules.length + ' modules</span><span>' + totalL + ' lessons</span><span>' + esc(c.duration) + '</span></div>' + currHtml + '</div>' +
            '<div class="cd-section"><h2>Your instructor</h2><div class="enrolled-card" style="grid-template-columns:auto 1fr;cursor:default;">' +
              '<div class="crs-instructor" style="margin:0;"><div class="av" style="width:64px;height:64px;font-size:1.6rem;">' + esc(A.instructor.avatar) + '</div></div>' +
              '<div><h3 style="margin-bottom:4px;">' + esc(A.instructor.name) + '</h3><div class="r-s" style="color:var(--primary);font-weight:700;margin-bottom:8px;">' + esc(A.instructor.title) + '</div><p style="font-size:.95rem;">' + esc(A.instructor.bio) + '</p></div>' +
            '</div></div>' +
            '<div class="cd-section"><h2>Resources included</h2><div class="res-grid">' + resHtml + '</div></div>' +
          '</div>' +

          '<aside><div class="enroll-card">' +
            '<div class="enroll-art">'+(/^https:\/\//i.test(c.cover_url)?'<img src="'+esc(c.cover_url)+'" alt="'+esc(c.title)+'">':'')+'<span class="ea-mark">' + esc(c.mark) + '</span>' + (enrolled ? '<span class="enrolled-tag"><i data-lucide="check"></i> Enrolled</span>' : '') + '</div>' +
            '<div class="enroll-inner">' +
              '<div class="price-block"><span class="price-now">' + (c.access==='free'?'Free':'$'+c.price) + '</span></div>' +
              '<p class="price-note">' + (c.access==='free'?'Learn at your own pace.':'Contact Nobir for purchase and access details.') + '</p>' +
              '<button class="btn btn-primary btn-lg" style="width:100%;" data-enroll="' + c.id + '">' + ctaLabel + ' <i data-lucide="arrow-right"></i></button>' +
              '<div class="ei-list">' +
                '<span><i data-lucide="infinity"></i> Self-paced learning</span>' +
                '<span><i data-lucide="smartphone"></i> Learn on any device</span>' +
                (c.resources.length?'<span><i data-lucide="download"></i> Included resources</span>':'') +
                (c.certification?'<span><i data-lucide="award"></i> Contact Nobir about certification</span>':'') +
              '</div>' +
              '<div class="enroll-trust"><i data-lucide="shield-check"></i> See the course access details above.</div>' +
            '</div>' +
          '</div></aside>' +
        '</div>' +
      '</div></section>';

    root.querySelectorAll('.cd-section').forEach(section=>{const list=section.querySelector('ul,.res-grid');if(list&&!list.children.length)section.hidden=true;});
    icons();

    // accordion
    root.querySelectorAll('.mod-head').forEach(function (h) {
      h.addEventListener('click', function () {
        var mod = h.closest('.mod'); var body = mod.querySelector('.mod-body');
        var open = mod.classList.toggle('open');
        body.style.maxHeight = open ? body.scrollHeight + 'px' : '0';
      });
    });
    // enroll button
    var eb = root.querySelector('[data-enroll]');
    eb.addEventListener('click', function () {
      if (isEnrolled(c.id)) window.location.href = 'learn.html?course=' + c.id + '&lesson=' + resumeLesson;
      else openGate(c.id, 'learn.html?course=' + c.id);
    });
  }

  /* ============================================================
     LEARN PAGE
     ============================================================ */
  function initLearn() {
    var params = new URLSearchParams(location.search);
    var cid = params.get('course');
    var c = courseById(cid);
    if (!c) { location.href = 'academy.html'; return; }
    if (!isEnrolled(cid)) { location.href = 'course.html?id=' + cid; return; }

    var fl = flatLessons(c);
    var lid = params.get('lesson') || (fl[0] && fl[0].lesson.id);
    var idx = -1; for (var i = 0; i < fl.length; i++) if (fl[i].lesson.id === lid) idx = i;
    if (idx < 0) idx = 0;
    var cur = fl[idx];
    if(!cur){location.replace('course.html?id='+encodeURIComponent(cid));return;}
    var prog = getProgress(cid);

    // sidebar
    var sb = document.getElementById('acSidebar');
    var pct = progressPct(c);
    var sideMods = c.modules.map(function (m, mi) {
      var items = m.lessons.map(function (l) {
        var done = !!prog[l.id]; var active = l.id === lid;
        return '<a class="ls-item' + (done ? ' done' : '') + (active ? ' active' : '') + '" href="learn.html?course=' + cid + '&lesson=' + l.id + '">' +
          '<span class="tick"><i data-lucide="check"></i></span>' +
          '<span class="it">' + esc(l.title) + '</span>' +
          '<span class="dur">' + esc(l.duration) + '</span></a>';
      }).join('');
      return '<div class="ls-mod"><div class="ls-mod-t">Module ' + (mi + 1) + ' · ' + esc(m.title) + '</div>' + items + '</div>';
    }).join('');
    sb.innerHTML =
      '<div class="ls-head"><a class="back" href="dashboard.html"><i data-lucide="arrow-left"></i> My Dashboard</a>' +
        '<h3>' + esc(c.title) + '</h3>' +
        '<div class="ls-progress"><div class="bar"><i id="acBar" style="width:' + pct + '%"></i></div><div class="lbl"><span id="acPctLbl">' + pct + '%</span> complete · ' + doneCount(c) + '/' + lessonCount(c) + ' lessons</div></div>' +
      '</div>' + sideMods;

    renderLesson(c, cur, idx, fl);
    icons();
  }

  function blockHtml(b) {
    switch (b.type) {
      case 'p': return '<p>' + esc(b.text) + '</p>';
      case 'h2': return '<h2>' + esc(b.text) + '</h2>';
      case 'h3': return '<h3>' + esc(b.text) + '</h3>';
      case 'divider': return '<hr class="lc-divider">';
      case 'quote': return '<blockquote class="lc-quote">' + esc(b.text) + '</blockquote>';
      case 'callout':
        var ic = { key: 'key-round', tip: 'lightbulb', warn: 'alert-triangle', info: 'info' }[b.variant] || 'info';
        return '<div class="callout ' + (['key','tip','warn','info'].includes(b.variant)?b.variant:'info') + '"><span class="co-ico"><i data-lucide="' + ic + '"></i></span><div class="co-body"><div class="co-title">' + esc(b.title) + '</div><p>' + esc(b.text) + '</p></div></div>';
      case 'framework':
        var rows = b.steps.map(function (s) { return '<div class="framework-row"><span class="fk">' + esc(s.k) + '</span><span class="fv">' + esc(s.v) + '</span></div>'; }).join('');
        return '<div class="framework"><div class="framework-h"><i data-lucide="layout-template"></i><span>' + esc(b.title) + '</span></div><div class="framework-rows">' + rows + '</div></div>';
      case 'takeaways':
        return '<div class="takeaways"><h4>Key takeaways</h4><ul>' + b.items.map(function (x) { return '<li><i data-lucide="check-circle-2"></i><span>' + esc(x) + '</span></li>'; }).join('') + '</ul></div>';
      case 'checklist':
        return '<div class="checklist">' + b.items.map(function (x) { return '<div class="check-item"><span class="box"><i data-lucide="check"></i></span><span class="ctxt">' + esc(x) + '</span></div>'; }).join('') + '</div>';
      case 'actions':
        return '<div class="action-steps">' + b.items.map(function (s) { return '<div class="action-step"><span class="as-num"></span><div class="as-body"><h4>' + esc(s.h) + '</h4><p>' + esc(s.p) + '</p></div></div>'; }).join('') + '</div>';
      default: return '';
    }
  }

  function renderLesson(c, cur, idx, fl) {
    var main = document.getElementById('acLesson');
    var l = cur.lesson;
    var key = c.id + '::' + l.id;
    var content = A.lessonContent[key];
    var bodyHtml;
    if (content) { bodyHtml = '<div class="lc">' + content.map(blockHtml).join('') + '</div>'; }
    else {
      bodyHtml = '<div class="lc"><p>' + esc(l.summary || 'A focused, practical lesson.') + '</p>' +
        '<div class="les-soon"><div class="ico"><i data-lucide="pen-line"></i></div>' +
        '<h3 style="margin-bottom:8px;">This lesson is being written</h3>' +
        '<p style="max-width:440px;margin:0 auto;">This lesson has no published body yet. Please return later or contact Nobir for details.</p></div></div>';
    }

    var prevL = idx > 0 ? fl[idx - 1].lesson : null;
    var nextL = idx < fl.length - 1 ? fl[idx + 1].lesson : null;
    var done = !!getProgress(c.id)[l.id];

    main.innerHTML =
      '<div class="lesson-inner">' +
        '<div class="lesson-crumb"><b>Module ' + (cur.mi + 1) + '</b> · ' + esc(cur.module.title) + ' · Lesson ' + (cur.li + 1) + '</div>' +
        '<h1 class="les-h">' + esc(l.title) + '</h1>' +
        '<div class="lesson-est"><i data-lucide="clock"></i> ' + esc(l.duration) + ' read</div>' +
        bodyHtml +
        '<div class="lesson-nav">' +
          (prevL ? '<a href="learn.html?course=' + c.id + '&lesson=' + prevL.id + '"><i data-lucide="arrow-left"></i> Previous</a>' : '<a class="disabled"><i data-lucide="arrow-left"></i> Previous</a>') +
          '<button class="btn ' + (done ? 'btn-ghost' : 'btn-primary') + ' mark-done" id="acMark"><i data-lucide="' + (done ? 'rotate-ccw' : 'check') + '"></i> ' + (done ? 'Mark as not done' : 'Mark complete') + '</button>' +
          (nextL ? '<a href="learn.html?course=' + c.id + '&lesson=' + nextL.id + '">Next <i data-lucide="arrow-right"></i></a>' : '<a href="dashboard.html">Finish <i data-lucide="flag"></i></a>') +
        '</div>' +
      '</div>';
    icons();

    if(window.NHStudent?.user)NHStudent.mountNotes(main.querySelector('.lesson-inner'),c._dbId,l._dbId);
    // interactive checklists (visual only, per session)
    main.querySelectorAll('.check-item').forEach(function (ci) { ci.addEventListener('click', function () { ci.classList.toggle('checked'); }); });

    // mark complete
    document.getElementById('acMark').addEventListener('click', async function () {
      var nowDone = !getProgress(c.id)[l.id];
      const button=document.getElementById('acMark');button.disabled=true;try{await markLesson(c.id,l.id,nowDone);}catch(e){button.disabled=false;let status=document.getElementById('progressStatus');if(!status){status=document.createElement('p');status.id='progressStatus';status.setAttribute('role','alert');button.parentElement.after(status);}status.textContent='Progress could not save. '+e.message;return;}
      // update sidebar tick
      var item = document.querySelector('.ls-item.active'); if (item) item.classList.toggle('done', nowDone);
      var pct = progressPct(c);
      var bar = document.getElementById('acBar'); if (bar) bar.style.width = pct + '%';
      var lbl = document.getElementById('acPctLbl'); if (lbl) lbl.textContent = pct + '%';
      var sl = document.querySelector('.ls-progress .lbl'); if (sl) sl.innerHTML = '<span id="acPctLbl">' + pct + '%</span> complete · ' + doneCount(c) + '/' + lessonCount(c) + ' lessons';
      // advance
      if (nowDone && idx < fl.length - 1) { window.location.href = 'learn.html?course=' + c.id + '&lesson=' + fl[idx + 1].lesson.id; }
      else { renderLesson(c, cur, idx, fl); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    });
    window.scrollTo({ top: 0 });
  }

  /* ============================================================
     DASHBOARD
     ============================================================ */
  function initDashboard() {
    var root = document.getElementById('acDash');
    var enr = getEnrollments();
    var ids = Object.keys(enr);
    var user = getUser();
    var greet = document.getElementById('acGreet');
    if (greet && user && user.name) greet.textContent = 'Welcome back, ' + user.name.split(' ')[0] + '.';

    var enrolledCourses = ids.map(courseById).filter(Boolean);
    var totalLessonsDone = 0, totalLessons = 0;
    enrolledCourses.forEach(function (c) { totalLessonsDone += doneCount(c); totalLessons += lessonCount(c); });
    var completed = enrolledCourses.filter(function (c) { return progressPct(c) === 100; }).length;

    var statsHtml =
      '<div class="dash-stat-row">' +
        '<div class="dash-stat"><div class="n">' + enrolledCourses.length + '</div><div class="l">Courses Enrolled</div></div>' +
        '<div class="dash-stat"><div class="n">' + totalLessonsDone + '</div><div class="l">Lessons Done</div></div>' +
        '<div class="dash-stat"><div class="n">' + completed + '</div><div class="l">Completed</div></div>' +
        '<div class="dash-stat"><div class="n">' + (totalLessons ? Math.round(totalLessonsDone / totalLessons * 100) : 0) + '%</div><div class="l">Overall Progress</div></div>' +
      '</div>';

    var listHtml;
    if (!enrolledCourses.length) {
      listHtml = '<div class="dash-empty"><div class="ico"><i data-lucide="graduation-cap"></i></div><h3 style="margin-bottom:8px;">You are not enrolled yet</h3><p style="max-width:420px;margin:0 auto 22px;">Pick a free course and start learning in under a minute.</p><a href="academy.html" class="btn btn-primary">Browse Courses <i data-lucide="arrow-right"></i></a></div>';
    } else {
      listHtml = enrolledCourses.map(function (c) {
        var pct = progressPct(c);
        var resume = firstUnfinished(c);
        return '<div class="enrolled-card" data-course-progress="'+pct+'">' +
          '<div class="enrolled-art">'+(/^https:\/\//i.test(c.cover_url)?'<img src="'+esc(c.cover_url)+'" alt="'+esc(c.title)+'" loading="lazy">':'')+'<span class="m">' + esc(c.mark) + '</span></div>' +
          '<div class="enrolled-mid"><h3>' + esc(c.title) + '</h3>' +
            '<div class="enrolled-prog"><i style="width:' + pct + '%"></i></div>' +
            '<div class="pl">' + pct + '% complete · ' + doneCount(c) + '/' + lessonCount(c) + ' lessons</div></div>' +
          '<div><a href="learn.html?course=' + c.id + '&lesson=' + resume + '" class="btn btn-primary">' + (pct === 0 ? 'Start' : pct === 100 ? 'Review' : 'Resume') + ' <i data-lucide="arrow-right"></i></a></div>' +
        '</div>';
      }).join('');
    }

    // resource library from enrolled courses
    var resItems = [];
    enrolledCourses.forEach(function (c) { (c.resources || []).forEach(function (r) { resItems.push({ r: r, c: c }); }); });
    var resHtml = resItems.length ? resItems.map(function (x) {
      return '<a class="res-card" href="learn.html?course=' + x.c.id + '"><span class="r-ico"><i data-lucide="' + esc(x.r.icon) + '"></i></span><div><div class="r-t">' + esc(x.r.title) + '</div><div class="r-s">' + esc(x.r.type) + ' · ' + esc(x.c.title) + '</div></div></a>';
    }).join('') : '<p style="color:var(--muted);">Resources from your enrolled courses will appear here.</p>';

    root.innerHTML =
      statsHtml +
      '<div class="ac-section" style="padding:36px 0 10px;"><h2 class="h-section grad-ink" style="font-size:1.7rem;">My Courses</h2></div>' +
      '<div class="learning-filters"><button type="button" class="btn btn-ghost" data-learning-filter="all">All courses</button><button type="button" class="btn btn-ghost" data-learning-filter="active">In progress</button><button type="button" class="btn btn-ghost" data-learning-filter="complete">Completed</button></div><div class="dash-grid">' + listHtml + '</div>' +
      '<div class="ac-section" style="padding:44px 0 10px;"><h2 class="h-section grad-ink" style="font-size:1.7rem;">Resource Library</h2></div>' +
      '<div class="res-grid">' + resHtml + '</div>';
    root.querySelectorAll('[data-learning-filter]').forEach(b=>b.onclick=()=>{root.querySelectorAll('[data-course-progress]').forEach(card=>{const p=Number(card.dataset.courseProgress);card.hidden=b.dataset.learningFilter==='complete'?p!==100:b.dataset.learningFilter==='active'?p===100:false;});});
    icons();
  }

  /* ============================================================
     LIVE COURSES FROM SUPABASE (CMS) - merged into A.courses so the
     existing hub / detail / learn / enroll logic works unchanged.
     ============================================================ */
  function levelName(l){ return ({ beginner:'Beginner', intermediate:'Intermediate', advanced:'Advanced', all:'All Levels' })[l] || 'All Levels'; }
  function lvlClass(l){ return ({ beginner:'lvl-beginner', intermediate:'lvl-intermediate', advanced:'lvl-advanced', all:'lvl-all' })[l] || 'lvl-all'; }

  // Convert an admin-authored lesson body (markdown-lite) into renderable blocks.
  function dbBlocks(content){
    var body = '';
    if (content) { if (Array.isArray(content)) return content; if (typeof content === 'object' && content.body != null) body = content.body; else if (typeof content === 'string') body = content; }
    if (!body) return null;
    var out = [];
    body.replace(/\r/g,'').split(/\n{2,}/).forEach(function (blk) {
      var t = blk.trim(); if (!t) return;
      if (/^#{1,4}\s+/.test(t)) out.push({ type: 'h2', text: t.replace(/^#{1,4}\s+/, '') });
      else if (/^[-*]\s+/.test(t)) out.push({ type: 'takeaways', items: t.split(/\n/).map(function (x){ return x.replace(/^[-*]\s+/, '').trim(); }).filter(Boolean) });
      else out.push({ type: 'p', text: t });
    });
    return out;
  }

  async function loadDbCourses(withContent){
    if(!window.sb){courseLoadError=true;return;}
    async function fetchAll(table,configure){let rows=[],offset=0;for(;;){let q=window.sb.from(table).select('*');if(configure)q=configure(q);const r=await q.range(offset,offset+499);if(r.error)throw r.error;rows.push(...r.data);if(r.data.length<500)return rows;offset+=500;}}
    async function related(table,key,ids){let rows=[];for(let i=0;i<ids.length;i+=100)rows.push(...await fetchAll(table,q=>q.in(key,ids.slice(i,i+100)).order(table==='course_lesson_content'?'lesson_id':'id')));return rows;}
    try{
      A.courses=[];A.lessonContent={};
      const courses=(await fetchAll('courses',q=>q.eq('status','published').order('sort_order').order('id'))).filter(c=>!c.published_at||new Date(c.published_at)<=new Date());
      if(!courses.length)return;const ids=courses.map(c=>c.id);
      const [mods,lessons]=await Promise.all([related('course_modules','course_id',ids),related('course_lessons','course_id',ids)]);
      mods.sort((a,b)=>Number(a.position)-Number(b.position));lessons.sort((a,b)=>Number(a.position)-Number(b.position));
      let contentMap={};
      if(withContent){const selected=courses.find(c=>c.slug===new URLSearchParams(location.search).get('course'));if(selected&&(selected.access==='free'||window.NHStudent?.has(selected.id))){const selectedLessons=lessons.filter(l=>l.course_id===selected.id);const contents=await related('course_lesson_content','lesson_id',selectedLessons.map(l=>l.id));contents.forEach(c=>contentMap[c.lesson_id]=c.content);}}
      for(const c of courses){const modules=mods.filter(m=>m.course_id===c.id).map(m=>({title:m.title,lessons:lessons.filter(l=>l.module_id===m.id).map(l=>{const id=l.slug||l.id;const blocks=dbBlocks(contentMap[l.id]);if(blocks)A.lessonContent[c.slug+'::'+id]=blocks;return {id,_dbId:l.id,title:l.title,duration:l.duration||'',type:l.type==='resource'?'framework':l.type==='download'?'checklist':'reading',free:!!l.is_free,summary:l.summary||''};})}));
       A.courses.push({id:c.slug,_db:true,_dbId:c.id,cover_url:c.cover_url||'',mark:c.mark||(c.title||'C').slice(0,2).toUpperCase(),title:c.title,tagline:c.tagline||'',overview:c.overview||'',category:c.category||'',categoryName:c.category||'Course',level:c.level||'all',levelName:levelName(c.level||'all'),duration:c.duration||'Self-paced',access:c.access||'free',price:Number(c.price||0),originalPrice:c.original_price==null?null:Number(c.original_price),featured:!!c.featured,certification:!!c.certification,learn:Array.isArray(c.learn)?c.learn:[],audience:Array.isArray(c.audience)?c.audience:[],outcomes:Array.isArray(c.outcomes)?c.outcomes:[],resources:Array.isArray(c.resources)?c.resources:[],modules});
      }
    }catch(e){courseLoadError=true;console.warn('Academy content could not load:',e.message);}
  }

  // Append live DB course cards to the hub catalog grid (matches static markup).
  function appendDbCards(){
    var grid = document.querySelector('.crs-grid'); if (!grid) return;
    grid.replaceChildren();
    if(!A.courses.length){grid.innerHTML='<p class="content-state" role="status">'+(courseLoadError?'Courses could not load. Please refresh to try again.':'New courses are on the way. Join the newsletter for updates.')+'</p>';return;}
    A.courses.forEach(function (c) {
      if (!c._db) return;
      if(Array.from(grid.children).some(n=>n.dataset.courseCard===c.id))return;
      var priceHtml = (c.access === 'free')
        ? '<span class="now"><span class="free">FREE</span></span>' + (c.originalPrice>0?'<span class="was">$'+c.originalPrice+'</span>':'')
        : '<span class="now">' + (c.price?'$'+c.price:'Request access') + '</span>';
      var card = document.createElement('div');
      card.className = 'crs-card'; card.setAttribute('data-course-card', c.id);
      card.innerHTML =
        '<a href="course.html?id=' + encodeURIComponent(c.id) + '" style="text-decoration:none;color:inherit;display:block;">' +
          '<div class="crs-thumb">' + (/^https:\/\//i.test(c.cover_url)?'<img src="'+esc(c.cover_url)+'" alt="'+esc(c.title)+'" loading="lazy" decoding="async">':'') + '<span class="t-cat">' + esc(c.categoryName) + '</span>' + (c.access === 'free' ? '<span class="t-free">Free</span>' : '') + '<span class="t-mark">' + esc(c.mark) + '</span></div></a>' +
        '<div class="crs-body">' +
          '<a href="course.html?id=' + encodeURIComponent(c.id) + '" style="text-decoration:none;color:inherit;"><h3>' + esc(c.title) + '</h3></a>' +
          '<p class="course-tagline">'+esc(c.tagline)+'</p><div class="crs-instructor"><span class="av">N</span><span>' + esc(A.instructor.name) + '</span><span class="crs-level ' + lvlClass(c.level) + '" style="margin-left:auto;">' + esc(c.levelName) + '</span></div>' +
          '<div class="crs-meta"><span class="m"><i data-lucide="clock"></i> ' + esc(c.duration) + '</span><span class="m"><i data-lucide="play-circle"></i> ' + lessonCount(c) + ' lessons</span>'+(c.certification?'<span class="m"><i data-lucide="award"></i> Certificate</span>':'')+'</div>' +
          '<div class="crs-foot"><div class="crs-price">' + priceHtml + '</div><button class="btn btn-primary" data-enroll="' + c.id + '" style="padding:10px 18px;font-size:.85rem;">' + (c.access === 'free' ? 'Enroll Free' : 'Request Access') + ' <i data-lucide="arrow-right"></i></button></div>' +
        '</div>';
      grid.appendChild(card);
    });
    icons();
  }

  /* ---------------- boot ---------------- */
  document.addEventListener('DOMContentLoaded', function () {
    var page = document.body.getAttribute('data-ac');
    ensureGate();
    // Load live CMS courses first (content only needed on the lesson player), then render.
    Promise.resolve(window.NHStudent?.ready).then(()=>loadDbCourses(page === 'learn')).then(function () {
      if(window.NHStudent?.user){K_ENROLL='nh_enrollments_'+NHStudent.user.id;K_PROG='nh_progress_'+NHStudent.user.id;K_USER='nh_user_'+NHStudent.user.id;const enrollments={},progress={};A.courses.forEach(c=>{if(NHStudent.has(c._dbId))enrollments[c.id]={at:Date.now()};progress[c.id]={};flatLessons(c).forEach(x=>{if(NHStudent.progress.some(p=>p.lesson_id===x.lesson._dbId&&p.completed))progress[c.id][x.lesson.id]=true;});});write(K_ENROLL,enrollments);write(K_PROG,progress);}
      if(NHStudent?.error){const note=document.createElement('p');note.className='content-state';note.textContent='Your account could not sync. Refresh before continuing. '+NHStudent.error.message;document.querySelector('main').prepend(note);}
      if(document.getElementById('studentProfile'))NHProfile.mount(document.getElementById('studentProfile'));
      if (page === 'hub') {initHub(); document.dispatchEvent(new CustomEvent('nh:courses-ready'));}
      else if (page === 'detail') initDetail();
      else if (page === 'learn') initLearn();
      else if (page === 'dashboard') initDashboard();
    });
  });
})();

document.addEventListener('nh:courses-ready',function(){
 const search=document.getElementById('courseSearch'),category=document.getElementById('courseCategory'),level=document.getElementById('courseLevel');if(!search)return;
 const courses=window.ACADEMY.courses;category.replaceChildren(new Option('All topics',''),...[...new Set(courses.map(c=>c.category).filter(Boolean))].sort().map(c=>new Option(c,c)));
 function filter(){let count=0;document.querySelectorAll('[data-course-card]').forEach(card=>{const c=courses.find(c=>c.id===card.dataset.courseCard);card.hidden=!!(!c||(category.value&&c.category!==category.value)||(level.value&&c.level!==level.value)||(search.value&&!((c.title+' '+c.tagline).toLowerCase().includes(search.value.toLowerCase()))));if(!card.hidden)count++;});let note=document.getElementById('courseFilterStatus');if(!note){note=document.createElement('p');note.id='courseFilterStatus';note.setAttribute('role','status');document.querySelector('.crs-grid').after(note);}note.textContent=count?count+' courses available':courses.length?'No courses match your search.':'';}
 [search,category,level].forEach(n=>n.addEventListener(n===search?'input':'change',filter));filter();
});
