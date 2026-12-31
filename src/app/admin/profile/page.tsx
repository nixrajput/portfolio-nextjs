import { db } from "@/db/client";
import { requireAdminPage } from "@/lib/admin-page";
import { profile } from "@/db/schema";
import { ProfileForm } from "@/components/admin/profile/ProfileForm";

export const dynamic = "force-dynamic";

export default async function ProfileEditor() {
  await requireAdminPage();

  // Profile is a singleton - read the first row (its serial id can drift after
  // a reseed, so don't filter by a hardcoded id).
  const [row] = await db.select().from(profile).limit(1);

  return (
    <>
      <p className="label">
        <span>The first section and &quot;About&quot;</span>
        <i />
      </p>
      <header className="top-line">
        <div>
          <h1>Profile</h1>
          <p>Your name, your words and your portrait.</p>
        </div>
      </header>
      <ProfileForm
        saved={{
          name: row?.name ?? "",
          bio: row?.bio ?? "",
          roles: (row?.roles ?? []).join("\n"),
          heroTagline: row?.heroTagline ?? "",
          resumeUrl: row?.resumeUrl ?? "",
        }}
        avatarUrl={row?.avatarUrl || null}
      />
    </>
  );
}
