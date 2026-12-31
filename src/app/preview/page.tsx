import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { PreviewHome } from "@/components/preview/PreviewHome";
import { loadHome } from "@/lib/home-data";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Preview",
  robots: { index: false, follow: false },
  alternates: { canonical: "/preview" },
};

/** The home page with its hidden sections, for the frame in the admin panel (SiteFrame). */
export default async function PreviewPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  return <PreviewHome data={await loadHome({ hidden: true })} />;
}
