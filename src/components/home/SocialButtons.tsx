import { Send, Mail, Globe } from "lucide-react";
import type { ComponentType, SVGProps } from "react";
import { GithubIcon, LinkedinIcon, InstagramIcon } from "@/components/brand/BrandIcons";
import { XIcon } from "@/components/brand/XIcon";
import type { SocialRow } from "./Contact";
import "@/styles/contact.css";

// Icons accept a className/size - lucide icons and our custom XIcon both qualify.
export type SocialIcon = ComponentType<SVGProps<SVGSVGElement>>;

const ICONS: Record<string, SocialIcon> = {
  github: GithubIcon,
  linkedin: LinkedinIcon,
  twitter: XIcon,
  x: XIcon,
  instagram: InstagramIcon,
  telegram: Send,
  email: Mail,
};

export function platformIcon(platform: string): SocialIcon {
  const key = platform.toLowerCase();
  return Object.hasOwn(ICONS, key) ? ICONS[key] : Globe;
}

/** The round links. `big` is the row of Contact, which also names the account. */
export function SocialButtons({ socials, big }: { socials: SocialRow[]; big?: boolean }) {
  const shown = socials
    // An email link without an address leads nowhere.
    .filter((s) => !/^mailto:\s*$/i.test(s.url))
    .sort((a, b) => a.order - b.order);
  if (shown.length === 0) return null;

  return (
    <ul className={big ? "social big rise" : "social"}>
      {shown.map((s, i) => {
        const Icon = platformIcon(s.platform);
        const name = s.platform === "x" ? "X" : s.platform;
        return (
          <li key={i}>
            <a
              className="wet"
              href={s.url}
              aria-label={big && s.username ? `${name}: ${s.username}` : name}
              {...(s.url.startsWith("http")
                ? { target: "_blank", rel: "noopener noreferrer" }
                : {})}
            >
              <Icon aria-hidden />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
