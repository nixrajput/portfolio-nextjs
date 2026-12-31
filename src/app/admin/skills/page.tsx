import { db } from "@/db/client";
import { skills } from "@/db/schema";
import { requireAdminPage } from "@/lib/admin-page";
import { isSectionHidden } from "@/lib/section-hidden";
import { SkillList } from "@/components/admin/lists/SkillList";

export const dynamic = "force-dynamic";

export default async function SkillsPage() {
  await requireAdminPage();
  const [rows, hidden] = await Promise.all([
    db.select().from(skills).orderBy(skills.order),
    isSectionHidden("skills"),
  ]);
  return <SkillList rows={rows} hidden={hidden} />;
}
