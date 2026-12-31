"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { testimonials } from "@/db/schema";
import { auth } from "@/auth";
import { attempt, read } from "@/lib/admin-action";
import { SignedOutError, type ActionResult } from "@/lib/admin-error";
import { takeOut } from "@/lib/undo";
import { mustExist, saveOrder } from "@/lib/orders";
import { revalidatePortfolio } from "@/lib/revalidate";
import { moderateTestimonialSchema, reorderTestimonialsSchema } from "@/lib/validation/testimonial";
import { revalidatePath } from "next/cache";

async function requireAdmin(): Promise<void> {
  const session = await auth();
  if (!session?.user) throw new SignedOutError();
}

function refresh(): void {
  revalidatePath("/admin/testimonials");
  revalidatePortfolio();
}

export async function approveTestimonial(id: string): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const { id: validId } = read(moderateTestimonialSchema, { id, action: "approve" });
    mustExist(
      await db
        .update(testimonials)
        .set({ status: "approved" })
        .where(eq(testimonials.id, validId))
        .returning({ id: testimonials.id }),
    );
    refresh();
  });
}

export async function rejectTestimonial(id: string): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const { id: validId } = read(moderateTestimonialSchema, { id, action: "reject" });
    mustExist(
      await db
        .update(testimonials)
        .set({ status: "rejected" })
        .where(eq(testimonials.id, validId))
        .returning({ id: testimonials.id }),
    );
    refresh();
  });
}

export async function deleteTestimonial(id: string): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const { id: validId } = read(moderateTestimonialSchema, { id, action: "delete" });
    const undo = await takeOut("testimonials", validId);
    refresh();
    return undo;
  });
}

export async function toggleFeatured(id: string, featured: boolean): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const action = featured ? "feature" : "unfeature";
    const { id: validId } = read(moderateTestimonialSchema, { id, action });
    mustExist(
      await db
        .update(testimonials)
        .set({ featured })
        .where(eq(testimonials.id, validId))
        .returning({ id: testimonials.id }),
    );
    refresh();
  });
}

export async function reorderTestimonials(ids: string[]): Promise<ActionResult> {
  return attempt(async () => {
    await requireAdmin();
    const { ids: validIds } = read(reorderTestimonialsSchema, { ids });
    await saveOrder(
      testimonials,
      validIds.map((id, order) => ({ id, order })),
    );
    refresh();
  });
}
