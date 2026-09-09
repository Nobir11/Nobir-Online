/*
=====================================================================
  NOBIR HOSSEN PLATFORM | ADMIN DASHBOARD CONTROLLER (Phase 1)
  Permissions guard + live DB connection counts + nav + sign out.
=====================================================================
*/
(function () {
  'use strict';
  if (window.lucide) lucide.createIcons();

  var $ = function (id) { return document.getElementById(id); };
  var sb = window.sb;

  // --- Mobile sidebar + "coming soon" nav stubs (no broken links) ---
  var side = $('side'), burger = $('burger');
  if (burger) burger.addEventListener('click', function () { side.classList.toggle('open'); });
  document.querySelectorAll('.adm-nav a[data-soon]').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); alert(a.getAttribute('data-soon') + ' management arrives in Phase 2. The backend it will use is already live.'); });
  });
  if ($('signout')) $('signout').addEventListener('click', function () {
    NHAuth.signOut().then(function () { location.replace('login.html'); });
  });
  if ($('kUrl')) $('kUrl').textContent = (window.SUPABASE_CONFIG && window.SUPABASE_CONFIG.url || '').replace('https://', '');

  function connOk() {
    var pill = $('connPill');
    if (pill) { pill.innerHTML = '<i data-lucide="check" style="width:14px;height:14px;"></i> Connected'; pill.style.background = 'rgba(16,185,129,.1)'; pill.style.color = '#0a7c4a'; pill.style.borderColor = 'rgba(16,185,129,.25)'; }
    if ($('kAuth')) $('kAuth').innerHTML = '<span class="dot-ok">●</span> Active session';
    if ($('kDb')) $('kDb').innerHTML = '<span class="dot-ok">●</span> Enabled';
    if (window.lucide) lucide.createIcons();
  }

  function count(table, elId) {
    return sb.from(table).select('*', { count: 'exact', head: true }).then(function (res) {
      var el = $(elId); if (el) el.textContent = res.error ? '-' : (res.count == null ? 0 : res.count);
      return res;
    }).catch(function () { var el = $(elId); if (el) el.textContent = '-'; });
  }

  // --- Permission guard, then load the dashboard ---
  NHAuth.requireAdmin('login.html').then(function (profile) {
    if (!profile) return; // redirected to login
    var who = (profile.full_name || profile.email || 'Admin');
    if ($('uEmail')) $('uEmail').textContent = profile.email || who;
    if ($('uAv')) $('uAv').textContent = (who.charAt(0) || 'N').toUpperCase();
    connOk();

    // Live counts prove the database connection + RLS admin permissions.
    count('leads', 'cLeads');
    count('enrollments', 'cEnroll');
    count('courses', 'cCourses');
    count('profiles', 'cProfiles');
    count('blogs', 'cBlogs');
    count('products', 'cProducts');
    count('course_modules', 'cModules');
    count('course_lessons', 'cLessons');
  });
})();
