// Apart from schemas.ts, so that the forms do not load zod for them. The preview frame has the same
// limits: a draft over one of them would stop it.
/** A name, a role, the line above the name. */
export const LINE_MAX = 200;
export const BIO_MAX = 20_000;
export const ROLES_MAX = 50;
export const TAGLINE_MAX = 40;
/** The tags that come from the topics of GitHub. He can add more in the editor. */
export const TAGS_MAX = 5;
/** The name of a repository on GitHub. "." and ".." would lead to another address. */
export const REPO_NAME = /^(?!\.{1,2}$)[\w.-]+$/;

// Vercel refuses a request over 4.5 MB before our code runs, and the form around the file counts too.
const PICTURE_MAX_MB = 4;
export const PICTURE_MAX = PICTURE_MAX_MB * 1024 * 1024;
export const PICTURE_LIMIT = `under ${PICTURE_MAX_MB} MB`;
export const PICTURE_TOO_LARGE = `Choose a picture ${PICTURE_LIMIT}.`;
