"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { ArrowUpRight } from "lucide-react";
import { apart, type Picture } from "@/lib/art/kind";
import { pill } from "@/lib/liquid/pill";
import { onMotion } from "@/lib/look";
import type { ProjectView } from "@/lib/projects";
import { pluralize } from "@/utils/plural";
import { EXTERNAL } from "./PickCard";
import { ProjectQuickView, type QuickView } from "./ProjectQuickView";
import { ProjectRow } from "./ProjectRow";
import { glide, watchCounts } from "./ProjectsMotion";

const ALL = "All";
const GITHUB_PROFILE = "https://github.com/nixrajput";
const PHONE = "(max-width: 799px)";

const isPhone = () => window.matchMedia(PHONE).matches;
/** How many rows the folded list shows. */
const foldAt = (phone: boolean) => (phone ? 4 : 6);
const onPhone = (changed: () => void) => {
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};
const languageOf = (project: ProjectView) => project.language ?? "Other";

/** What the list showed when the visitor left, and where they were. */
type Left = { all: boolean; language: string; y: number };

declare global {
  interface Window {
    /** Set by the script in Projects.tsx: the visitor has scrolled, touched or used a key. */
    projectsMoved?: boolean;
  }
}

/**
 * One item of sessionStorage for each history entry. A reload and a step back keep the key of the
 * entry, a later visit gets a key of its own. An older browser has no keys and shares one item.
 */
const slot = () => `projects-list ${window.navigation?.currentEntry?.key ?? ""}`;

/** What was kept, on a reload or a step back only: a link to the same address keeps the key too. */
function kept(): Left | null {
  const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  if (entry?.type !== "reload" && entry?.type !== "back_forward") return null;
  // Without keys, only the path tells a later visit inside this document from the return that made it.
  if (!window.navigation && new URL(entry.name).pathname !== location.pathname) return null;
  try {
    return JSON.parse(sessionStorage.getItem(slot()) ?? "null") as Left | null;
  } catch {
    return null;
  }
}

function keep(left: Left) {
  try {
    sessionStorage.setItem(slot(), JSON.stringify(left));
  } catch {
    // Storage is blocked: each load then counts as a new visit.
  }
}

/** The drawing of a list project. Its ids must differ from those on the page. */
async function loadArt(repo: string): Promise<Picture> {
  try {
    const answer = await fetch(`/art/${encodeURIComponent(repo)}`);
    if (answer.ok) return { type: "svg", svg: apart(await answer.text(), "view-") };
  } catch {
    // No connection: the plain tile says what the project is.
  }
  return { type: "plain" };
}

/**
 * The list below the top picks with its filter, and quick view. The top picks come in as children,
 * made on the server.
 */
export function ProjectsBrowser({
  projects,
  children,
}: {
  projects: ProjectView[];
  children?: ReactNode;
}) {
  const rows = projects.filter((p) => !p.featured);
  const counts = new Map<string, number>();
  for (const p of rows) counts.set(languageOf(p), (counts.get(languageOf(p)) ?? 0) + 1);
  const chips: [string, number][] = [
    [ALL, rows.length],
    ...[...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
  ];

  const [chosen, setLanguage] = useState(ALL);
  // A language that was kept from an earlier visit can be gone.
  const language = counts.has(chosen) ? chosen : ALL;
  // Null until the script is here: before that, every row shows and there is no button.
  const [all, setAll] = useState<boolean | null>(null);
  const [status, setStatus] = useState("");
  const [view, setView] = useState<QuickView | null>(null);
  const phone = useSyncExternalStore(onPhone, isPhone, () => false);
  const fold = foldAt(phone);
  const shows = (p: ProjectView, i: number, choice: string, whole: boolean | null) =>
    choice === ALL ? whole !== false || i < fold : languageOf(p) === choice;

  const root = useRef<HTMLDivElement>(null);
  const filter = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLParagraphElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const marker = useRef<ReturnType<typeof pill>>(null);
  const returnTo = useRef<number>(null);

  const arrived = useCallback((list: HTMLDivElement | null) => {
    grid.current = list;
    if (!list) return;
    // A reload or a step back returns the visitor by the height the page had. So the list takes the
    // shape it had then, also above the screen.
    const left = kept();
    // A visitor who has moved stays there: above the screen the list then keeps the shape they see.
    if (left && (!window.projectsMoved || list.getBoundingClientRect().top >= window.innerHeight)) {
      returnTo.current = left.y;
      setLanguage(left.language);
      setAll(left.all);
      return;
    }
    // Rows that the visitor already sees stay: only what is still below the screen folds.
    const first = list.children[foldAt(isPhone())];
    setAll(!!first && first.getBoundingClientRect().top < window.innerHeight);
  }, []);

  // The kept place, not window.scrollY: html scrolls smoothly, so the browser may still be on its
  // way there. The jump ends that scroll. The second one takes back what its last step still added.
  useLayoutEffect(() => {
    const top = returnTo.current;
    if (all === null || top === null) return;
    returnTo.current = null;
    const jump = () => {
      if (!window.projectsMoved) window.scrollTo({ top, behavior: "instant" });
    };
    jump();
    requestAnimationFrame(() => requestAnimationFrame(jump));
  }, [all]);

  useEffect(() => {
    if (all === null) return;
    const leave = () => keep({ all, language, y: window.scrollY });
    window.addEventListener("pagehide", leave);
    return () => window.removeEventListener("pagehide", leave);
  }, [all, language]);

  const options = chips.join();
  useEffect(() => {
    const box = filter.current;
    if (!box) return;
    const made = pill(box, () => box.querySelector(":scope > .opt[aria-pressed=true]"), {
      dive: true,
    });
    marker.current = made;
    const off = onMotion(() => made.go(true));
    return () => {
      off();
      made.off();
    };
  }, [options]);

  useEffect(() => watchCounts(root.current!), [projects]);

  /** The list glides to its new shape, and everything after it moves along. */
  function arrange(update: () => void, settle?: () => void) {
    const next = root.current?.closest("section")?.nextElementSibling;
    const after = [more.current, next, next?.nextElementSibling].filter(
      (el): el is HTMLElement => el instanceof HTMLElement,
    );
    if (grid.current)
      glide(grid.current, after, () => {
        flushSync(update);
        settle?.();
      });
  }

  function say(choice: string, whole: boolean | null) {
    const n = rows.filter((p, i) => shows(p, i, choice, whole)).length;
    // With the choice in it, the text changes also when the number does not: it is read out again.
    setStatus(`${choice}: ${pluralize(n, "project")} shown`);
  }

  function choose(choice: string) {
    if (choice === language) return;
    arrange(() => setLanguage(choice));
    marker.current?.go();
    say(choice, all);
  }

  function openOrFold() {
    const whole = !all;
    const top = () => toggle.current!.getBoundingClientRect().top;
    const was = top();
    // Folding takes rows away above the button: keep it under the pointer, before the glide measures.
    arrange(
      () => setAll(whole),
      () => !whole && window.scrollBy({ top: top() - was, behavior: "instant" }),
    );
    say(language, whole);
  }

  function openView(card: HTMLElement) {
    const project = projects.find((p) => p.repo === card.dataset.card);
    if (!project) return;
    // A drawing that is on the card already needs no request.
    const art = card.querySelector(".art > svg")?.parentElement;
    const picture: Picture = art
      ? { type: "svg", svg: apart(art.innerHTML, "view-") }
      : project.picture;
    setView({ project, card, picture });
    if (picture.type !== "later") return;
    void loadArt(project.repo).then((loaded) =>
      setView((now) => (now?.project === project ? { ...now, picture: loaded } : now)),
    );
  }

  /** ".view" on any card opens it, and so does a click on the free part of a row. */
  function clicked(event: MouseEvent) {
    const target = event.target as Element;
    const card = target.closest<HTMLElement>("[data-card]");
    if (!card) return;
    const free =
      card.classList.contains("proj") &&
      !target.closest("a, button") &&
      !String(window.getSelection() ?? "");
    if (free || target.closest(".view")) openView(card);
  }

  const onClosed = useCallback(() => setView(null), []);

  return (
    <>
      <div ref={root} onClick={clicked}>
        {children}
        {rows.length > 0 && (
          <>
            <div
              ref={filter}
              className="choices sift"
              role="group"
              aria-label="Filter projects by language"
            >
              {chips.map(([name, n]) => (
                <button
                  key={name}
                  type="button"
                  className="opt"
                  aria-pressed={language === name}
                  onClick={() => choose(name)}
                >
                  {name}
                  <small>{n}</small>
                </button>
              ))}
            </div>
            <p className="vh" role="status">
              {status}
            </p>
            <div ref={arrived} className="rows">
              {rows.map((p, i) => (
                <ProjectRow key={p.id} project={p} hidden={!shows(p, i, language, all)} />
              ))}
            </div>
          </>
        )}
        <p ref={more} className="more">
          {rows.length > 0 && (
            <button
              ref={toggle}
              type="button"
              className="btn wet secondary"
              aria-expanded={all !== false}
              hidden={all === null || language !== ALL || rows.length <= fold}
              onClick={openOrFold}
            >
              {all === false ? `Show all ${rows.length}` : "Show fewer"}
            </button>
          )}
          <a className="btn wet secondary" href={GITHUB_PROFILE} {...EXTERNAL}>
            <ArrowUpRight className="i" aria-hidden />
            View all on GitHub
          </a>
        </p>
      </div>
      <ProjectQuickView view={view} onClosed={onClosed} />
    </>
  );
}
