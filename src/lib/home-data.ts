// Server only: it reads the database and the drawings. A client part may import the type.
import { viewOf, type ProjectView } from "@/lib/projects";
import {
  getExperiences,
  getFaqs,
  getFundingLinks,
  getProfile,
  getProjectsMerged,
  getRandomTagline,
  getServices,
  getSkills,
  getSocialLinks,
  getTestimonials,
  type ExperienceRow,
  type FaqRow,
  type FundingRow,
  type ServiceRow,
  type SkillRow,
  type SocialRow,
  type TestimonialRow,
} from "@/lib/queries";
import { emailOf } from "@/lib/socials";

/** Everything the home page shows. Plain values, so a client part can get it too. */
export type HomeData = {
  /** profile.sectionVisibility: a section is visible unless its key is false. */
  visible: Record<string, boolean>;
  /** Null without an active tagline. */
  tagline: string | null;
  profile: Pick<
    Awaited<ReturnType<typeof getProfile>>,
    "name" | "bio" | "roles" | "avatarUrl" | "heroTagline" | "stats"
  >;
  projects: ProjectView[];
  experiences: ExperienceRow[];
  skills: SkillRow[];
  services: ServiceRow[];
  testimonials: TestimonialRow[];
  funding: FundingRow[];
  faqs: FaqRow[];
  socials: SocialRow[];
  /** Empty without a mailto link of the platform "email". The page then shows no email button. */
  email: string;
};

/**
 * A hidden section runs no query. Socials and funding feed the bar, the hero and the footer.
 * `hidden` loads the hidden sections too. Only for the preview, behind the check of the session.
 */
export async function loadHome({ hidden = false } = {}): Promise<HomeData> {
  const { name, bio, roles, avatarUrl, heroTagline, stats, sectionVisibility } = await getProfile();
  const show = (id: string) => hidden || sectionVisibility[id] !== false;

  const [projects, experiences, skills, services, testimonials, faqs, socials, funding, tagline] =
    await Promise.all([
      show("projects") ? getProjectsMerged().then((all) => Promise.all(all.map(viewOf))) : [],
      show("experience") ? getExperiences() : [],
      show("skills") ? getSkills() : [],
      show("services") ? getServices() : [],
      show("testimonials") ? getTestimonials() : [],
      show("faq") ? getFaqs() : [],
      getSocialLinks(),
      getFundingLinks(),
      getRandomTagline(),
    ]);

  return {
    visible: sectionVisibility,
    tagline,
    profile: { name, bio, roles, avatarUrl, heroTagline, stats },
    projects,
    experiences,
    skills,
    services,
    testimonials,
    funding,
    faqs,
    socials,
    email: emailOf(socials),
  };
}
