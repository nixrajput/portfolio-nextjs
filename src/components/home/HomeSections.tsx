import nextDynamic from "next/dynamic";
import { Bar } from "@/components/navbar/Bar";
import { Footer } from "@/components/layout/Footer";
import type { HomeData } from "@/lib/home-data";
import { Drop } from "./Drop";
import { Hero } from "./Hero";

// One chunk for each section below the first screen.
const About = nextDynamic(() => import("./About"));
const Skills = nextDynamic(() => import("./Skills"));
const Experience = nextDynamic(() => import("./Experience"));
const Projects = nextDynamic(() => import("./Projects"));
const Services = nextDynamic(() => import("./Services"));
const Testimonials = nextDynamic(() =>
  import("@/components/sections/Testimonials").then((m) => m.Testimonials),
);
const Support = nextDynamic(() => import("./Support"));
const Faq = nextDynamic(() => import("@/components/sections/Faq"));
const Contact = nextDynamic(() => import("./Contact"));

/** The sections that carry a number, in the order of the page. 01 is the first screen. */
const NUMBERED = [
  "about",
  "skills",
  "experience",
  "projects",
  "services",
  "testimonials",
  "faq",
  "contact",
];

/** The whole home page. It reads nothing itself, so the server and the admin preview can use it. */
export function HomeSections({ data }: { data: HomeData }) {
  const { visible, profile, funding, socials, tagline } = data;
  // A section without content renders nothing: it has no link in the menu and takes no number.
  const empty: Record<string, boolean> = {
    skills: !data.skills.length,
    experience: !data.experiences.length,
    projects: !data.projects.length,
    services: !data.services.length,
    faq: !data.faqs.length,
  };
  const off = [...new Set([...Object.keys(visible), ...Object.keys(empty)])].filter(
    (id) => visible[id] === false || empty[id],
  );
  const show = (id: string) => !off.includes(id);
  const numbered = NUMBERED.filter(show);
  const n = (id: string) => String(numbered.indexOf(id) + 2).padStart(2, "0");

  return (
    <>
      <Bar tagline={tagline} socials={socials} hidden={off} />

      <Hero
        name={profile.name}
        roles={profile.roles}
        line={profile.heroTagline}
        sponsorUrl={funding.find((f) => f.primary)?.url}
        work={show("projects")}
      />

      {/* Directly before About: styles/about.css lifts the section that follows the drop. */}
      {tagline && <Drop text={tagline} />}

      {show("about") && <About n={n("about")} profile={profile} />}
      {show("skills") && <Skills n={n("skills")} skills={data.skills} />}
      {show("experience") && <Experience n={n("experience")} experiences={data.experiences} />}
      {show("projects") && <Projects n={n("projects")} projects={data.projects} />}
      {show("services") && <Services n={n("services")} services={data.services} />}
      {show("testimonials") && <Testimonials n={n("testimonials")} items={data.testimonials} />}
      {show("support") && <Support funding={funding} />}
      {show("faq") && <Faq n={n("faq")} faqs={data.faqs} />}
      {show("contact") && <Contact n={n("contact")} socials={socials} email={data.email} />}

      <Footer socials={socials} />
    </>
  );
}
