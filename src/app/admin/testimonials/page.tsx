import { Words } from "@/components/admin/testimonials/Words";
import { requireAdminPage } from "@/lib/admin-page";
import { getWords } from "@/lib/testimonials/words";

export const dynamic = "force-dynamic";

export default async function TestimonialsPage() {
  await requireAdminPage();

  return <Words words={await getWords()} />;
}
