import { db } from "@/db/client";
import { services } from "@/db/schema";
import { requireAdminPage } from "@/lib/admin-page";
import { isSectionHidden } from "@/lib/section-hidden";
import { ServiceList } from "@/components/admin/lists/ServiceList";

export const dynamic = "force-dynamic";

export default async function ServicesPage() {
  await requireAdminPage();
  const [rows, hidden] = await Promise.all([
    db.select().from(services).orderBy(services.order),
    isSectionHidden("services"),
  ]);
  return <ServiceList rows={rows} hidden={hidden} />;
}
