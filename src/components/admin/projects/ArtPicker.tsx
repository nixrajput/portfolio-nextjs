"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type ReactNode,
} from "react";
import { CloudUpload } from "lucide-react";
import ProjectArt from "@/components/art/ProjectArt";
import { apart, ART_KINDS, artOf, type ArtKind, type Picture } from "@/lib/art/kind";
import type { Drawings } from "@/lib/art/read";
import { PICTURE_LIMIT } from "@/lib/limits";
import { say } from "../kit/Toasts";
import { kindPicture, type Draft } from "./draft";
import { alive, Field, Segment, tied } from "./parts";
import { ART_TYPES, isSvg, linkError, refusal, send } from "./upload";

export const KIND_NAMES: Record<ArtKind, string> = {
  cli: "Command line tool",
  package: "Package or library",
  mobile: "Mobile app",
  web: "Web app",
  api: "API",
  desktop: "Desktop app",
  database: "Database tool",
  card: "Profile card",
};
const TABS = [
  ["art", "Our art"],
  ["kind", "Drawing by kind"],
  ["own", "Upload your own"],
] as const;
/** How many arts show before "Show all". */
const FIRST = 8;

type Choice = Partial<Pick<Draft, "coverImage" | "art" | "artSvg" | "kind">>;

function Cell({
  picture,
  on,
  onPick,
  language,
  children,
}: {
  picture: Picture;
  on: boolean;
  onPick?: () => void;
  language: string | null;
  children: ReactNode;
}) {
  return (
    <button type="button" className="cell" data-alive="" aria-pressed={on} onClick={onPick}>
      <ProjectArt picture={picture} title="" language={language} sizes="200px" />
      <span>{children}</span>
    </button>
  );
}

/**
 * The picture of a project: one of our arts, a drawing by kind, or his own file. A choice clears
 * the fields that would win over it: a cover wins over an upload, an upload over an art, an art
 * over the kind. Without a choice, the art named after the repository shows.
 */
export function ArtPicker({
  draft,
  picture,
  language,
  drawings,
  names,
  error,
  link,
  onLink,
  onBusy,
  onError,
  onPick,
}: {
  draft: Draft;
  /** What the draft shows now. */
  picture: Picture;
  language: string | null;
  drawings: Drawings;
  /** The titles of the projects, by repo. An art is named after its repo. */
  names: Record<string, string>;
  error?: string;
  /** The text that waits in the field for a link. */
  link: string;
  onLink: (link: string) => void;
  onBusy: (busy: boolean) => void;
  onError: (message?: string) => void;
  onPick: (choice: Choice) => void;
}) {
  const uploaded = draft.artSvg !== null;
  const art = artOf({ ...draft, repo: draft.repo.trim() }, Object.keys(drawings.arts));
  const [tab, setTab] = useState<(typeof TABS)[number][0]>(
    draft.coverImage || uploaded || link ? "own" : art ? "art" : "kind",
  );
  const [all, setAll] = useState(false);
  const [up, setUp] = useState<{ name: string; part: number } | null>(null);
  const uploading = !!up;
  useEffect(() => onBusy(uploading), [uploading, onBusy]);
  const [over, setOver] = useState(false);
  // A newer choice wins over an upload that is still on its way.
  const turn = useRef(0);
  useEffect(() => {
    turn.current = 0;
    // An upload that ends after "Discard" changes nothing.
    return () => void (turn.current = -1);
  }, []);
  const files = useRef<HTMLInputElement>(null);

  const pick = (choice: Choice) => {
    turn.current++;
    setUp(null);
    onError();
    onLink("");
    onPick({ coverImage: null, art: null, artSvg: null, ...choice });
  };

  const [firstArt] = useState(draft.art);
  const arts = useMemo(() => {
    const list = Object.entries(drawings.arts).map(([name, svg], i) => ({
      name,
      picture: { type: "svg", svg: apart(svg, `a${i}-`) } as const,
    }));
    const rank = (name: string) => (name === draft.repo ? 0 : name === firstArt ? 1 : 2);
    return list.sort((a, b) => rank(a.name) - rank(b.name));
  }, [drawings, draft.repo, firstArt]);

  async function take(file: File | undefined) {
    if (!file) return;
    const no = refusal(file, true);
    onError(no ?? undefined);
    if (no) return;
    const mine = ++turn.current;
    setUp({ name: file.name, part: 0 });
    try {
      const drawing = isSvg(file);
      const got = await send(file, drawing ? "art" : "projects", (part) => {
        if (mine === turn.current) setUp({ name: file.name, part });
      });
      if (mine !== turn.current) return;
      pick(drawing ? { artSvg: got } : { coverImage: got });
      say("Uploaded.");
    } catch (e) {
      if (mine !== turn.current) return;
      setUp(null);
      onError((e as Error).message);
    }
  }

  function takeLink() {
    const no = linkError(link);
    onError(no);
    if (no) return;
    pick({ coverImage: link.trim() });
  }

  const drag = (on: boolean) => (e: DragEvent) => {
    e.preventDefault();
    setOver(on);
  };
  const own = !!draft.coverImage || uploaded || !!draft.art;
  const percent = Math.round((up?.part ?? 0) * 100);

  return (
    <Field name="picture" label="Picture" group error={error}>
      <div className="picker" {...alive}>
        <Segment
          aria-label="Where the picture comes from"
          options={TABS}
          chosen={tab}
          onChoose={setTab}
        />
        {tab === "art" && (
          <>
            <div className="cells">
              {(all ? arts : arts.slice(0, FIRST)).map(({ name, picture }) => (
                <Cell
                  key={name}
                  picture={picture}
                  language={language}
                  on={!draft.coverImage && !uploaded && art === name}
                  onPick={() => pick({ art: name })}
                >
                  {names[name] ?? name}
                  {name === draft.repo ? <small>Made for this project</small> : null}
                </Cell>
              ))}
            </div>
            <p className="more-art">
              <button
                type="button"
                className="btn sm secondary wet"
                aria-expanded={all}
                onClick={() => setAll(!all)}
              >
                {all ? "Show fewer" : `Show all ${arts.length}`}
              </button>
            </p>
          </>
        )}
        {tab === "kind" && (
          <>
            <p className="hint">Each one takes the real name and the language of the project.</p>
            <div className="cells">
              {ART_KINDS.map((kind) => (
                <Cell
                  key={kind}
                  picture={kindPicture(kind, { ...draft, language }, drawings.kinds, `k${kind}-`)}
                  language={language}
                  on={!own && draft.kind === kind}
                  onPick={() => pick({ kind })}
                >
                  {KIND_NAMES[kind]}
                </Cell>
              ))}
            </div>
          </>
        )}
        {tab === "own" && (
          <>
            {draft.coverImage || uploaded ? (
              <div className="cells">
                <Cell
                  picture={
                    picture.type === "svg" ? { ...picture, svg: apart(picture.svg, "o-") } : picture
                  }
                  language={language}
                  on
                >
                  {draft.coverImage ? "Your cover image" : "Your art"}
                </Cell>
              </div>
            ) : null}
            {up ? (
              <div
                className="load"
                style={{ "--p": up.part } as CSSProperties}
                role="progressbar"
                aria-label={`Uploading ${up.name}`}
                aria-valuenow={percent}
              >
                <span>
                  Uploading<small>{up.name}</small>
                </span>
                <b>{percent}%</b>
              </div>
            ) : (
              <button
                type="button"
                className={over ? "put over" : "put"}
                onClick={() => files.current!.click()}
                onDragEnter={drag(true)}
                onDragOver={drag(true)}
                onDragLeave={drag(false)}
                onDrop={(e) => {
                  drag(false)(e);
                  void take(e.dataTransfer.files[0]);
                }}
              >
                <CloudUpload className="i" aria-hidden />
                <b>Choose a file or drop it here</b>
                <small>
                  SVG up to 50 KB becomes living art and follows theme and colours. JPG, PNG, WebP,
                  AVIF or GIF {PICTURE_LIMIT} becomes a cover image.
                </small>
              </button>
            )}
            <input
              ref={files}
              type="file"
              hidden
              accept={ART_TYPES}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                void take(file);
              }}
            />
            <div className="or">
              <input
                {...tied("picture", error, false)}
                className="in"
                type="url"
                placeholder="Or paste the link of an image"
                aria-label="Link of a cover image"
                value={link}
                onChange={(e) => onLink(e.target.value)}
                onKeyDown={(e) => {
                  // Enter would save the whole form.
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  takeLink();
                }}
              />
              <button type="button" className="btn secondary wet" onClick={takeLink}>
                Use
              </button>
            </div>
          </>
        )}
      </div>
    </Field>
  );
}
