import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { requireAdminPage } from "@/lib/admin-page";
import { experiences, faqs, fundingLinks, profile, projects, services, skills } from "@/db/schema";
import { SectionSwitches } from "@/components/admin/settings/SectionSwitches";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requireAdminPage();

  const [[row], ...counts] = await Promise.all([
    db.select({ sectionVisibility: profile.sectionVisibility }).from(profile).limit(1),
    db.$count(skills),
    db.$count(experiences),
    db.$count(projects, eq(projects.hidden, false)),
    db.$count(services),
    db.$count(fundingLinks),
    db.$count(faqs),
  ]);
  // The home page leaves these out when they have nothing to show.
  const lists = ["skills", "experience", "projects", "services", "support", "faq"];

  return (
    <SectionSwitches
      saved={row?.sectionVisibility ?? {}}
      empty={lists.filter((_, i) => counts[i] === 0)}
    />
  );
}
