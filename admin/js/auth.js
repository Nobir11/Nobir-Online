/*
=====================================================================
  NOBIR HOSSEN PLATFORM | AUTH ARCHITECTURE (invite-only)
  Thin wrapper over Supabase Auth. Exposes window.NHAuth.
  Public sign-up is DISABLED (server + dashboard). Accounts are
  created only by an admin via the admin-invite Edge Function.
  Users can: log in, reset password, accept an invitation.
  Loaded AFTER js/supabase.js.
=====================================================================
*/
(function () {
  'use strict';
  var sb = window.sb;
  if (!sb) { console.error('[auth] window.sb missing. Load js/supabase.js first.'); return; }

  var NHAuth = {
    /* ---------- Login ---------- */
    signInEmail: function (email, password) {
      return sb.auth.signInWithPassword({ email: email, password: password });
    },
    signOut: function () { return sb.auth.signOut(); },

    /* ---------- Password reset ---------- */
    resetPassword: function (email) {
      return sb.auth.resetPasswordForEmail(email, {
        redirectTo: location.origin + '/update-password.html'
      });
    },
    // Used on update-password.html (reset) and accept-invite.html (invitation)
    updatePassword: function (newPassword) {
      return sb.auth.updateUser({ password: newPassword });
    },

    /* ---------- Admin: invite / create a user (admin-only) ----------
       Calls the secure server-side Edge Function. Only works when the
       caller's session is an admin; the function enforces that too.
       role: 'admin' | 'editor' | 'student' | 'member'
    */
    inviteUser: async function (email, fullName, role) {
      const result=await sb.functions.invoke('admin-invite', {
        body: {
          email: email,
          full_name: fullName || '',
          role: role || 'student',
          redirectTo: location.origin + '/accept-invite.html'
        }
      });
      if(result.error){let message=result.error.message;try{const body=await result.error.context?.json();message=body?.error||body?.message||message;}catch{}if(/Failed to send|Failed to fetch/i.test(message))message='Cannot reach the invitation service. Deploy admin-invite and configure ADMIN_ORIGINS for this admin domain.';result.error={message};}return result;
    },

    /* ---------- Session / profile ---------- */
    getSession: function () { return sb.auth.getSession(); },
    getUser: function () { return sb.auth.getUser(); },
    getProfile: function () {
      return sb.auth.getUser().then(function (res) {
        var user = res && res.data && res.data.user;
        if (!user) return { data: null, error: { message: 'Not signed in' } };
        return sb.from('profiles').select('*').eq('id', user.id).single();
      });
    },
    isAdmin: function () {
      return NHAuth.getProfile().then(function (res) {
        return !!(res && res.data && res.data.role === 'admin');
      });
    },
    onChange: function (cb) { return sb.auth.onAuthStateChange(cb); },

    /* ---------- Guard ---------- */
    requireAdmin: function (loginUrl) {
      loginUrl = loginUrl || 'login.html';
      return NHAuth.getProfile().then(function (res) {
        var profile = res && res.data;
        if (!profile || profile.role !== 'admin') {
          location.replace(loginUrl + '?denied=1');
          return null;
        }
        return profile;
      }).catch(function () { location.replace(loginUrl); return null; });
    }
  };

  window.NHAuth = NHAuth;
})();
