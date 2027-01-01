// Server only, and private: it holds email addresses. A page awaits requireAdminPage() before.
import { count, sql } from "drizzle-orm";
import { db } from "@/db/client";
import {
  experiences,
  faqs,
  fundingLinks,
  profile,
  services,
  skills,
  socialLinks,
  taglines,
} from "@/db/schema";
import { artOf, type Picture } from "@/lib/art/kind";
import { artList, artMarkup } from "@/lib/art/read";
import { getStoredProjects, type MergedProject } from "@/lib/projects";
import { getWords, type Word } from "@/lib/testimonials/words";

export type Shown = Pick<MergedProject, "repo" | "title" | "language" | "hidden"> & {
  picture: Picture;
};

export type DashboardData = {
  /** The testimonials that wait. */
  words: Word[];
  /** The first projects that only have a drawing by kind. */
  bare: Shown[];
  bareCount: number;
  picks: Shown[];
  tally: { href: string; label: string; n: number; sub: string }[];
};

const SECTIONS = [
  "about",
  "skills",
  "experience",
  "projects",
  "services",
  "testimonials",
  "support",
  "faq",
  "contact",
];

async function shown(p: MergedProject, mark: string): Promise<Shown> {
  const { repo, title, language, hidden, coverImage } = p;
  const svg = await artMarkup(p, `${mark}${p.id}-`);
  const picture: Picture = coverImage
    ? { type: "cover", src: coverImage }
    : svg
      ? { type: "svg", svg }
      : { type: "plain" };
  return { repo, title, language, hidden, picture };
}

export async function loadDashboard(): Promise<DashboardData> {
  const n = count();
  const [words, projects, [me], [job], [skill], [service], [faq], [tagline], [social], [fund]] =
    await Promise.all([
      getWords(),
      getStoredProjects(),
      db.select({ visible: profile.sectionVisibility }).from(profile).limit(1),
      db
        .select({ n, now: sql<number>`count(*) filter (where ${experiences.isCurrent})::int` })
        .from(experiences),
      db.select({ n, groups: sql<number>`count(distinct ${skills.category})::int` }).from(skills),
      db.select({ n }).from(services),
      db.select({ n }).from(faqs),
      db
        .select({ n, active: sql<number>`count(*) filter (where ${taglines.active})::int` })
        .from(taglines),
      db.select({ n }).from(socialLinks),
      db.select({ n }).from(fundingLinks),
    ]);

  const visible = (me?.visible ?? {}) as Record<string, boolean>;
  const off = SECTIONS.filter((id) => visible[id] === false);
  const where = (section: string, text = "on your site") =>
    off.includes(section) ? "section hidden" : text;
  const row = (path: string, label: string, n: number, sub: string) => ({
    href: `/admin/${path}`,
    label,
    n,
    sub,
  });
  const arts = await artList();
  const bare = projects.filter((p) => !p.coverImage && !p.artSvg && !artOf(p, arts));
  const picks = projects.filter((p) => p.featured && !p.hidden).slice(0, 8);

  return {
    words: words.filter((word) => word.status === "pending"),
    bare: await Promise.all(bare.slice(0, 3).map((p) => shown(p, "bare"))),
    bareCount: bare.length,
    picks: await Promise.all(picks.map((p) => shown(p, "pick"))),
    tally: [
      row(
        "projects",
        "Projects",
        projects.length,
        `${projects.filter((p) => p.hidden).length} hidden`,
      ),
      row(
        "testimonials",
        "Testimonials",
        words.filter((word) => word.status === "approved").length,
        where("testimonials"),
      ),
      row(
        "skills",
        "Skills",
        skill!.n,
        `in ${skill!.groups} ${skill!.groups === 1 ? "group" : "groups"}`,
      ),
      row("services", "Services", service!.n, where("services")),
      row("experiences", "Experiences", job!.n, `${job!.now} current`),
      row("faqs", "FAQs", faq!.n, where("faq")),
      row("taglines", "Taglines", tagline!.n, `${tagline!.active} active`),
      row("social-links", "Social links", social!.n, where("contact", "in Contact")),
      row("funding-links", "Funding links", fund!.n, where("support", "in Support")),
      row("settings", "Sections", SECTIONS.length - off.length, `${off.length} hidden`),
    ],
  };
}
