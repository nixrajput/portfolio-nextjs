import { db } from "@/db/client";
import { profile } from "@/db/schema";

/** True when the owner switched this section of the home page off. */
export async function isSectionHidden(id: string): Promise<boolean> {
  const [row] = await db.select({ visible: profile.sectionVisibility }).from(profile).limit(1);
  return row?.visible[id] === false;
}
