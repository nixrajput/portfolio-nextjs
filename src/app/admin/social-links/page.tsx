import { db } from "@/db/client";
import { socialLinks } from "@/db/schema";
import { requireAdminPage } from "@/lib/admin-page";
import { isSectionHidden } from "@/lib/section-hidden";
import { SocialList } from "@/components/admin/lists/SocialList";

export const dynamic = "force-dynamic";

export default async function SocialLinksPage() {
  await requireAdminPage();
  const [rows, hidden] = await Promise.all([
    db.select().from(socialLinks).orderBy(socialLinks.order),
    isSectionHidden("contact"),
  ]);
  return <SocialList rows={rows} hidden={hidden} />;
}
