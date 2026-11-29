/**
 * `__session` is the only cookie Firebase Hosting forwards to server code,
 * so we use that name to stay deployable on both Vercel and Firebase App Hosting.
 */
export const SESSION_COOKIE = "__session";

/** 5 days — short enough for shared gate tablets, long enough to avoid daily logins. */
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 5;

/** Firebase recommends only minting session cookies from a recent sign-in. */
export const MAX_SIGN_IN_AGE_SECONDS = 5 * 60;
