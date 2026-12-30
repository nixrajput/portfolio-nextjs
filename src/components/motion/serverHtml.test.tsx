import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import { installMatchMedia } from "@/test/matchMedia";
import { AnimatedStat } from "@/components/home/AnimatedStat";
import { Experience } from "@/components/home/Experience";
import { Hero } from "@/components/home/Hero";
import { Bar } from "@/components/navbar/Bar";
import { Reveal } from "./Reveal";

// The server HTML is what a visitor sees before the scripts run, and all they see if those fail.
const HIDDEN = /opacity:0(?![.\d])|translateY\(110%\)/;

beforeEach(() => installMatchMedia());

const experience = {
  id: 1,
  role: "Engineer",
  org: "Acme",
  period: "2022 - Present",
  location: "Remote",
  isCurrent: true,
  description: ["Built APIs"],
  order: 1,
};

describe("server HTML hides nothing", () => {
  it.each([
    ["Hero", <Hero key="h" profile={{ name: "Ada Lovelace", roles: ["Dev"] }} heroTagline="Hi" />],
    ["Bar", <Bar key="n" tagline="Hi" socials={[]} hidden={[]} />],
    ["Reveal", <Reveal key="r">Text</Reveal>],
    ["Experience", <Experience key="e" experiences={[experience]} />],
    ["AnimatedStat", <AnimatedStat key="s" value={42} label="Repos" />],
  ])("%s", (_, element) => {
    expect(renderToString(element)).not.toMatch(HIDDEN);
  });

  it("carries the real stat value, not the count-up start", () => {
    expect(renderToString(<AnimatedStat value={42} label="Repos" />)).toContain(">42<");
  });
});
