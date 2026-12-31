import { ArrowUp } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import type { SocialRow } from "@/components/home/Contact";
import { SocialButtons } from "@/components/home/SocialButtons";

export function Footer({ socials }: { socials: SocialRow[] }) {
  return (
    <>
      <footer className="site-foot">
        <div className="wrap">
          <div className="foot">
            {/* The bar takes the click, and ".logo" makes the drop of the mark jump. */}
            <a className="logo" href="#hero" aria-label="Back to top">
              <Logo />
            </a>
            <SocialButtons socials={socials} />
          </div>
          <p>
            Designed &amp; built in India{" "}
            <span role="img" aria-label="India">
              🇮🇳
            </span>
          </p>
          <small>&copy; {new Date().getFullYear()} Nikhil Rajput. All rights reserved.</small>
        </div>
      </footer>
      {/* Bar shows it (the class "on") and takes its click. */}
      <a className="up wet print:hidden" href="#hero" aria-label="Scroll to top">
        <ArrowUp aria-hidden />
      </a>
    </>
  );
}

export default Footer;
