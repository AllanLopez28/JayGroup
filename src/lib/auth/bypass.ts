// TEMPORARY: login is switched off for the resident portal and the staff panel
// so every route can be opened directly (demo / review). Set to `false` to
// restore the sign-in requirement everywhere. Safe to import on client and server.
export const AUTH_BYPASS = true;

/** Identity used when AUTH_BYPASS is on and there is no real session. */
export const BYPASS_RESIDENT_SESSION_ID = "00000000-0000-4000-8000-000000000000";
export const BYPASS_RESIDENT_EMAIL = "resident@demo.local";
export const BYPASS_ADMIN_EMAIL = "admin@jaygroupny.com";
