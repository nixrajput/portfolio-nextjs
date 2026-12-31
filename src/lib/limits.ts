// Apart from schemas.ts, so that the forms do not load zod for them. The preview frame has the same
// limits: a draft over one of them would stop it.
/** A name, a role, the line above the name. */
export const LINE_MAX = 200;
export const BIO_MAX = 20_000;
export const ROLES_MAX = 50;
export const TAGLINE_MAX = 40;
