/**
 * What happens when an admin finishes signing in.
 * The admin panel is a modal that blocks the app, so it is NEVER opened automatically: the admin enters the app
 * like everyone else and opens "Admin Paneli" from the sidebar when needed (İsmail Bey, 26 Kasım 2026).
 */
export function adminSignInEntry(): { enterApp: true; welcome: false; upsell: false; openAdminPanel: false } {
  return { enterApp: true, welcome: false, upsell: false, openAdminPanel: false };
}
