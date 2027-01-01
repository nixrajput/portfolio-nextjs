"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { X } from "lucide-react";
import { saveProject } from "@/app/admin/projects/save";
import ArtMotion from "@/components/art/ArtMotion";
import ProjectArt from "@/components/art/ProjectArt";
import { PickCard } from "@/components/home/PickCard";
import { ProjectRow } from "@/components/home/ProjectRow";
import { RealSize } from "@/components/real/RealSize";
import { useAnnounceValue } from "@/hooks/useAnnounceValue";
import type { ActionResult } from "@/lib/admin-error";
import type { AdminProject } from "@/lib/admin-projects";
import { ART_KINDS } from "@/lib/art/kind";
import type { Drawings } from "@/lib/art/read";
import type { ProjectView } from "@/lib/projects";
import { slots } from "@/lib/slots";
import { Note } from "../kit/Note";
import { SaveBar } from "../kit/SaveBar";
import { toast } from "../kit/Toasts";
import { useDirtyForm } from "../useDirtyForm";
import { ArtPicker, KIND_NAMES } from "./ArtPicker";
import {
  addTags,
  blank,
  changesOf,
  draftOf,
  errorsOf,
  viewOfDraft,
  type Draft,
  type Errors,
} from "./draft";
import { Field, Segment, Switch, tied } from "./parts";
import { shotError, ShotsField } from "./ShotsField";
import { linkError } from "./upload";

/** What the editor knows about the other projects: their names and their places. */
export type Other = Pick<AdminProject, "id" | "repo" | "title" | "order" | "featured" | "hidden">;

const KINDS = [
  ...ART_KINDS.map((kind) => [kind, KIND_NAMES[kind]] as const),
  ["", "Not set"],
] as const;

/** Text that waits in a field for Enter, "Add" or "Use". A save takes it too. */
const NOTHING = { tag: "", shot: "", cover: "" };

const isRedirect = (error: unknown) =>
  String((error as { digest?: unknown } | null)?.digest).startsWith("NEXT_REDIRECT");

function TagBox({
  tags,
  text,
  setText,
  onChange,
}: {
  tags: string[];
  text: string;
  setText: (text: string) => void;
  onChange: (tags: string[]) => void;
}) {
  const add = (more: string) => {
    onChange(addTags(tags, more));
    setText("");
  };
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      add(text);
    } else if (e.key === "Backspace" && !text) onChange(tags.slice(0, -1));
  };
  return (
    <div
      className="in tag-box"
      onClick={(e) =>
        e.target === e.currentTarget && e.currentTarget.querySelector("input")!.focus()
      }
    >
      {tags.map((tag, i) => (
        <span className="chip" key={i}>
          {tag}
          <button
            type="button"
            aria-label={`Remove ${tag}`}
            onClick={(e) => {
              e.currentTarget.closest(".tag-box")!.querySelector("input")!.focus();
              onChange(tags.filter((_, k) => k !== i));
            }}
          >
            <X className="i" aria-hidden />
          </button>
        </span>
      ))}
      <input
        {...tied("tags")}
        autoComplete="off"
        placeholder={tags.length ? "" : "Flutter, Dart"}
        value={text}
        onChange={(e) =>
          e.target.value.includes(",") ? add(e.target.value) : setText(e.target.value)
        }
        onKeyDown={key}
        onBlur={() => text.trim() && add(text)}
      />
    </div>
  );
}

function Look({ draft, view, others }: { draft: Draft; view: ProjectView; others: Other[] }) {
  const id = view.id;
  const order = Number(draft.order) || 0;
  const group = others.filter((p) => !p.hidden && p.featured === draft.featured);
  // As the site sorts them: by order, and a new one after its equals.
  const before = group.filter((p) => p.order < order || (p.order === order && (!id || p.id < id)));
  const place = before.length;
  const count = group.length + 1;
  const widths = slots(count);
  // RealSize measures once, so another shape of the card is another box. A new picture plays anew.
  const shape = `${draft.featured} ${widths[place]} ${widths[place - 1]}`;
  const picture = draft.coverImage ?? draft.artSvg ?? draft.art ?? draft.kind ?? "";

  return (
    <aside className="look-side" aria-label="Preview of the card">
      <p>
        <b>Preview</b>
        <span>
          {draft.hidden
            ? "Not on the site"
            : draft.featured
              ? `Top pick ${place + 1} of ${count}`
              : `Place ${place + 1} of ${count} in the list`}
        </span>
      </p>
      {draft.hidden ? <Note tone="warn" text="Hidden. Nobody sees this card." /> : null}
      <div className={draft.hidden ? "unseen" : undefined}>
        <ArtMotion>
          <RealSize key={shape + picture} card="[data-card]">
            {draft.featured ? (
              <div className="picks">
                {/* Unseen: with the card before it the site decides on which side the picture is. */}
                {place > 0 && (
                  <article className={`pick w${widths[place - 1]}`} style={{ display: "none" }} />
                )}
                <PickCard project={view} width={widths[place]!} className="" />
              </div>
            ) : (
              <div className="rows">
                <ProjectRow project={view} />
              </div>
            )}
          </RealSize>
          {draft.featured ? null : (
            <>
              <p className="hint">
                In the list there is no picture. It shows in the quick view, and on the large card
                of a top pick.
              </p>
              <div className="look-art" key={picture}>
                <ProjectArt
                  picture={view.picture}
                  title={view.title}
                  language={view.language}
                  sizes="260px"
                />
              </div>
            </>
          )}
        </ArtMotion>
      </div>
    </aside>
  );
}

/** Adds a project, or changes "project". It saves only what changed. */
export function ProjectEditor({
  project,
  others,
  drawings,
}: {
  project: AdminProject | null;
  others: Other[];
  drawings: Drawings;
}) {
  // What the server has. It moves on with each save.
  const [base, setBase] = useState<Draft>(() =>
    project ? draftOf(project) : blank(Math.max(-1, ...others.map((p) => p.order)) + 1),
  );
  const [draft, setDraft] = useState(base);
  const [errors, setErrors] = useState<Errors>({});
  const [resets, setResets] = useState(0);
  const [waiting, setWaiting] = useState(NOTHING);
  const [coverUp, setCoverUp] = useState(false);
  const [shotsUp, setShotsUp] = useState(false);
  // Another repository has another address, and the save goes there.
  const moves = !project || draft.repo.trim() !== base.repo;

  const change = (patch: Partial<Draft>) => {
    setDraft((now) => ({ ...now, ...patch }));
    // A field that was wrong is checked again with each letter.
    const checked = errorsOf({ ...draft, ...patch }, others);
    setErrors((now) =>
      Object.fromEntries(
        Object.entries(now).map(([key, was]) => [key, key in patch ? checked[key as "repo"] : was]),
      ),
    );
  };
  const problem = (key: keyof Errors) => (message?: string) =>
    setErrors((now) => ({ ...now, [key]: message }));
  const wait = (key: keyof typeof NOTHING, field?: keyof Errors) => (text: string) => {
    setWaiting((now) => ({ ...now, [key]: text }));
    if (field) problem(field)();
  };
  /** When he leaves a field that has a text. */
  const leave = (key: "repo" | "title" | "order") => () =>
    draft[key].trim() && problem(key)(errorsOf(draft, others)[key]);

  async function save(): Promise<ActionResult> {
    const { tag, shot, cover } = waiting;
    const wrong = errorsOf(draft, others);
    if (cover.trim()) wrong.picture = linkError(cover);
    if (shot.trim()) wrong.screenshots = shotError(shot, draft.screenshots);
    const keys = ["repo", "title", "picture", "screenshots", "order"] as const;
    const first = keys.find((key) => wrong[key]);
    if (first) {
      setErrors((now) => ({ ...now, ...wrong }));
      document.getElementById(`f-${first}`)?.focus();
      return { ok: false, kind: "invalid", message: wrong[first]! };
    }
    if (coverUp || shotsUp) {
      const message = "The picture is still uploading. Save again in a moment.";
      return { ok: false, kind: "invalid", message };
    }
    const full: Draft = {
      ...draft,
      tags: addTags(draft.tags, tag),
      ...(cover.trim() && { coverImage: cover.trim(), art: null, artSvg: null }),
      screenshots: shot.trim() ? [...draft.screenshots, shot.trim()] : draft.screenshots,
    };
    if (tag || shot || cover)
      flushSync(() => {
        setDraft(full);
        setWaiting(NOTHING);
      });
    try {
      const result = await saveProject(project?.id ?? null, changesOf(full, project && base));
      if (result.ok) setBase(full);
      return result;
    } catch (error) {
      // The save worked and the page goes to its new address.
      if (!isRedirect(error)) throw error;
      toast(project ? "Project saved" : "Project added");
      return { ok: true };
    }
  }

  const { attach, ready, ...form } = useDirtyForm({
    what: base.title || "this project",
    id: `project:${project?.id ?? "new"}`,
    now: { ...draft, waiting },
    base: { ...base, waiting: NOTHING },
    restore({ waiting: text, ...typed }) {
      setDraft({ ...base, ...typed });
      setWaiting(text ?? NOTHING);
      setResets((n) => n + 1);
    },
    save,
    moved(sent) {
      const next: Draft & { waiting?: unknown } = { ...sent };
      delete next.waiting;
      setBase(next);
    },
    discard() {
      setDraft(base);
      setWaiting(NOTHING);
      setErrors({});
      setResets((n) => n + 1);
    },
  });
  // Most fields here are no fields of the browser, so one hidden field speaks for all of them.
  // An upload counts as unsaved, so leaving asks.
  const all = JSON.stringify([draft, waiting, coverUp || shotsUp]);
  const hidden = useAnnounceValue(all);

  const view = useMemo(
    () => viewOfDraft(draft, project, drawings, "me-"),
    [draft, project, drawings],
  );
  const names = useMemo(
    () =>
      Object.fromEntries([...others, ...(project ? [project] : [])].map((p) => [p.repo, p.title])),
    [others, project],
  );
  const text = (key: "repo" | "title" | "order" | "customBlurb") => ({
    className: "in",
    autoComplete: "off",
    value: draft[key],
    onChange: (e: { target: { value: string } }) => change({ [key]: e.target.value }),
  });

  return (
    <div className="edit">
      {/* A save that goes to another address takes this form away, so nothing may be typed then. */}
      <form ref={attach} noValidate inert={!ready || (moves && form.state === "saving")}>
        <input ref={hidden} type="hidden" name="draft" value={all} readOnly />
        <div className="set">
          <div className="pair">
            <Field
              name="repo"
              label="GitHub repository"
              hint="Only the name, not the link."
              error={errors.repo}
            >
              <input
                {...text("repo")}
                {...tied("repo", errors.repo)}
                autoCapitalize="none"
                spellCheck={false}
                placeholder="siphon"
                onBlur={leave("repo")}
              />
            </Field>
            <Field name="title" label="Title" error={errors.title}>
              <input
                {...text("title")}
                {...tied("title", errors.title, false)}
                placeholder="Project title"
                onBlur={leave("title")}
              />
            </Field>
          </div>
          <Field
            name="customBlurb"
            label="Your own text"
            optional
            hint="Empty: the card shows the description from GitHub, as in grey above."
          >
            <textarea
              {...text("customBlurb")}
              {...tied("customBlurb")}
              rows={2}
              placeholder={project?.about ?? ""}
            />
          </Field>
          <Field
            name="tags"
            label="Tags"
            optional
            hint="Press Enter or type a comma after each tag. The language comes from GitHub."
          >
            <TagBox
              tags={draft.tags}
              text={waiting.tag}
              setText={wait("tag")}
              onChange={(tags) => change({ tags })}
            />
          </Field>
          <Field
            name="kind"
            label="Kind"
            group
            hint="It decides the drawing while the project has no own picture. Not set: the site takes the drawing made for this repository, else one that fits the texts."
          >
            <Segment
              className="kinds"
              aria-labelledby="l-kind"
              options={KINDS}
              chosen={draft.kind ?? ""}
              onChoose={(kind) => change({ kind: kind || null })}
            />
          </Field>
        </div>
        <div className="set">
          <ArtPicker
            key={resets}
            draft={draft}
            picture={view.picture}
            language={view.language}
            drawings={drawings}
            names={names}
            error={errors.picture}
            link={waiting.cover}
            onLink={wait("cover", "picture")}
            onBusy={setCoverUp}
            onError={problem("picture")}
            onPick={change}
          />
        </div>
        <div className="set">
          <ShotsField
            key={resets}
            shots={draft.screenshots}
            error={errors.screenshots}
            link={waiting.shot}
            onLink={wait("shot", "screenshots")}
            onBusy={setShotsUp}
            onError={problem("screenshots")}
            onChange={(step) => setDraft((now) => ({ ...now, screenshots: step(now.screenshots) }))}
          />
        </div>
        <div className="set">
          <div className="pair">
            <Field
              name="order"
              label="Place in the order"
              hint="Lower comes first. You can also drag the card in the list."
              error={errors.order}
            >
              <input
                {...text("order")}
                {...tied("order", errors.order)}
                inputMode="numeric"
                onBlur={leave("order")}
              />
            </Field>
            <div className="field" role="group" aria-labelledby="l-shown">
              <div className="name-row">
                <span id="l-shown">On your site</span>
              </div>
              <Switch on={draft.featured} onClick={() => change({ featured: !draft.featured })}>
                Top pick, with a large card
              </Switch>
              <Switch on={!draft.hidden} onClick={() => change({ hidden: !draft.hidden })}>
                Visible on the site
              </Switch>
            </div>
          </div>
        </div>
      </form>
      <Look draft={draft} view={view} others={others} />
      <SaveBar form={form} />
    </div>
  );
}
