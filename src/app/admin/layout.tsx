import { count, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { db } from "@/db/client";
import { testimonials } from "@/db/schema";
import { SIDE_SCRIPT } from "@/components/admin/side-script";
import "@/styles/bar.css";
import "@/styles/admin.css";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await auth();
  // signIn callback already blocks non-admins; if there's no session, gate it.
  if (!session?.user) {
    redirect("/login");
  }

  // The count beside "Testimonials". Without it the panel still opens, and the page says why.
  const waiting = await db
    .select({ n: count() })
    .from(testimonials)
    .where(eq(testimonials.status, "pending"))
    .then(
      ([row]) => row?.n ?? 0,
      (error: unknown) => {
        console.error("Could not count the waiting testimonials:", error);
        return 0;
      },
    );

  async function logout() {
    "use server";
    await signOut({ redirectTo: "/login?out" });
  }

  return (
    <>
      {/* Before paint, or the sidebar shows wide and then folds. */}
      <script dangerouslySetInnerHTML={{ __html: SIDE_SCRIPT }} />
      <AdminShell
        userName={session.user.name ?? session.user.email ?? "Admin"}
        userImage={session.user.image ?? null}
        waiting={waiting}
        logoutAction={logout}
      >
        {children}
      </AdminShell>
    </>
  );
}
