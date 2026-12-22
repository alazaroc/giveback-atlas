/** localStorage key of the remembered signed-in person (see me.ts). */
export const ME_KEY = "giveback-me-v1";

/**
 * Runs before the first paint (inlined in the root layout): marks the page as signed in or out, so CSS shows the
 * right header at once, and sends a signed-in visitor from the home page to their own profile.
 */
export const AUTH_BOOT_SCRIPT = `try{var m=localStorage.getItem(${JSON.stringify(ME_KEY)});document.documentElement.dataset.auth=m?"in":"out";if(m&&location.pathname==="/"&&!/[?&]deleted=/.test(location.search))location.replace("/dashboard")}catch(e){}`;
