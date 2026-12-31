import { db } from "@/db/client";
import { experiences } from "@/db/schema";
import { requireAdminPage } from "@/lib/admin-page";
import { isSectionHidden } from "@/lib/section-hidden";
import { ExperienceList } from "@/components/admin/lists/ExperienceList";

export const dynamic = "force-dynamic";

export default async function ExperiencesPage() {
  await requireAdminPage();
  const [rows, hidden] = await Promise.all([
    db.select().from(experiences).orderBy(experiences.order),
    isSectionHidden("experience"),
  ]);
  return <ExperienceList rows={rows} hidden={hidden} />;
}
