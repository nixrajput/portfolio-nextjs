import type { BrowserContext } from "@playwright/test";
import { encode } from "next-auth/jwt";

/** A session cookie as Auth.js makes it, with the dummy secret of the test run. No GitHub. */
export async function signInAsAdmin(context: BrowserContext): Promise<void> {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  const name = "authjs.session-token";
  const value = await encode({
    token: { name: "zz Admin", email: "zz-dummy-admin@example.test", sub: "zz-dummy" },
    secret,
    salt: name,
  });
  await context.addCookies([
    { name, value, domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" },
  ]);
}
