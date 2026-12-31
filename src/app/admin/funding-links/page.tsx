import { db } from "@/db/client";
import { fundingLinks } from "@/db/schema";
import { requireAdminPage } from "@/lib/admin-page";
import { isSectionHidden } from "@/lib/section-hidden";
import { FundingList } from "@/components/admin/lists/FundingList";

export const dynamic = "force-dynamic";

export default async function FundingLinksPage() {
  await requireAdminPage();
  const [rows, hidden] = await Promise.all([
    db.select().from(fundingLinks).orderBy(fundingLinks.order),
    isSectionHidden("support"),
  ]);
  return <FundingList rows={rows} hidden={hidden} />;
}
