import { db } from "@/db/client";
import { faqs } from "@/db/schema";
import { requireAdminPage } from "@/lib/admin-page";
import { isSectionHidden } from "@/lib/section-hidden";
import { FaqList } from "@/components/admin/lists/FaqList";

export const dynamic = "force-dynamic";

export default async function FaqsPage() {
  await requireAdminPage();
  const [rows, hidden] = await Promise.all([
    db.select().from(faqs).orderBy(faqs.order),
    isSectionHidden("faq"),
  ]);
  return <FaqList rows={rows} hidden={hidden} />;
}
