import Image from "next/image";
import "@/styles/skills.css";

// White glyphs, dark on the light theme.
const FLIP = /nextjs|next-js|next\.|vercel|flask|github|apple/i;
// Dark ink, brighter on the dark theme.
const LIFT = /getx|mysql|rails|redux/i;
// Drawings with dark letters and a colour beside them, which no filter turns right.
const ON_DARK: Record<string, string> = { "/skills/aws.svg": "/skills/aws-dark.svg" };

/** One skill: its icon in a drop, and its name under it. */
export function SkillCard({ skill }: { skill: { name: string; iconPath: string } }) {
  const { name, iconPath } = skill;
  const marks = `${name} ${iconPath}`;
  const tone = FLIP.test(marks) ? "flip" : LIFT.test(marks) ? "lift" : "";
  const dark = ON_DARK[iconPath];
  // unoptimized: the files are small, and SVG and uploaded files need no optimizer.
  const icon = (src: string, className: string) => (
    <Image src={src} alt="" width={36} height={36} unoptimized className={className} />
  );

  return (
    <span className="skill">
      <span className="dew">
        {iconPath && icon(iconPath, dark ? "dark:hidden" : tone)}
        {dark && icon(dark, "hidden dark:block")}
      </span>
      <span>{name}</span>
    </span>
  );
}
