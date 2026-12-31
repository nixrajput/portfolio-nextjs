import { db } from "@/db/client";
import { requireAdminPage } from "@/lib/admin-page";
import { taglines } from "@/db/schema";
import { TaglineList } from "@/components/admin/taglines/TaglineList";

export const dynamic = "force-dynamic";

export default async function TaglinesPage() {
  await requireAdminPage();
  const rows = await db.select().from(taglines).orderBy(taglines.order);
  return (
    <TaglineList
      rows={rows.map(({ id, text, active, order }) => ({ id, text, active, order: order ?? 0 }))}
    />
  );
}
