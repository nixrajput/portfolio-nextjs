import type { BrowserContext } from "@playwright/test";
import { encode } from "next-auth/jwt";

// Only for tests: a server on localhost with the dummy secret of CI takes this cookie, no other does.
const SECRET = "ci-dummy-secret";
const COOKIE = "authjs.session-token";

export async function signInAsAdmin(context: BrowserContext): Promise<void> {
  const value = await encode({
    secret: SECRET,
    salt: COOKIE,
    token: { sub: "zz-dummy-admin", name: "Dummy Admin", email: "zz-dummy-admin@example.test" },
  });
  await context.addCookies([
    { name: COOKIE, value, domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}
