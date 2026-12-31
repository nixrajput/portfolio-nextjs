import { ArrowLeft } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signIn, auth } from "@/auth";
import { LoginButton, LoginTide } from "@/components/admin/LoginParts";
import { Note } from "@/components/admin/kit/Note";
import { WELCOME_COOKIE } from "@/components/admin/welcome";
import { Logo } from "@/components/brand/Logo";
import { AppearanceMenu } from "@/components/navbar/AppearanceMenu";
import { SITE } from "@/lib/seo/site";
import "@/styles/bar.css";
import "@/styles/admin.css";
import "@/styles/login.css";

// Admin sign-in page: keep it out of the index, and override the canonical so
// it points at /login rather than inheriting the root layout's "/" (which would
// wrongly claim the homepage as this page's canonical).
export const metadata = {
  title: "Login",
  robots: { index: false },
  alternates: { canonical: "/login" },
};

const Giant = () => (
  <p className="giant" aria-hidden>
    {SITE.name.split(" ").map((word) => (
      <span key={word}>{word}</span>
    ))}
  </p>
);

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; out?: string }>;
}) {
  const session = await auth();
  if (session?.user) redirect("/admin");
  const { error, out } = await searchParams;

  async function login() {
    "use server";
    (await cookies()).set(WELCOME_COOKIE, "1", { path: "/", maxAge: 600, sameSite: "lax" });
    await signIn("github", { redirectTo: "/admin" });
  }

  return (
    <div className="admin login">
      <header className="bar on">
        <div className="ground" aria-hidden />
        <div className="row">
          <Link className="logo" href="/" aria-label="Home">
            <Logo />
          </Link>
          <span className="tools">
            <AppearanceMenu />
          </span>
        </div>
      </header>
      <Giant />
      <div className="gate">
        <div className="gate-card">
          <div className="gate-top">
            <Logo />
            <b>Admin</b>
          </div>
          <h1>Welcome back</h1>
          {error ? (
            <Note
              title="We couldn't log you in"
              text={
                error === "AccessDenied"
                  ? "Only the owner of this site can log in. Use the owner's GitHub account."
                  : "Something went wrong. Try again."
              }
            />
          ) : (
            <p className="say">
              {out === undefined ? "Log in to change what your site shows." : "You are logged out."}
            </p>
          )}
          <form action={login}>
            <LoginButton />
          </form>
          <p className="only">Only the owner&apos;s GitHub account can log in.</p>
        </div>
        <Link className="link wet" href="/">
          <ArrowLeft className="i" aria-hidden />
          Back to the site
        </Link>
      </div>
      <LoginTide>
        <Giant />
      </LoginTide>
    </div>
  );
}
