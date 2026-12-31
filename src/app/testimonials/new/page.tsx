import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { AppearanceMenu } from "@/components/navbar/AppearanceMenu";
import { SubmitTestimonialPanel } from "@/components/testimonials/SubmitTestimonialPanel";
import "@/styles/bar.css";

export const metadata = {
  title: "Share your experience",
  robots: { index: false },
};

export default function NewTestimonialPage() {
  return (
    <>
      <a className="skip" href="#share">
        Skip to content
      </a>
      <nav className="bar on" aria-label="Primary">
        <div className="ground" aria-hidden />
        <div className="row wrap">
          <Link className="logo" href="/" aria-label="Home">
            <Logo />
          </Link>
          <span className="tools">
            <Link className="link wet to-site" href="/#testimonials">
              <ArrowLeft className="i" aria-hidden />
              Back to the site
            </Link>
            <AppearanceMenu />
          </span>
        </div>
      </nav>
      <section id="share" className="wrap share" tabIndex={-1}>
        <header className="intro">
          <p className="label">
            <span>Testimonials</span>
            <i />
          </p>
          <h1>Share your experience</h1>
          <p className="lead">
            Friends, classmates, teachers, and colleagues - share how you know me. Submissions are
            reviewed before they appear.
          </p>
          <noscript>
            <p className="no-script">
              This form needs JavaScript. Turn it on, then reload the page. Or use the{" "}
              <Link href="/#contact">contact section</Link> of the site.
            </p>
          </noscript>
        </header>
        <SubmitTestimonialPanel />
      </section>
    </>
  );
}
