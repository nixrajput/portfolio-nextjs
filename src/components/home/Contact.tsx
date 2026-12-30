import { Mail } from "lucide-react";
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
export function Contact({ socials, email }: { socials: SocialRow[]; email: string }) {
  return (
    <ContactMotion>
      <div className="wrap">
        <header className="head mid rise">
          <p className="label">
            <span>
              <b>08</b>Contact
            </span>
          </p>
          <h2>Let&apos;s build something</h2>
        </header>
        <p className="rise">
          Have a project, role, or idea in mind?
          {email && " The fastest way to reach me is email."}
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
