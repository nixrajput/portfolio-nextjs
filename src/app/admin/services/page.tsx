import { db } from "@/db/client";
import { requireAdminPage } from "@/lib/admin-page";
import { services } from "@/db/schema";
import { createService, updateService, deleteService } from "../actions";
import { AdminCrudPage } from "@/components/admin/AdminCrudPage";
import { type AdminField } from "@/components/admin/RecordFormDialog";

export const dynamic = "force-dynamic";

const fields: AdminField[] = [
  { name: "title", label: "Title", type: "text", placeholder: "Web Development", required: true },
  {
    name: "description",
    label: "Full description",
    type: "textarea",
    rows: 3,
    placeholder: "Detailed description",
    required: true,
  },
  {
    name: "shortDescription",
    label: "Short description",
    type: "text",
    placeholder: "One-line summary",
    hint: "Optional — shown on the card.",
  },
  {
    name: "icon",
    label: "Icon",
    type: "text",
    placeholder: "code",
    hint: "Optional. A lucide icon name from lucide.dev/icons, for example code.",
  },
  { name: "order", label: "Order", type: "number" },
];

function parse(formData: FormData) {
  return {
    title: String(formData.get("title")),
    description: String(formData.get("description")),
    shortDescription: (formData.get("shortDescription") as string) || null,
    icon: (formData.get("icon") as string) || null,
    order: Number(formData.get("order") || 0),
  };
}

export default async function ServicesEditor() {
  await requireAdminPage();

  const rows = await db.select().from(services).orderBy(services.order);

  async function create(formData: FormData) {
    "use server";
    return createService(parse(formData));
  }
  async function update(formData: FormData) {
    "use server";
    return updateService(Number(formData.get("id")), parse(formData));
  }
  async function remove(formData: FormData) {
    "use server";
    return deleteService(Number(formData.get("id")));
  }

  return (
    <AdminCrudPage
      title="Services"
      description="What you offer."
      createTitle="Add service"
      editTitle="Edit service"
      fields={fields}
      rows={rows}
      toRow={(s) => ({
        primary: s.title,
        meta: s.shortDescription ?? undefined,
      })}
      createAction={create}
      updateAction={update}
      deleteAction={remove}
      empty="No services yet."
    />
  );
}
