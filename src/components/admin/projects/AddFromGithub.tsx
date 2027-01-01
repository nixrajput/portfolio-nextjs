"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { FolderGit2, X } from "lucide-react";
import { addProjects, fillEmptyTags } from "@/app/admin/actions";
import type { GithubOffers, Offer } from "@/app/api/admin/github-repos/route";
import { answerOf, errorKind, MESSAGES, type Failure } from "@/lib/admin-error";
import { LINE_MAX } from "@/lib/limits";
import { pluralize } from "@/utils/plural";
import { ask, Modal } from "../kit/Ask";
import { Bones } from "../kit/Bones";
import { EmptyState } from "../kit/EmptyState";
import { Note } from "../kit/Note";
import { toast } from "../kit/Toasts";
import { Field, tied } from "./parts";

async function load(signal: AbortSignal): Promise<GithubOffers | Failure> {
  const no = (kind: Failure["kind"], message: string): Failure => ({ ok: false, kind, message });
  try {
    const res = await fetch("/api/admin/github-repos", { signal });
    if (res.status === 401) return no("signed-out", "You are signed out. Log in, then try again.");
    if (res.status === 502) return no("server", "GitHub did not answer. Try again in a moment.");
    if (!res.ok) return no("server", MESSAGES.server);
    return (await res.json()) as GithubOffers;
  } catch (error) {
    const kind = errorKind(error);
    return no(kind, MESSAGES[kind]);
  }
}

function textOf({ kind, message }: Failure): string {
  if (kind === "offline") return "You are offline. Your choices are still here.";
  if (kind === "signed-out") return "You are signed out. Your choices are still here.";
  return kind === "server" ? "Your choices are still here. Try again." : message;
}

/** In a new tab, so that his choices stay. */
const login = ({ kind }: Failure) =>
  kind === "signed-out" ? (
    <a className="btn secondary wet" href="/login" target="_blank" rel="noopener">
      Login with GitHub
    </a>
  ) : null;

function doneText(added: number, skipped: number): string {
  if (!added) return "Nothing added. These projects are in your list already.";
  const were =
    skipped === 1 ? "1 was in your list already" : `${skipped} were in your list already`;
  const first = `${pluralize(added, "project")} added${skipped ? `, ${were}` : ""}.`;
  return added === 1
    ? `${first} It is hidden until you switch it on.`
    : `${first} They are hidden until you switch them on.`;
}

function Row({
  offer: { repo, language, description, tags },
  on,
  title,
  error,
  onToggle,
  onTitle,
}: {
  offer: Offer;
  on: boolean;
  title: string;
  error?: string;
  onToggle: () => void;
  onTitle: (title: string) => void;
}) {
  const id = `gh-${repo}`;
  const field = `title-${repo}`;
  return (
    <li>
      <input
        id={id}
        type="checkbox"
        checked={on}
        aria-describedby={description ? `${id}-d` : undefined}
        onChange={onToggle}
      />
      <div>
        <div className="line">
          <label htmlFor={id}>{repo}</label>
          {language ? <span className="tag quiet">{language}</span> : null}
        </div>
        {description ? (
          <p className="hint" id={`${id}-d`}>
            {description}
          </p>
        ) : null}
        {on ? (
          <Field name={field} label="Title" error={error}>
            <input
              {...tied(field, error, false)}
              className="in"
              autoComplete="off"
              aria-label={`Title of ${repo}`}
              maxLength={LINE_MAX}
              value={title}
              onChange={(e) => onTitle(e.target.value)}
            />
          </Field>
        ) : (
          <p className="hint">Title: {title}</p>
        )}
        {tags.length ? (
          <ul className="line" aria-label={`Tags of ${repo}`}>
            {tags.map((tag) => (
              <li className="tag" key={tag}>
                {tag}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </li>
  );
}

/** Projects without tags: one click gives them the topics of GitHub. */
function FillTags({ untagged }: { untagged: GithubOffers["untagged"] }) {
  const [state, setState] = useState<"open" | "busy" | Failure | number>("open");

  async function fill() {
    if (state === "busy") return;
    setState("busy");
    let count = 0;
    const result = await answerOf(async () => {
      const answer = await fillEmptyTags({ projects: untagged });
      count = answer.count ?? 0;
      return answer;
    });
    setState(result.ok ? count : result);
  }

  if (typeof state === "number")
    return (
      <div role="status">
        <Note tone="info" text={`Tags added to ${pluralize(state, "project")}.`} />
      </div>
    );
  if (typeof state === "object")
    return (
      <Note
        title="We couldn't add the tags"
        text={state.kind === "server" ? "Nothing has changed." : state.message}
        action={login(state)}
        again={() => void fill()}
      />
    );
  const one = untagged.length === 1;
  return (
    <Note
      tone="info"
      text={`${one ? "1 project in your list has" : `${untagged.length} projects in your list have`} no tags. GitHub has some for ${one ? "it" : "them"}.`}
      action={
        <button
          type="button"
          className="btn secondary wet"
          aria-busy={state === "busy"}
          onClick={() => void fill()}
        >
          {state === "busy" ? "Filling" : "Fill empty tags"}
        </button>
      }
    />
  );
}

function Dialog({ onClose }: { onClose: () => void }) {
  const [turn, setTurn] = useState(0);
  const [answer, setAnswer] = useState<GithubOffers | Failure | null>(null);
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState(false);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const stop = new AbortController();
    void load(stop.signal).then((result) => {
      if (stop.signal.aborted) return;
      setAnswer(result);
      if ("repos" in result)
        setPicked(Object.fromEntries(result.repos.map((r) => [r.repo, r.drawn])));
    });
    return () => stop.abort();
  }, [turn]);

  const offers = answer && "repos" in answer ? answer : null;
  // A repository can have the name of something that every object has, like "constructor".
  const titleOf = (r: Offer) => (Object.hasOwn(titles, r.repo) ? titles[r.repo]! : r.title);
  const chosen = offers?.repos.filter((r) => picked[r.repo]) ?? [];
  const errorOf = (r: Offer) =>
    tried && picked[r.repo] && !titleOf(r).trim() ? "Enter a title." : undefined;

  async function close() {
    if (saving) return;
    if (touched) {
      const sure = await ask({
        title: "Discard your choices?",
        text: "Nothing is added yet.",
        acts: [
          { key: "yes", label: "Discard choices", look: "danger" },
          { key: "no", label: "Keep choosing", look: "secondary" },
        ],
      });
      if (sure !== "yes") return;
    }
    onClose();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving || !chosen.length) return;
    setTried(true);
    const bad = chosen.find((r) => !titleOf(r).trim());
    if (bad) return document.getElementById(`f-title-${bad.repo}`)?.focus();
    setSaving(true);
    setFailure(null);
    let count = 0;
    const result = await answerOf(async () => {
      const added = await addProjects({
        projects: chosen.map((r) => ({ repo: r.repo, title: titleOf(r), tags: r.tags })),
      });
      count = added.count ?? 0;
      return added;
    });
    setSaving(false);
    if (result.ok) {
      toast(doneText(count, chosen.length - count));
      return onClose();
    }
    setFailure(result);
    button.current?.focus();
  }

  const change = (act: () => void) => {
    setTouched(true);
    act();
  };

  return (
    <Modal onCancel={() => void close()} aria-labelledby="github-heading">
      <form className="win rec" noValidate onSubmit={submit}>
        <header>
          <h2 ref={heading} id="github-heading" tabIndex={-1} data-first>
            Add from GitHub
          </h2>
          <button type="button" className="x wet" aria-label="Close" onClick={() => void close()}>
            <X className="i" aria-hidden />
          </button>
        </header>
        <div className="mid" inert={saving}>
          {!answer ? <Bones shape="rows" /> : null}
          {answer && !offers ? (
            <Note
              title="We couldn't load your repositories"
              text={(answer as Failure).message}
              action={login(answer as Failure)}
              again={() => {
                // The button goes away, and the focus would fall to the page.
                heading.current?.focus();
                setAnswer(null);
                setTurn(turn + 1);
              }}
            />
          ) : null}
          {offers?.untagged.length ? <FillTags untagged={offers.untagged} /> : null}
          {offers && !offers.repos.length ? (
            <EmptyState
              icon={FolderGit2}
              title="Nothing left to add"
              text="All your public repositories are in your list. Archived ones and forks don't count."
            />
          ) : null}
          {offers?.repos.length ? (
            <>
              <p className="hint">
                Those with a drawing come first and are chosen already. The others follow. In both
                groups, the last changed one is on top. New projects are hidden at first.
              </p>
              <ul className="offers" aria-label="Repositories">
                {offers.repos.map((r) => (
                  <Row
                    key={r.repo}
                    offer={r}
                    on={!!picked[r.repo]}
                    title={titleOf(r)}
                    error={errorOf(r)}
                    onToggle={() =>
                      change(() => setPicked((now) => ({ ...now, [r.repo]: !now[r.repo] })))
                    }
                    onTitle={(title) =>
                      change(() => setTitles((now) => ({ ...now, [r.repo]: title })))
                    }
                  />
                ))}
              </ul>
            </>
          ) : null}
        </div>
        {failure ? (
          <div className="form-note">
            <Note
              title="We couldn't add the projects"
              text={textOf(failure)}
              action={login(failure)}
            />
          </div>
        ) : null}
        <footer>
          <button type="button" className="btn secondary wet" onClick={() => void close()}>
            {offers && !offers.repos.length ? "Close" : "Cancel"}
          </button>
          {offers && !offers.repos.length ? null : (
            <button
              ref={button}
              type="submit"
              className="btn primary lit"
              disabled={!chosen.length}
              aria-busy={saving}
            >
              {saving
                ? "Adding"
                : `Add ${chosen.length ? pluralize(chosen.length, "project") : "projects"}`}
            </button>
          )}
        </footer>
      </form>
    </Modal>
  );
}

/** The button "Add from GitHub" and its dialog. */
export function AddFromGithub() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn secondary wet" onClick={() => setOpen(true)}>
        <FolderGit2 className="i" aria-hidden />
        Add from GitHub
      </button>
      {open ? <Dialog onClose={() => setOpen(false)} /> : null}
    </>
  );
}
