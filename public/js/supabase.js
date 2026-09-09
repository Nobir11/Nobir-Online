/*
=====================================================================
  NOBIR HOSSEN PLATFORM | SUPABASE CLIENT (Phase 1 foundation)
  Loaded AFTER the supabase-js CDN script. Exposes window.sb.
  The publishable key is safe to ship in the browser: all access is
  governed by Row Level Security policies in the database.
  Requires:  <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
=====================================================================
*/
(function () {
  'use strict';
  window.SUPABASE_CONFIG = {
    url: 'https://gqsvmezrpvcstugbivud.supabase.co',
    publishableKey: 'sb_publishable_bj0vvqoTDI7XDFi2lA8Hgg_gmH3n6rD',
    bucket: 'uploads'
  };

  if (!window.supabase || !window.supabase.createClient) {
    console.error('[supabase] supabase-js CDN not loaded. Add the CDN <script> before js/supabase.js');
    return;
  }

  // Admin-sent invitations cannot carry the recipient browser's PKCE verifier.
  // Accept implicit invitation/recovery tokens only on explicit account callback pages.
  var callback = new URLSearchParams(location.hash.slice(1));
  var isTokenCallback = /\/(account|accept-invite|update-password)(?:\.html)?\/?$/.test(location.pathname)
    && ['invite','recovery'].indexOf(callback.get('type')) !== -1
    && callback.has('access_token') && callback.has('refresh_token');
  window.sb = window.supabase.createClient(
    window.SUPABASE_CONFIG.url,
    window.SUPABASE_CONFIG.publishableKey,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,   // handles email-confirm + OAuth + reset redirects
        flowType: isTokenCallback ? 'implicit' : 'pkce'
      }
    }
  );
})();
