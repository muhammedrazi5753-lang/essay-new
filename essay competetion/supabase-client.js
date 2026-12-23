/**
 * Shared Supabase Client Helper
 * Loaded by index.html, admin.html, and judge.html
 * Uses @supabase/supabase-js v2 from CDN when configured in config.js.
 */

(function () {
  "use strict";

  const CFG = window.COMPETITION_CONFIG || COMPETITION_CONFIG;
  let client = null;

  function isConfigured() {
    return Boolean(
      CFG.supabaseUrl &&
        CFG.supabaseUrl.trim() &&
        CFG.supabaseAnonKey &&
        CFG.supabaseAnonKey.trim() &&
        !CFG.supabaseUrl.includes("YOUR_PROJECT_ID") &&
        window.supabase &&
        typeof window.supabase.createClient === "function"
    );
  }

  function getClient() {
    if (!isConfigured()) return null;
    if (!client) {
      client = window.supabase.createClient(
        CFG.supabaseUrl.trim(),
        CFG.supabaseAnonKey.trim()
      );
    }
    return client;
  }

  async function getMyRole() {
    const sb = getClient();
    if (!sb) return null;
    const { data, error } = await sb.rpc("get_my_role");
    if (error) return null;
    return data;
  }

  async function getMyProfile() {
    const sb = getClient();
    if (!sb) return null;
    const {
      data: { user }
    } = await sb.auth.getUser();
    if (!user) return null;
    const { data } = await sb
      .from("user_roles")
      .select("role, display_name")
      .eq("user_id", user.id)
      .maybeSingle();
    return {
      user,
      role: data?.role || null,
      displayName: data?.display_name || user.email
    };
  }

  async function createSignedFileUrl(filePath, expiresInSeconds = 900) {
    const sb = getClient();
    if (!sb || !filePath) return null;
    const { data, error } = await sb.storage
      .from("essay-files")
      .createSignedUrl(filePath, expiresInSeconds);
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  }

  window.SSB = {
    isConfigured,
    getClient,
    getMyRole,
    getMyProfile,
    createSignedFileUrl
  };
})();
