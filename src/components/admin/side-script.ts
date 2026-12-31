export const SIDE_KEY = "admin:sidebar-collapsed";

/** Runs before paint, or a collapsed sidebar shows wide first. */
export const SIDE_SCRIPT = `try{if(localStorage.getItem('${SIDE_KEY}')==='1')document.documentElement.dataset.side='slim'}catch(e){}`;
