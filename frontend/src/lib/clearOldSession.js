// The web app that used to live at this address let people sign in and get
// replies. It is retired: the site is now a landing page, Terms and Privacy.
// This removes what that app left in the browser, so nobody stays signed in
// to something that no longer exists. It runs once on every load, before
// anything is drawn, and it is safe to run when there is nothing to remove.

// The old app's own keys.
const OLD_LOCAL_KEYS = ['lovli_jwt']; // the sign in token
const OLD_SESSION_KEYS = ['lovli_oauth_state', 'lovli_oauth_redirect_uri'];

// The old app's analytics script kept its state under keys that start with
// this prefix, in both stores, and in one cookie named for its project key.
const OLD_ANALYTICS_PREFIX = 'ph_';
const OLD_ANALYTICS_COOKIE = 'ph_phc_xAvL2Iq4tFmANRE7kzbKwaSqp1HJjN7x48s3vr0CMjs_posthog';

function clearStore(store, keys) {
  keys.forEach((key) => store.removeItem(key));
  // Collect first: removing while walking the store shifts its indexes.
  const leftovers = [];
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i);
    if (key && key.startsWith(OLD_ANALYTICS_PREFIX)) leftovers.push(key);
  }
  leftovers.forEach((key) => store.removeItem(key));
}

// A cookie can only be removed by naming the domain it was set on, and the
// script may have set it on this host or on a parent domain. Try each one.
function clearCookie(name) {
  const expired = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
  document.cookie = expired;
  const labels = window.location.hostname.split('.');
  for (let i = 0; i < labels.length - 1; i += 1) {
    const domain = labels.slice(i).join('.');
    document.cookie = `${expired}; domain=${domain}`;
    document.cookie = `${expired}; domain=.${domain}`;
  }
}

export function clearOldSession() {
  // Each store on its own: a browser that blocks one (private mode, a strict
  // cookie setting) must not stop the others from being cleared.
  try {
    clearStore(window.localStorage, OLD_LOCAL_KEYS);
  } catch {
    /* storage blocked: nothing was kept there */
  }
  try {
    clearStore(window.sessionStorage, OLD_SESSION_KEYS);
  } catch {
    /* storage blocked: nothing was kept there */
  }
  try {
    clearCookie(OLD_ANALYTICS_COOKIE);
  } catch {
    /* cookies blocked: nothing was kept there */
  }
}
