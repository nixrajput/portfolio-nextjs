"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Briefcase,
  CircleHelp,
  ExternalLink,
  FolderGit2,
  HandCoins,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  MessageSquareQuote,
  PanelLeftClose,
  Quote,
  Settings,
  Sparkles,
  User,
  Wrench,
  X,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { AppearanceMenu } from "@/components/navbar/AppearanceMenu";
import { BrandInitialsAvatar, initialsFromName } from "@/components/ui/avatar";
import { pill } from "@/lib/liquid/pill";
import { Ask, Modal } from "./kit/Ask";
import { PageNote } from "./kit/Note";
import { Toasts } from "./kit/Toasts";
import { setSlim, useSlim } from "./side";
import { mayLeave } from "./useDirtyForm";
import { WELCOME_COOKIE } from "./welcome";

/** "gap": a space follows. */
const NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/projects", label: "Projects", icon: FolderGit2 },
  { href: "/admin/testimonials", label: "Testimonials", icon: MessageSquareQuote, gap: true },
  { href: "/admin/profile", label: "Profile", icon: User },
  { href: "/admin/experiences", label: "Experiences", icon: Briefcase },
  { href: "/admin/skills", label: "Skills", icon: Wrench },
  { href: "/admin/services", label: "Services", icon: Sparkles },
  { href: "/admin/faqs", label: "FAQs", icon: CircleHelp },
  { href: "/admin/taglines", label: "Taglines", icon: Quote, gap: true },
  { href: "/admin/social-links", label: "Social links", icon: Link2 },
  { href: "/admin/funding-links", label: "Funding links", icon: HandCoins, gap: true },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

const isHere = (href: string, path: string) =>
  href === "/admin" ? path === href : path.startsWith(href);

/**
 * The liquid behind the links. It runs to the link under the mouse or with the focus, as in the
 * menu of the site, and flows back to the place. "again" makes it anew when the links change.
 */
function useNavPill(again: unknown, { follow = true, pull = 1 } = {}) {
  const ref = useRef<HTMLElement>(null);
  const run = useRef<ReturnType<typeof pill>>(undefined);
  const path = usePathname();

  useEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    let over: Element | null = null;
    let focus: Element | null = null;
    const here = () => nav.querySelector(":scope > .opt[aria-current]");
    const liquid = pill(nav, () => over ?? focus ?? here(), { pull });
    run.current = liquid;
    const link = (e: Event) => (e.target as Element).closest?.(".opt") ?? null;
    const enter = (e: PointerEvent) => {
      const to = link(e);
      if (e.pointerType !== "mouse" || !to) return;
      over = to;
      liquid.go();
    };
    const leave = () => {
      over = null;
      liquid.go();
    };
    const into = (e: FocusEvent) => {
      const to = link(e);
      focus = to?.matches(":focus-visible") ? to : null;
      liquid.go();
    };
    const out = () => {
      focus = null;
      liquid.go();
    };
    if (follow) {
      nav.addEventListener("pointerover", enter);
      nav.addEventListener("pointerleave", leave);
      nav.addEventListener("focusin", into);
      nav.addEventListener("focusout", out);
    }
    liquid.go(true);
    return () => {
      nav.removeEventListener("pointerover", enter);
      nav.removeEventListener("pointerleave", leave);
      nav.removeEventListener("focusin", into);
      nav.removeEventListener("focusout", out);
      liquid.off();
    };
  }, [again, follow, pull]);

  useEffect(() => run.current?.go(), [path]);
  return ref;
}

function NavLinks({
  items = NAV,
  waiting,
  titles,
  onGo,
}: {
  items?: typeof NAV;
  waiting: number;
  /** The collapsed sidebar shows no words, so the mouse gets them as a tooltip. */
  titles?: boolean;
  onGo?: () => void;
}) {
  const path = usePathname();
  return items.map(({ href, label, icon: Icon, gap }, i) => (
    <Link
      key={href}
      href={href}
      className={gap ? "opt gap" : "opt"}
      style={{ "--i": i } as CSSProperties}
      aria-current={isHere(href, path) ? "page" : undefined}
      title={titles ? label : undefined}
      onClick={onGo}
    >
      <Icon className="i" aria-hidden />
      <span>{label}</span>
      {href === "/admin/testimonials" && waiting > 0 ? (
        <b className="due">
          {waiting}
          <span className="vh"> waiting</span>
        </b>
      ) : null}
    </Link>
  ));
}

/** The button with the face, and its panel with the name, Settings and Log out. */
function Account({
  name,
  image,
  onLogout,
}: {
  name: string;
  image: string | null;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // A button that shows initials has them in its name, for voice control.
  const initials = initialsFromName(name);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const at = e.target as Node;
      if (!panel.current!.contains(at) && !button.current!.contains(at)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current!.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        className="round wet"
        aria-label={initials ? `${initials}, account` : "Account"}
        aria-expanded={open}
        aria-controls="account"
        onClick={() => setOpen((o) => !o)}
      >
        <BrandInitialsAvatar name={name} src={image} className="size-[34px]" />
      </button>
      <div
        ref={panel}
        id="account"
        className={open ? "looks account open" : "looks account"}
        role="group"
        aria-label="Account"
      >
        <div className="who">
          <BrandInitialsAvatar name={name} src={image} className="size-10" />
          <span>
            <b>{name}</b>
            <small>Administrator</small>
          </span>
        </div>
        <Link className="item wet" href="/admin/settings" onClick={() => setOpen(false)}>
          <Settings className="i" aria-hidden />
          Settings
        </Link>
        <button type="button" className="item wet" onClick={onLogout}>
          <LogOut className="i" aria-hidden />
          Log out
        </button>
      </div>
    </>
  );
}

export function AdminShell({
  userName,
  userImage,
  waiting,
  logoutAction,
  children,
}: {
  userName: string;
  userImage: string | null;
  /** Testimonials that nobody has read yet. */
  waiting: number;
  logoutAction: () => Promise<void> | void;
  children: ReactNode;
}) {
  const path = usePathname();
  const slim = useSlim();
  const [sheet, setSheet] = useState(false);
  const side = useNavPill(waiting);
  const tabs = useNavPill(waiting, { follow: false, pull: 1.5 });

  const logout = async () => {
    setSheet(false);
    if (await mayLeave()) await logoutAction();
  };
  // The first page has read it. A later load shows no liquid.
  useEffect(() => {
    document.cookie = `${WELCOME_COOKIE}=; path=/; max-age=0`;
  }, []);
  const first = NAV.slice(0, 3);
  const elsewhere = !first.some(({ href }) => isHere(href, path));

  return (
    <div className="admin">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="bar on">
        <div className="ground" aria-hidden />
        <div className="row">
          <Link className="logo" href="/admin" aria-label="Admin home">
            <Logo />
          </Link>
          <span className="motto">
            <i aria-hidden>✦</i>Admin
          </span>
          <span className="tools">
            <a className="link wet view" href="/" target="_blank" rel="noopener">
              <ExternalLink className="i" aria-hidden />
              <span>View site</span>
            </a>
            <AppearanceMenu />
            <Account name={userName} image={userImage} onLogout={logout} />
          </span>
        </div>
      </header>

      <aside className="side">
        <nav ref={side} className="choices nav" aria-label="Admin">
          <NavLinks waiting={waiting} titles={slim} />
          <button
            type="button"
            className="opt fold"
            style={{ "--i": NAV.length } as CSSProperties}
            aria-pressed={slim}
            aria-label={slim ? "Expand the menu" : "Collapse the menu"}
            onClick={() => setSlim(!slim)}
          >
            <PanelLeftClose className="i" aria-hidden />
            <span>Collapse</span>
          </button>
        </nav>
      </aside>

      <div id="main" className="page" tabIndex={-1}>
        <PageNote />
        {children}
      </div>

      <nav ref={tabs} className="choices tabs" aria-label="Main sections">
        <NavLinks items={first} waiting={waiting} />
        <button
          type="button"
          className="opt"
          aria-haspopup="dialog"
          aria-current={elsewhere ? "true" : undefined}
          onClick={(e) => {
            // Safari does not focus a clicked button, and the focus must come back here.
            e.currentTarget.focus();
            setSheet(true);
          }}
        >
          <Menu className="i" aria-hidden />
          <span>Menu</span>
        </button>
      </nav>

      {sheet ? (
        <Modal aria-label="Menu" onCancel={() => setSheet(false)}>
          <div className="up-sheet">
            <div className="sheet-head">
              <h2>Menu</h2>
              <button
                type="button"
                className="x wet"
                aria-label="Close"
                data-first
                onClick={() => setSheet(false)}
              >
                <X className="i" aria-hidden />
              </button>
            </div>
            <nav className="choices nav" aria-label="All sections">
              <NavLinks waiting={waiting} onGo={() => setSheet(false)} />
            </nav>
            <div className="sheet-foot">
              <a className="link wet" href="/" target="_blank" rel="noopener">
                <ExternalLink className="i" aria-hidden />
                View site
              </a>
              <button type="button" className="link wet" onClick={logout}>
                <LogOut className="i" aria-hidden />
                Log out
              </button>
            </div>
          </div>
        </Modal>
      ) : null}

      <Ask />
      <Toasts />
    </div>
  );
}
