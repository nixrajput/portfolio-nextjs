"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { testimonials } from "@/db/schema";
import { auth } from "@/auth";
import { mustExist, saveOrder } from "@/lib/orders";
import { revalidatePortfolio } from "@/lib/revalidate";
import { moderateTestimonialSchema, reorderTestimonialsSchema } from "@/lib/validation/testimonial";
import { revalidatePath } from "next/cache";

async function requireAdmin(): Promise<void> {
  const session = await auth();
  if (!session?.user) throw new Error("Unauthorized");
}

function refresh(): void {
  revalidatePath("/admin/testimonials");
  revalidatePortfolio();
}

export async function approveTestimonial(id: string): Promise<void> {
  await requireAdmin();
  const { id: validId } = moderateTestimonialSchema.parse({ id, action: "approve" });
  mustExist(
    await db
      .update(testimonials)
      .set({ status: "approved" })
      .where(eq(testimonials.id, validId))
      .returning({ id: testimonials.id }),
  );
  refresh();
}

export async function rejectTestimonial(id: string): Promise<void> {
  await requireAdmin();
  const { id: validId } = moderateTestimonialSchema.parse({ id, action: "reject" });
  mustExist(
    await db
      .update(testimonials)
      .set({ status: "rejected" })
      .where(eq(testimonials.id, validId))
      .returning({ id: testimonials.id }),
  );
  refresh();
}

export async function deleteTestimonial(id: string): Promise<void> {
  await requireAdmin();
  const { id: validId } = moderateTestimonialSchema.parse({ id, action: "delete" });
  await db.delete(testimonials).where(eq(testimonials.id, validId));
  refresh();
}

export async function toggleFeatured(id: string, featured: boolean): Promise<void> {
  await requireAdmin();
  const action = featured ? "feature" : "unfeature";
  const { id: validId } = moderateTestimonialSchema.parse({ id, action });
  mustExist(
    await db
      .update(testimonials)
      .set({ featured })
      .where(eq(testimonials.id, validId))
      .returning({ id: testimonials.id }),
  );
  refresh();
}

export async function reorderTestimonials(ids: string[]): Promise<void> {
  await requireAdmin();
  const { ids: validIds } = reorderTestimonialsSchema.parse({ ids });
  await saveOrder(
    testimonials,
    validIds.map((id, order) => ({ id, order })),
  );
  refresh();
}
