"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { EyeOff, FolderGit2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { deleteProject, reorderProjects, updateProject } from "@/app/admin/actions";
import ProjectArt from "@/components/art/ProjectArt";
import { PickCard } from "@/components/home/PickCard";
import type { AdminProject } from "@/lib/admin-projects";
import { slots } from "@/lib/slots";
import { pluralize } from "@/utils/plural";
import { ask } from "../kit/Ask";
import { EmptyState } from "../kit/EmptyState";
import { Hand } from "../kit/Hand";
import { useDelete } from "../useDelete";
import { useQuick } from "../useQuick";
import { useReorder } from "../useReorder";
import { cardOf } from "./draft";
import { alive, Segment, Switch } from "./parts";

const VIEWS = [
  ["all", "All", () => true],
  ["picks", "Top picks", (p) => p.featured],
  ["hidden", "Hidden", (p) => p.hidden],
  ["bare", "No own picture", (p) => !p.own],
] as const satisfies [string, string, (p: AdminProject) => boolean][];
type View = (typeof VIEWS)[number][0];
type Flags = Partial<Pick<AdminProject, "featured" | "hidden">>;

const isPick = (p: AdminProject) => p.featured && !p.hidden;

const WIDE = "(min-width: 1280px)";
const onWide = (changed: () => void) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};

const saveOrder = (rows: AdminProject[]) =>
  reorderProjects({ items: rows.map(({ id, order }) => ({ id, order })) });

export function ProjectList({ projects }: { projects: AdminProject[] }) {
  const [find, setFind] = useState("");
  const [view, setView] = useState<View>("all");
  // A switch shows at once, before the server answers.
  const [flags, setFlags] = useState<Record<number, Flags>>({});
  const [seen, setSeen] = useState(projects);
  if (seen !== projects) {
    setSeen(projects);
    // Only what is still on its way stays: it differs from the old rows and from the new ones.
    const open = (id: number, [flag, value]: [string, boolean]) =>
      [seen, projects].every((rows) => rows.find((p) => p.id === id)?.[flag as "hidden"] !== value);
    setFlags(
      Object.fromEntries(
        projects.map(({ id }) => [
          id,
          Object.fromEntries(Object.entries(flags[id] ?? {}).filter((entry) => open(id, entry))),
        ]),
      ),
    );
  }

  const root = useRef<HTMLDivElement>(null);
  const deleted = useRef<number>(null);
  const quick = useQuick();
  const remove = useDelete();
  const wide = useSyncExternalStore(
    onWide,
    () => window.matchMedia(WIDE).matches,
    () => true,
  );

  const all = projects.map((p) => ({ ...p, ...flags[p.id] }));
  const words = find.trim().toLowerCase();
  const fits = VIEWS.find(([key]) => key === view)![2];
  const shown = all.filter(
    (p) =>
      fits(p) && [p.title, p.repo, p.language, ...p.tags].join(" ").toLowerCase().includes(words),
  );
  // Part of a group can't be put in order: the numbers of the others would stand between.
  const orderable = !words && (view === "all" || view === "picks");
  const picks = useReorder(shown.filter(isPick), saveOrder);
  const rest = useReorder(
    shown.filter((p) => !isPick(p)),
    saveOrder,
  );

  const focus = (selector: string) => {
    const lost = !document.activeElement || document.activeElement === document.body;
    const to =
      root.current?.querySelector<HTMLElement>(selector) ??
      root.current?.querySelector<HTMLElement>(".seg [aria-pressed=true]");
    if (lost) to?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (deleted.current === null || projects.some((p) => p.id === deleted.current)) return;
    deleted.current = null;
    focus(".seg [aria-pressed=true]");
  }, [projects]);

  function flip(p: AdminProject, flag: keyof Flags) {
    const to = !p[flag];
    const show = (value: boolean) => () => {
      flushSync(() => setFlags((now) => ({ ...now, [p.id]: { ...now[p.id], [flag]: value } })));
      // The card can stand in the other group now, as a new element.
      focus(`[data-id="${p.id}"] [data-flag="${flag}"]`);
    };
    const done = {
      featured: to ? "Now a top pick" : "Not a top pick",
      hidden: to ? "Hidden now" : "Visible now",
    };
    void quick({
      apply: show(to),
      back: show(!to),
      save: () => updateProject(p.id, { [flag]: to }),
      undo: () => updateProject(p.id, { [flag]: !to }),
      done: done[flag],
      sorry: `We couldn't change ${p.title}`,
    });
  }

  async function drop(p: AdminProject) {
    const answer = await ask({
      title: `Delete ${p.title}?`,
      text:
        "Its text, tags and picture leave your site and this list. You can undo it right after. " +
        `The repository on GitHub stays.${p.hidden ? "" : " To take it off the site only, hide it."}`,
      acts: [
        { key: "delete", label: "Delete", look: "danger" },
        ...(p.hidden
          ? []
          : [{ key: "hide", label: "Hide it instead", look: "secondary" } as const]),
        { key: "keep", label: "Keep it", look: "secondary" },
      ],
    });
    if (answer === "hide") return flip(p, "hidden");
    if (answer !== "delete") return;
    deleted.current = p.id;
    await remove(p.title, () => deleteProject(p.id));
  }

  const switches = (p: AdminProject) => (
    <div className="sets">
      <Switch
        on={p.featured}
        data-flag="featured"
        aria-label={`Top pick: ${p.title}`}
        onClick={() => flip(p, "featured")}
      >
        Top pick
      </Switch>
      <Switch
        on={!p.hidden}
        data-flag="hidden"
        aria-label={`On the site: ${p.title}`}
        onClick={() => flip(p, "hidden")}
      >
        On the site
      </Switch>
    </div>
  );
  const tools = (p: AdminProject, order: typeof picks) => {
    const own = (
      <span className="ends">
        <Link
          className="ibtn wet"
          href={`/admin/projects/${p.repo}`}
          aria-label={`Edit ${p.title}`}
        >
          <Pencil className="i" aria-hidden />
        </Link>
        <button
          type="button"
          className="ibtn wet red"
          aria-label={`Delete ${p.title}`}
          onClick={() => void drop(p)}
        >
          <Trash2 className="i" aria-hidden />
        </button>
      </span>
    );
    return orderable ? (
      <Hand order={order} id={p.id}>
        {own}
      </Hand>
    ) : (
      <div className="hand">{own}</div>
    );
  };

  if (!projects.length)
    return (
      <EmptyState
        icon={FolderGit2}
        title="No projects yet"
        text="Add a repository, and its card appears on your site."
      >
        <Link className="btn primary lit" href="/admin/projects/new">
          <Plus className="i" aria-hidden />
          Add project
        </Link>
      </EmptyState>
    );

  const widths = slots(picks.rows.length);
  const both = picks.rows.length > 0 && rest.rows.length > 0;
  const clear = () => {
    setFind("");
    setView("all");
    root.current?.querySelector<HTMLElement>("#find")?.focus();
  };

  return (
    <div ref={root}>
      <div className="tools2">
        <div className="find">
          <Search className="i" aria-hidden />
          <input
            className="in"
            id="find"
            type="search"
            placeholder="Search projects"
            aria-label="Search projects"
            value={find}
            onChange={(e) => setFind(e.target.value)}
          />
        </div>
        <Segment
          aria-label="Show"
          options={VIEWS.map(
            ([key, label, test]) => [key, label, all.filter(test).length] as const,
          )}
          chosen={view}
          onChoose={setView}
        />
        <p className="vh" role="status">
          {pluralize(shown.length, "project")} shown
        </p>
      </div>

      {!shown.length ? (
        <EmptyState
          icon={Search}
          title={words ? `Nothing found for "${find.trim()}"` : "Nothing here"}
          text={
            words
              ? "Try the name, the repository, the language or a tag."
              : "No project fits this view."
          }
        >
          <button type="button" className="btn secondary wet" onClick={clear}>
            Show all projects
          </button>
        </EmptyState>
      ) : null}
      {shown.length && !orderable ? (
        <p className="hint order-hint">To change the order, show all projects.</p>
      ) : null}

      <div className={both ? "halves" : undefined} {...alive}>
        {picks.rows.length > 0 && (
          <section className="list-part">
            <header>
              <h2>Top picks</h2>
              <p>
                Exactly as your site shows them.
                {orderable ? " Drag a card to another place." : ""}
              </p>
            </header>
            <div className="picks mine">
              {picks.rows.map((p, i) => (
                <PickCard
                  key={p.id}
                  project={cardOf(p)}
                  width={wide ? widths[i]! : 6}
                  className=""
                  data-alive=""
                  {...picks.itemProps(p.id)}
                >
                  <div className="acts">
                    {switches(p)}
                    {tools(p, picks)}
                  </div>
                </PickCard>
              ))}
            </div>
          </section>
        )}
        {rest.rows.length > 0 && (
          <section className="list-part">
            <header>
              <h2>More projects</h2>
              <p>The list below the top picks. Hidden projects stay here until you show them.</p>
            </header>
            <ul className="rows2">
              {rest.rows.map((p) => (
                <li
                  key={p.id}
                  className={p.hidden ? "it off" : "it"}
                  data-alive=""
                  {...rest.itemProps(p.id)}
                >
                  <div className="pic">
                    <ProjectArt
                      picture={p.picture}
                      title={p.title}
                      language={p.language}
                      sizes="104px"
                    />
                  </div>
                  <div className="main">
                    <div className="line">
                      <b>{p.title}</b>
                      {p.hidden ? (
                        <span className="tag quiet">
                          <EyeOff className="i" aria-hidden />
                          Hidden
                        </span>
                      ) : null}
                    </div>
                    <p className="sub">
                      {p.repo}
                      {p.language ? ` / ${p.language}` : ""}
                    </p>
                  </div>
                  {switches(p)}
                  {tools(p, rest)}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
