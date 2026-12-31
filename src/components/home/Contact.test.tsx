import { beforeEach, describe, expect, it } from "vitest";
import { installMatchMedia } from "@/test/matchMedia";
import { render, screen } from "@testing-library/react";
import { Contact, platformIcon, type SocialRow } from "./Contact";
import { Send, Mail, Globe } from "lucide-react";
import { GithubIcon, LinkedinIcon, InstagramIcon } from "@/components/brand/BrandIcons";
import { XIcon } from "@/components/brand/XIcon";

const social = (platform: string, url: string, order: number, username = "nix"): SocialRow => ({
  platform,
  url,
  username,
  order,
});
const socials = [
  social("x", "https://x.com/nix", 2),
  social("GitHub", "https://github.com/nix", 1),
  social("Email", "mailto:a@example.test", 3, ""),
];
const email = "a@example.test";
const links = () => screen.queryAllByRole("link").map((a) => a.getAttribute("aria-label"));

// The motion of the section asks for the setting of the system.
beforeEach(() => installMatchMedia());

describe("platformIcon", () => {
  it.each([
    ["github", GithubIcon],
    ["GitHub", GithubIcon],
    ["linkedin", LinkedinIcon],
    ["twitter", XIcon],
    ["x", XIcon],
    ["instagram", InstagramIcon],
    ["telegram", Send],
    ["email", Mail],
    ["unknown", Globe],
    ["Constructor", Globe],
    ["__proto__", Globe],
  ])("%s", (platform, icon) => expect(platformIcon(platform)).toBe(icon));
});

describe("Contact", () => {
  it("shows the email button and the social links, named and in order", () => {
    const { container } = render(<Contact socials={socials} email={email} />);
    expect(container.querySelector("section#contact")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Let's build something");
    expect(screen.getByRole("link", { name: email })).toHaveAttribute("href", `mailto:${email}`);
    expect(screen.getByText(/The fastest way to reach me is email/)).toBeInTheDocument();
    expect(links().slice(1)).toEqual(["GitHub: nix", "X: nix", "Email"]);
    const github = screen.getByRole("link", { name: "GitHub: nix" });
    expect(github).toHaveAttribute("target", "_blank");
    expect(github).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("link", { name: "Email" })).not.toHaveAttribute("target");
  });

  it("shows no email link without an email address", () => {
    const { container } = render(
      <Contact socials={[social("Email", "mailto:", 1), socials[1]]} email="" />,
    );
    expect(container.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(screen.queryByText(/email/i)).toBeNull();
    expect(screen.getByText("Have a project, role, or idea in mind?")).toBeInTheDocument();
    expect(links()).toEqual(["GitHub: nix"]);
  });

  it("shows no list without a social link", () => {
    const { container } = render(<Contact socials={[]} email={email} />);
    expect(container.querySelector("ul")).toBeNull();
  });
});
