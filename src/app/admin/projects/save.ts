"use server";

import { redirect, RedirectType } from "next/navigation";
import type { ActionResult } from "@/lib/admin-error";
import type { ProjectInput } from "@/lib/schemas";
import { createProject, updateProject } from "../actions";

/**
 * Adds a project (no id) or changes one. Both actions check the session before anything else. The
 * address of the editor holds the repository, so a new name goes to its new address: without that,
 * the answer would already show the old one as not found.
 */
export async function saveProject(
  id: number | null,
  input: Partial<ProjectInput>,
): Promise<ActionResult> {
  const result =
    id === null ? await createProject(input as ProjectInput) : await updateProject(id, input);
  if (result.ok && input.repo) redirect(`/admin/projects/${input.repo}`, RedirectType.replace);
  return result;
}
