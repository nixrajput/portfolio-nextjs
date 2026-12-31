"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { ArrowLeft, ArrowRight, CircleAlert, Clock, Lock, Undo2, WifiOff, X } from "lucide-react";
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { flushSync } from "react-dom";
import { RealSize } from "@/components/real/RealSize";
import { Voice, type VoiceView } from "@/components/testimonials/Voice";
import { useMounted } from "@/hooks/useMounted";
import { getCroppedImageFile } from "@/lib/crop-image";
import { PICTURE_TOO_LARGE } from "@/lib/limits";
import { pill } from "@/lib/liquid/pill";
import { isLive } from "@/lib/look";
import { forgetDraft, keepDraft, readDraft } from "@/lib/testimonials/draft";
import {
  check,
  Field,
  idOf,
  LEAST,
  LIMIT,
  LINKS,
  sizeOf,
  TextInput,
  TITLES,
  wired,
  type FieldName,
  type LinkName,
  type Values,
} from "./form/Fields";
import { FormRail } from "./form/FormRail";
import { LinkFields } from "./form/LinkFields";
import { areaOf, PhotoField, type Photo } from "./form/PhotoField";
import { carry, SentScene } from "./form/SentScene";
import "@/styles/form.css";

const ABOUT: FieldName[] = ["name", "email", "relationship"];
const NAMES = Object.keys(TITLES) as FieldName[];
const QUICK = [
  "Colleague",
  "Manager",
  "Client",
  "Mentor",
  "Mentee",
  "Professor",
  "Teacher",
  "Open source contributor",
  "Friend",
  "Classmate",
];

/** Why nothing was sent. "refused" carries the words of the server, which it writes for people. */
type Problem = "offline" | "server" | "limit" | { refused: string };

const NOTES = {
  offline: [WifiOff, "warn", "You are offline", "Connect again, then send it."],
  server: [CircleAlert, "bad", "Something went wrong. Try again.", ""],
  limit: [Clock, "warn", "Too many tries", "Try again in an hour."],
} as const;

async function post(data: FormData, photo: Photo | null): Promise<"sent" | Problem> {
  if (photo) {
    try {
      data.set("image", await getCroppedImageFile(photo.url, areaOf(photo)));
    } catch {
      return { refused: "We couldn't use this photo. Choose another one." };
    }
  }
  const answer = await fetch("/api/testimonials", { method: "POST", body: data }).catch(() => null);
  if (answer?.ok) return "sent";
  if (!answer) return navigator.onLine ? "server" : "offline";
  if (answer.status === 429) return "limit";
  if (answer.status === 413) return { refused: PICTURE_TOO_LARGE };
  if (answer.status === 400) {
    const body = (await answer.json().catch(() => null)) as { error?: string } | null;
    if (body?.error) return { refused: body.error };
  }
  return "server";
}

/**
 * The send that is on its way. It outlives its form: a closed dialog takes the form away, and the
 * form of the next opening must not send a second time.
 */
let onItsWay: Promise<"sent" | Problem> | null = null;

/** Why the last send failed, for the form of the next opening. Empty after the next send. */
let failed: Problem | null = null;

/** The last send had a photo. Neither it nor the email address is kept for the next form. */
let hadPhoto = false;

const failedBefore = () =>
  onItsWay ? null : failed === "offline" && navigator.onLine ? "server" : failed;

/** The answers that stand in the form. */
const read = (form: HTMLFormElement): Values =>
  Object.fromEntries(
    [...new FormData(form)].filter(([name, value]) => name in TITLES && value !== ""),
  );

/** Opens the dialog out of the button that asked for it. */
export function growFrom(box: HTMLElement, button: HTMLElement | null) {
  if (!button || !isLive()) return;
  const a = button.getBoundingClientRect();
  const b = box.getBoundingClientRect();
  const within = (v: number) => Math.min(b.height - 44, Math.max(0, v));
  const sides = [
    within(a.top - b.top),
    Math.max(0, b.right - a.right),
    within(b.bottom - a.bottom),
    Math.max(0, a.left - b.left),
  ];
  box.animate(
    {
      clipPath: [
        `inset(${sides.map((v) => `${v}px`).join(" ")} round 24px)`,
        "inset(0px 0px 0px 0px round 28px)",
      ],
    },
    { duration: 480, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  );
  for (const child of box.children)
    child.animate({ opacity: [0, 0, 1] }, { duration: 320, easing: "ease-out" });
}

function Answers({
  again,
  onAgain,
  onSent,
}: {
  /** The form came anew: the first field takes the focus. */
  again: boolean;
  onAgain(): void;
  /** The server has it. The two elements are what the drop starts from. */
  onSent(card: HTMLElement | null, button: HTMLElement | null): void;
}) {
  const mounted = useMounted();
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<Values>({});
  const [tried, setTried] = useState(false);
  const [open, setOpen] = useState<LinkName[]>([]);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [kept, setKept] = useState(false);
  const [sending, setSending] = useState(() => !!onItsWay);
  const [late] = useState(failedBefore);
  const [problem, setProblem] = useState<Problem | null>(late);
  // An earlier form sent, and its email address and photo went away with it.
  const [lost, setLost] = useState(sending || !!late);
  const busy = useRef(sending);
  const touched = useRef(new Set<string>());
  const form = useRef<HTMLFormElement>(null);
  const answers = useRef<HTMLDivElement>(null);
  const chosen = useRef<ReturnType<typeof pill>>(null);
  const card = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const alert = useRef<HTMLDivElement>(null);

  const text = (name: FieldName) => (values[name] ?? "").trim();
  const wrong = NAMES.filter((name) => errors[name]);

  useEffect(() => {
    const el = form.current!;
    // What was typed before React ran counts more than the draft.
    const typed = read(el);
    const draft = readDraft();
    for (const [name, value] of Object.entries(draft ?? {})) {
      const input = el.elements.namedItem(name) as HTMLInputElement | null;
      if (input && !input.value) input.value = value;
    }
    if (draft) {
      // Storage and typed text exist only in the browser, after the server's page.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setKept(true);
      setOpen(LINKS.map(([name]) => name).filter((name) => draft[name]));
    }
    setValues({ ...draft, ...typed });
    if (again) document.getElementById(idOf("name"))!.focus();
  }, [again]);

  useEffect(() => {
    const box = answers.current!;
    const made = pill(box, () => box.querySelector(":scope > [aria-pressed=true]"));
    chosen.current = made;
    return () => made.off();
  }, []);
  useEffect(() => chosen.current!.go(), [values.relationship]);

  // A page with errors says so in its title.
  const faulty = wrong.length > 0;
  useEffect(() => {
    if (!faulty) return;
    const title = document.title;
    document.title = `Error: ${title}`;
    return () => {
      document.title = title;
    };
  }, [faulty]);

  const judge = (name: FieldName, value: string) =>
    setErrors((old) => ({ ...old, [name]: check(name, value) || undefined }));

  function change(name: FieldName, value: string) {
    const next = { ...values, [name]: value };
    setValues(next);
    keepDraft(next as Record<string, string>);
    touched.current.add(name);
    // While typing: only a message that is there already, and the limit of the text.
    if (errors[name] || (name === "content" && sizeOf(value) > LIMIT)) judge(name, value);
  }

  const onChange = (e: ChangeEvent<HTMLFormElement>) => {
    const { name, value } = e.target as unknown as HTMLInputElement;
    if (name in TITLES) change(name as FieldName, value);
  };

  const onBlur = (e: FocusEvent<HTMLFormElement>) => {
    // Only on the way into another field. A message that comes while a button is pressed would
    // move that button away from under the pointer, and the click would be lost.
    if (!(e.relatedTarget as Element | null)?.matches("input, textarea")) return;
    const { name, value } = e.target as unknown as HTMLInputElement;
    if (touched.current.has(name) && value?.trim()) judge(name as FieldName, value);
  };

  const focus = (name: string) => {
    const el = document.getElementById(idOf(name));
    el?.focus();
    el?.scrollIntoView({ block: "nearest" });
  };

  // On Tab a browser brings only the caret of a text field into sight, not the whole field.
  const onKeyUp = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key === "Tab") (e.target as Element).scrollIntoView({ block: "nearest" });
  };

  function quick(word: string) {
    (form.current!.elements.namedItem("relationship") as HTMLInputElement).value = word;
    change("relationship", word);
  }

  function closeLink(name: LinkName) {
    setOpen((old) => old.filter((n) => n !== name));
    setErrors((old) => ({ ...old, [name]: undefined }));
    const next = { ...values, [name]: "" };
    setValues(next);
    keepDraft(next as Record<string, string>);
  }

  function startAgain() {
    forgetDraft();
    failed = null;
    onAgain();
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy.current) return;
    const el = form.current!;
    const now = read(el);
    const found: Values = {};
    for (const name of NAMES) {
      const message = check(name, now[name] ?? "");
      if (message) found[name] = message;
    }
    flushSync(() => {
      setErrors(found);
      setTried(true);
      setProblem(null);
    });
    const first = Object.keys(found)[0];
    if (first) return focus(first);

    busy.current = true;
    const data = new FormData(el);
    setSending(true);
    setLost(false);
    hadPhoto = !!photo;
    failed = null;
    onItsWay = post(data, photo).then((outcome) => {
      onItsWay = null;
      if (outcome !== "sent") failed = outcome;
      return outcome;
    });
    end(await onItsWay);
  }

  function end(outcome: "sent" | Problem) {
    if (outcome === "sent") {
      forgetDraft();
      // Also when the dialog is closed by now, and the elements are gone.
      onSent(card.current, button.current);
      return;
    }
    busy.current = false;
    flushSync(() => {
      setSending(false);
      setProblem(outcome);
    });
    alert.current?.focus({ preventScroll: true });
    button.current?.scrollIntoView({ block: "nearest" });
    alert.current?.scrollIntoView({ block: "nearest" });
  }

  // The answer to a send of an earlier form belongs to this one.
  const answered = useEffectEvent(end);
  useEffect(() => {
    let here = true;
    void onItsWay?.then((outcome) => here && answered(outcome));
    return () => {
      here = false;
    };
  }, []);

  const voice: VoiceView = {
    name: text("name"),
    relationship: text("relationship"),
    content: text("content"),
    imageUrl: photo?.preview || null,
    links: LINKS.filter(([name]) => text(name) && !check(name, text(name))).map(([, , kind]) => ({
      kind,
      url: "#",
    })),
  };
  const progress = {
    about: ABOUT.filter((name) => !check(name, text(name))).length / ABOUT.length,
    words: !check("content", text("content")),
    typed: text("content").length / LEAST,
    extra: !!photo || voice.links.length > 0,
  };
  const left = LIMIT - sizeOf(values.content ?? "");
  const said =
    left < 0
      ? "The text is too long."
      : left <= 20
        ? "20 characters left or fewer."
        : left <= 100
          ? "100 characters left or fewer."
          : "";
  const note =
    problem &&
    (typeof problem === "string"
      ? NOTES[problem]
      : ([CircleAlert, "bad", problem.refused, ""] as const));
  const Icon = note?.[0];
  const retry = problem === "offline" || problem === "server";

  return (
    <>
      {kept && !sending && (
        <div className="note kept">
          <Undo2 className="i" aria-hidden />
          <div>
            <strong>
              {late && problem ? "Your testimonial was not sent" : "We kept your text"}
            </strong>
            You can go on where you stopped.
            {lost && ` Enter your email address${hadPhoto ? " and choose your photo" : ""} again.`}
          </div>
          <button type="button" className="link wet" onClick={startAgain}>
            Start again
          </button>
        </div>
      )}
      <form
        ref={form}
        noValidate
        onSubmit={submit}
        onChange={onChange}
        onBlur={onBlur}
        onKeyUp={onKeyUp}
        aria-busy={sending}
      >
        {tried && wrong.length > 1 && (
          <div className="note bad sum" role="alert">
            <CircleAlert className="i" aria-hidden />
            <div>
              <strong>{wrong.length} answers need a change</strong>
              <ul>
                {wrong.map((name) => (
                  <li key={name}>
                    <a
                      href={`#${idOf(name)}`}
                      onClick={(e) => {
                        e.preventDefault();
                        focus(name);
                      }}
                    >
                      {TITLES[name]}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        <FormRail progress={progress} inert={sending}>
          <fieldset>
            <legend>About you</legend>
            <div className="pair">
              <TextInput name="name" error={errors.name} autoComplete="name" required />
              <TextInput
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                maxLength={200}
                error={errors.email}
                hint={
                  <>
                    <Lock className="i" aria-hidden />
                    Kept private. It never shows on the site.
                  </>
                }
              />
            </div>
            <Field name="relationship" error={errors.relationship}>
              <input
                className="in"
                {...wired("relationship", errors.relationship)}
                autoComplete="off"
                required
              />
              <div
                ref={answers}
                className="choices answers"
                role="group"
                aria-label="Quick answers"
              >
                {QUICK.map((word) => (
                  <button
                    key={word}
                    type="button"
                    className="opt"
                    aria-pressed={text("relationship") === word}
                    onClick={() => quick(word)}
                  >
                    {word}
                  </button>
                ))}
              </div>
            </Field>
          </fieldset>
          <fieldset>
            <legend>Your words</legend>
            <Field name="content" error={errors.content}>
              <textarea
                className="in"
                {...wired("content", errors.content)}
                rows={6}
                required
                placeholder="Share what it's like to know or work with Nikhil."
              />
            </Field>
            {left >= 0 && left <= 100 && (
              <p className="count">
                {left} {left === 1 ? "character" : "characters"} left
              </p>
            )}
            <p className="vh" role="status">
              {said}
            </p>
          </fieldset>
          <fieldset>
            <legend>
              Photo and links <em>Optional</em>
            </legend>
            <PhotoField photo={photo} onChange={setPhoto} />
            <LinkFields
              open={open}
              values={values}
              errors={errors}
              onOpen={(name) => setOpen((old) => [...old, name])}
              onClose={closeLink}
            />
          </fieldset>
        </FormRail>
        <aside className="ahead" aria-label="Preview of your card">
          <p className="cap-line">
            <span>Preview</span>How your card will look on the site
          </p>
          <div ref={card}>
            <RealSize>
              <div className="voices">
                <div className="talk">
                  <Voice voice={voice} />
                </div>
                <div className="who-row">
                  <div className="choices who">
                    <button type="button" className="opt" aria-pressed="true">
                      {voice.name || "Your name"}
                    </button>
                  </div>
                  <span className="turn">
                    <button type="button" className="wet">
                      <ArrowLeft className="i" aria-hidden />
                    </button>
                    <button type="button" className="wet">
                      <ArrowRight className="i" aria-hidden />
                    </button>
                  </span>
                </div>
              </div>
            </RealSize>
          </div>
        </aside>
        {/* Honeypot: no person sees or reaches it. Bots fill it. */}
        <div aria-hidden="true" style={{ position: "absolute", left: "-9999px" }}>
          <label>
            Leave this empty
            <input name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <div className="send">
          <div ref={alert} id="t-problem" role="alert" tabIndex={-1}>
            {note && Icon && (
              <div className={`note ${note[1]}`}>
                <Icon className="i" aria-hidden />
                <div>
                  <strong>{note[2]}</strong>
                  Your text is safe here. {note[3]}
                </div>
              </div>
            )}
          </div>
          {/* Disabled until React runs: a native submit would put the email address in the URL. */}
          <button
            ref={button}
            type="submit"
            className="btn primary lg lit"
            disabled={!mounted}
            aria-disabled={sending || undefined}
          >
            {sending ? (
              <span>
                Submitting
                <span className="drops" aria-hidden>
                  <i />
                  <i />
                  <i />
                </span>
              </span>
            ) : (
              <span>{retry ? "Try again" : "Submit testimonial"}</span>
            )}
          </button>
          <p className="vh" role="status">
            {sending ? "Submitting your testimonial." : ""}
          </p>
        </div>
      </form>
    </>
  );
}

/**
 * "Share your experience": the form, then the thanks. In a dialog it brings the header and the
 * scrolling area of the dialog with it.
 */
export function SubmitTestimonialForm({
  dialog = false,
  already = false,
  onSent,
}: {
  dialog?: boolean;
  /** One was sent since the page loaded. */
  already?: boolean;
  onSent?(): void;
}) {
  const [phase, setPhase] = useState<"form" | "done" | "already">(already ? "already" : "form");
  const [round, setRound] = useState(0);
  const flight = useRef<(() => void) | null>(null);
  useEffect(() => () => flight.current?.(), []);

  function sent(card: HTMLElement | null, button: HTMLElement | null) {
    onSent?.();
    if (card && button) flight.current = carry(card, button, () => setPhase("done"));
  }
  const another = () => {
    setRound(round + 1);
    setPhase("form");
  };
  const body = (
    <div className="share-form">
      {phase === "form" ? (
        <Answers key={round} again={round > 0} onAgain={() => setRound(round + 1)} onSent={sent} />
      ) : (
        <SentScene already={phase === "already"} dialog={dialog} onAnother={another} />
      )}
    </div>
  );
  if (!dialog) return body;

  return (
    <>
      <header className="share-head">
        {phase === "form" && (
          <Dialog.Title className="share-title" tabIndex={-1} data-title="">
            Share your experience
          </Dialog.Title>
        )}
        <Dialog.Close className="x wet" aria-label="Close">
          <X className="i" aria-hidden />
        </Dialog.Close>
      </header>
      {/* Firefox makes a scrolling area a stop of the Tab key, without a name and with a cut ring. */}
      <div className="share-scroll" tabIndex={-1}>
        {body}
      </div>
    </>
  );
}
