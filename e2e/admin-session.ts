import { expect, type BrowserContext, type Page } from "@playwright/test";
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

/**
 * Waits for the scripts of an admin page. A form is inert until React hears it, and what is typed
 * or chosen before that is lost.
 */
export async function awake(page: Page): Promise<void> {
  await expect(page.locator(".admin .side .pill")).toBeAttached();
  await expect(page.locator("form[inert]")).toHaveCount(0);
}
