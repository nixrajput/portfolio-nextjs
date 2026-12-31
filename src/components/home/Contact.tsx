import { Mail } from "lucide-react";
import { TextEffect } from "@/components/motion/TextEffect";
import ContactMotion from "./ContactMotion";
import { SocialButtons } from "./SocialButtons";

export { platformIcon, type SocialIcon } from "./SocialButtons";

export type SocialRow = {
  platform: string;
  url: string;
  username: string;
  order: number;
};

/** `email` is empty when the owner has set no address. */
export function Contact({
  socials,
  email,
  n,
}: {
  socials: SocialRow[];
  email: string;
  n?: string;
}) {
  return (
    <ContactMotion>
      <div className="wrap">
        <header className="head mid rise">
          <p className="label">
            <span>
              <b>{n}</b>Contact
            </span>
          </p>
          <h2>
            <TextEffect kind="letters">Let&apos;s build something</TextEffect>
          </h2>
        </header>
        <p className="rise">
          {/* One string, so that it can ink in word by word. */}
          <TextEffect kind="flow">
            {email
              ? "Have a project, role, or idea in mind? The fastest way to reach me is email."
              : "Have a project, role, or idea in mind?"}
          </TextEffect>
        </p>
        {email && (
          <div className="reach rise">
            <a className="btn wet mail lg" href={`mailto:${email}`}>
              <Mail className="i" aria-hidden />
              {email}
            </a>
          </div>
        )}
        <SocialButtons socials={socials} big />
      </div>
    </ContactMotion>
  );
}

export default Contact;
