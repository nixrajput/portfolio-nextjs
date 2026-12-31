import nextDynamic from "next/dynamic";
import {
  getProfile,
  getProjectsMerged,
  getExperiences,
  getSkills,
  getServices,
  getSocialLinks,
  getFundingLinks,
  getFaqs,
  getRandomTagline,
  getTestimonials,
} from "@/lib/queries";
import { viewOf } from "@/lib/projects";
import { Hero } from "@/components/home/Hero";
import { Drop } from "@/components/home/Drop";
import { Bar } from "@/components/navbar/Bar";
import { Footer } from "@/components/layout/Footer";

// ISR: prerendered at build time, so the build needs a reachable database. 12h is a Neon compute
// budget decision, not a freshness one - admin saves publish immediately. See AGENTS.md.
export const revalidate = 43200;

// Below-the-fold sections: lazy-loaded to keep the hero bundle lean.
// Note: These are Server Components — next/dynamic with ssr:true (default)
// performs code-splitting without disabling server rendering.
const About = nextDynamic(() =>
  import("@/components/home/About").then((m) => ({ default: m.About })),
);
const Skills = nextDynamic(() =>
  import("@/components/home/Skills").then((m) => ({ default: m.Skills })),
);
const Experience = nextDynamic(() =>
  import("@/components/home/Experience").then((m) => ({ default: m.Experience })),
);
const Projects = nextDynamic(() =>
  import("@/components/home/Projects").then((m) => ({ default: m.Projects })),
);
const Services = nextDynamic(() =>
  import("@/components/home/Services").then((m) => ({ default: m.Services })),
);
const Support = nextDynamic(() =>
  import("@/components/home/Support").then((m) => ({ default: m.Support })),
);
const Testimonials = nextDynamic(() =>
  import("@/components/sections/Testimonials").then((m) => ({ default: m.Testimonials })),
);
const Contact = nextDynamic(() =>
  import("@/components/home/Contact").then((m) => ({ default: m.Contact })),
);
const Faq = nextDynamic(() =>
  import("@/components/sections/Faq").then((m) => ({ default: m.Faq })),
);
export default async function Home() {
  // Profile gates everything and feeds the always-on Hero, so it loads first.
  // A section is visible unless its key is explicitly false.
  const profile = await getProfile();
  const vis = profile.sectionVisibility;
  const show = (id: string) => vis[id] !== false;

  // Fetch only the data for VISIBLE sections - a hidden section runs no query
  // (and its component chunk never loads via the gated dynamic import below).
  // Socials + funding are shared (nav/footer + hero sponsor), so always load.
  const [projects, experiences, skills, services, testimonials, faqs, socials, funding, tagline] =
    await Promise.all([
      show("projects") ? getProjectsMerged() : Promise.resolve([]),
      show("experience") ? getExperiences() : Promise.resolve([]),
      show("skills") ? getSkills() : Promise.resolve([]),
      show("services") ? getServices() : Promise.resolve([]),
      show("testimonials") ? getTestimonials() : Promise.resolve([]),
      show("faq") ? getFaqs() : Promise.resolve([]),
      getSocialLinks(),
      getFundingLinks(),
      getRandomTagline(),
    ]);

  const sponsorUrl = funding.find((f) => f.primary)?.url;
  // Without a social link of the platform "email", the page shows no email button.
  const contactEmail =
    socials.find((s) => s.platform.toLowerCase() === "email")?.url.replace(/^mailto:/i, "") ?? "";

  return (
    <>
      <Bar
        tagline={tagline}
        socials={socials}
        hidden={Object.entries(vis)
          .filter(([, v]) => v === false)
          .map(([k]) => k)}
      />

      <Hero
        name={profile.name}
        roles={profile.roles}
        line={profile.heroTagline}
        sponsorUrl={sponsorUrl}
      />

      {tagline && <Drop text={tagline} />}

      {show("about") && (
        <About
          profile={{
            bio: profile.bio,
            stats: profile.stats,
            name: profile.name,
            avatarUrl: profile.avatarUrl,
          }}
        />
      )}

      {show("skills") && <Skills skills={skills} />}

      {show("experience") && <Experience experiences={experiences} />}

      {show("projects") && <Projects projects={await Promise.all(projects.map(viewOf))} />}

      {show("services") && <Services services={services} />}

      {show("testimonials") && <Testimonials items={testimonials} />}

      {show("support") && <Support funding={funding} />}

      {show("faq") && <Faq faqs={faqs} />}

      {show("contact") && <Contact socials={socials} email={contactEmail} />}

      <Footer socials={socials} />
    </>
  );
}
