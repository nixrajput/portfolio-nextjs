import { redirect } from "next/navigation";
import { auth } from "@/auth";

/** Every page under `src/app/admin` awaits this first: Next renders a page beside its layout. */
export async function requireAdminPage(): Promise<void> {
  const session = await auth();
  if (!session?.user) redirect("/login");
}
