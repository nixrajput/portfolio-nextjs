import { createHash } from "node:crypto";
import DOMPurify from "dompurify";
import { JSDOM } from "jsdom";

/** Its message is written for the person who uploads. */
export class SvgError extends Error {}

const MAX_KB = 50;
const MAX_PARTS = 1000;
const MAX_ATTRIBUTES = 100;
const MAX_DEPTH = 64;
const UNREADABLE = "We couldn't read this SVG. Choose another file.";
const TOO_COMPLEX = "This SVG has too many parts. Choose a simpler one.";
const BAD_STYLE =
  "This SVG has a style that loads a file or that we can't check. Export it with plain styles.";

const { window } = new JSDOM("");
const purify = DOMPurify(window);
const RULES = {
  USE_PROFILES: { svg: true, svgFilters: true },
  // prettier-ignore
  FORBID_TAGS: [
    "script", "foreignObject", "iframe", "image", "a", "audio", "video", "feImage",
    "set", "animate", "animateColor", "animateMotion", "animateTransform", "title", "desc", "metadata",
  ],
  ADD_FORBID_CONTENTS: ["metadata"],
  ADD_TAGS: ["use"],
  FORBID_ATTR: ["tabindex", "xml:id", "xlink:title", "aria-labelledby", "aria-describedby"],
  ALLOW_DATA_ATTR: false,
  ADD_ATTR: ["data-loop"],
  RETURN_DOM: true as const,
};

/**
 * jsdom needs time by the square of the depth and of the count: 48 KB of open groups took 95 seconds.
 * So this scan accepts only tags that nest correctly, not too deep and not too many, before the
 * parser sees them. An empty tag gets its end tag, because an HTML parser ignores "/>" on an HTML
 * tag and nests what follows.
 */
const PIECE =
  /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>[]*(?:\[[^\]]*\]\s*)?>|<!\[CDATA\[([\s\S]*?)\]\]>|<\/([\w:.-]+)\s*>|<([A-Za-z_][\w:.-]*)((?:\s+[^\s"'<>/=]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>|([^<]+)/giy;

function scan(text: string): string {
  const open: string[] = [];
  let out = "";
  let at = 0;
  let parts = 0;
  for (const [all, cdata, end, start, attributes, empty, words] of text.matchAll(PIECE)) {
    at += all.length;
    if (start) {
      if (!open.length && (out || start !== "svg")) throw new SvgError(UNREADABLE);
      const count = attributes!.match(/=\s*["']/g)?.length ?? 0;
      if (++parts > MAX_PARTS || open.length >= MAX_DEPTH || count > MAX_ATTRIBUTES)
        throw new SvgError(TOO_COMPLEX);
      out += `<${start}${attributes}>`;
      if (empty) out += `</${start}>`;
      else open.push(start);
    } else if (end) {
      if (open.pop() !== end) throw new SvgError(UNREADABLE);
      out += `</${end}>`;
    } else if (open.length) {
      out += words ?? cdata?.replace(/&/g, "&amp;").replace(/</g, "&lt;") ?? "";
    } else if (words?.trim() || cdata) throw new SvgError(UNREADABLE);
  }
  if (!out || open.length || at !== text.length) throw new SvgError(UNREADABLE);
  return out;
}

function read(text: string): Element {
  const body = purify.sanitize(scan(text), RULES);
  const root = body?.firstElementChild;
  if (body?.childNodes.length !== 1 || root?.localName !== "svg") throw new SvgError(UNREADABLE);
  return root;
}

const write = (root: Element) => new window.XMLSerializer().serializeToString(root);

const NAME = "[\\w\\u0080-\\u{10ffff}-]+";
const WHOLE_NAME = new RegExp(`^${NAME}$`, "u");
const LOCAL_LINK = new RegExp(`^#(${NAME})$`, "u");
const SPACE = "[ \\t\\r\\n\\f]*";
const LEXEME = new RegExp(
  `/\\*[^]*?(?:\\*/|$)|url\\(${SPACE}(["']?)#(${NAME})\\1${SPACE}\\)|"[^"\\n\\r\\f]*"|'[^'\\n\\r\\f]*'`,
  "giu",
);
const CALL = new RegExp(`(?<![@\\w\\u0080-\\u{10ffff}-])(${NAME})\\(`, "gu");
const LOCAL_URL = new RegExp(`url\\(#(${NAME})\\)`, "gu");
const KEYFRAMES = new RegExp(`@(?:-webkit-)?keyframes (${NAME})`, "giu");
const SELECTOR = /^[ .#:,>+~*()%\w\u0080-\u{10ffff}-]+$/u;
const SELECTOR_NAME = new RegExp(`([.#])(${NAME})`, "gu");
const DECLARATION = new RegExp(`^(${NAME}) ?: ?([^{}@]+)$`, "u");
const STEP = /^(?:from|to|[\d.]+%)(?: ?, ?(?:from|to|[\d.]+%))*$/i;

// Every other function is refused, so nothing that loads a file (image-set, src, ...) gets through.
const FUNCTIONS = new Set(
  (
    "url var calc min max clamp rgb rgba hsl hsla hwb lab lch oklab oklch color color-mix light-dark " +
    "translate translateX translateY translate3d rotate rotateX rotateY rotateZ scale scaleX scaleY " +
    "skew skewX skewY matrix matrix3d perspective cubic-bezier steps linear " +
    "linear-gradient radial-gradient conic-gradient drop-shadow blur brightness contrast grayscale " +
    "hue-rotate invert opacity saturate sepia path polygon circle ellipse inset " +
    "not is where nth-child nth-last-child nth-of-type nth-last-of-type"
  )
    .toLowerCase()
    .split(" "),
);

/** Takes the prefix "from" off every name and puts "to" on. Refuses every style it cannot follow. */
class Names {
  private strings: string[] = [];
  private frames = new Set<string>();

  constructor(
    private from: string,
    private to: string,
  ) {}

  own(name: string): string {
    const bare =
      this.from && name.startsWith(`${this.from}-`) ? name.slice(this.from.length + 1) : name;
    return this.to ? `${this.to}-${bare}` : bare;
  }

  /** No comments, one space for each gap, and a number for each string: no brace or comma hides. */
  lex(css: string): string {
    if (/[\\<]/.test(css)) throw new SvgError(BAD_STYLE);
    const text = css
      .replace(LEXEME, (all, _quote, id) => {
        if (all.startsWith("/*")) return " ";
        return id ? `url(#${id})` : `"${this.strings.push(all) - 1}"`;
      })
      .replace(/[ \t\r\n\f]+/g, " ");
    if (/["'[\]]|\/\*/.test(text.replace(/"\d+"/g, ""))) throw new SvgError(BAD_STYLE);
    if (/url\(/i.test(text.replace(LOCAL_URL, ""))) throw new SvgError(BAD_STYLE);
    for (const [, name] of text.matchAll(CALL))
      if (!FUNCTIONS.has(name!.toLowerCase())) throw new SvgError(BAD_STYLE);
    for (const [, name] of text.matchAll(KEYFRAMES)) this.frames.add(name!);
    return text;
  }

  value(text: string): string {
    return text.replace(LOCAL_URL, (_, id) => `url(#${this.own(id)})`);
  }

  words(text: string): string {
    return text.replace(/"(\d+)"/g, (_, i) => this.strings[i]!);
  }

  declarations(text: string): string {
    const kept: string[] = [];
    for (const part of text.split(";").map((p) => p.trim())) {
      if (!part) continue;
      const [, property, value] = DECLARATION.exec(part) ?? [];
      if (!property || !value || !balanced(part)) throw new SvgError(BAD_STYLE);
      // A fixed drawing would lie over the page.
      if (/^position$/i.test(property)) continue;
      const animates = /^(-webkit-)?animation(-name)?$/i.test(property);
      const named = animates
        ? value.replace(new RegExp(NAME, "gu"), (w) => (this.frames.has(w) ? this.own(w) : w))
        : value;
      kept.push(`${property}:${this.value(named)}`);
    }
    return kept.join(";");
  }

  /** A style in an inline SVG counts for the whole page, so each selector ends inside this one. */
  selectors(text: string): string {
    if (!SELECTOR.test(text) || text.includes("::") || !balanced(text))
      throw new SvgError(BAD_STYLE);
    const bare = this.from ? text.replaceAll(scope(this.from), "") : text;
    return splitCommas(bare)
      .map((one) => {
        if (!one) throw new SvgError(BAD_STYLE);
        // The page puts "play" on a parent to start the motion.
        const named = one.replace(SELECTOR_NAME, (all, sign, name) =>
          all === ".play" ? all : sign + this.own(name),
        );
        return this.to ? named + scope(this.to) : named;
      })
      .join(",");
  }

  rules(text: string, level = 0, inFrames = false): string {
    if (level > 3) throw new SvgError(BAD_STYLE);
    let out = "";
    let at = 0;
    for (;;) {
      const start = text.indexOf("{", at);
      if (start < 0) {
        if (text.slice(at).trim()) throw new SvgError(BAD_STYLE);
        return out;
      }
      const head = text.slice(at, start).trim();
      let end = start + 1;
      for (let open = 1; open; end++) {
        if (end >= text.length) throw new SvgError(BAD_STYLE);
        if (text[end] === "{") open++;
        else if (text[end] === "}") open--;
      }
      const body = text.slice(start + 1, end - 1);
      at = end;
      const frames = /^(@(?:-webkit-)?keyframes) (\S+)$/i.exec(head);
      if (inFrames) {
        if (!STEP.test(head)) throw new SvgError(BAD_STYLE);
        out += `${head}{${this.declarations(body)}}`;
      } else if (frames && WHOLE_NAME.test(frames[2]!)) {
        out += `${frames[1]} ${this.own(frames[2]!)}{${this.rules(body, level + 1, true)}}`;
      } else if (/^@(media|supports)[ (][^@;}]*$/i.test(head) && balanced(head)) {
        out += `${head}{${this.rules(body, level + 1)}}`;
      } else out += `${this.selectors(head)}{${this.declarations(body)}}`;
    }
  }
}

const scope = (mark: string) => `:where(.${mark},.${mark} *)`;

function balanced(text: string): boolean {
  let open = 0;
  for (const c of text) {
    if (c === "(") open++;
    else if (c === ")" && --open < 0) return false;
  }
  return open === 0;
}

function splitCommas(text: string): string[] {
  const parts = [""];
  let open = 0;
  for (const c of text) {
    if (c === "(") open++;
    else if (c === ")") open--;
    if (c === "," && !open) parts.push("");
    else parts[parts.length - 1] += c;
  }
  return parts.map((p) => p.trim());
}

function rename(root: Element, from: string, to: string): Element {
  const names = new Names(from, to);
  const styles = [...root.querySelectorAll("style")].map(
    (style) => [style, names.lex(style.textContent ?? "")] as const,
  );
  for (const [style, css] of styles) style.textContent = names.words(names.rules(css));

  for (const el of [root, ...root.querySelectorAll("*")]) {
    for (const { name, value } of [...el.attributes]) {
      if (name.startsWith("xmlns")) el.removeAttribute(name);
      else if (name === "id") {
        if (WHOLE_NAME.test(value)) el.id = names.own(value);
        else el.removeAttribute(name);
      } else if (name === "class") {
        const kept = value.split(/[ \t\r\n\f]+/).filter((c) => WHOLE_NAME.test(c) && c !== from);
        if (kept.length) el.setAttribute(name, kept.map((c) => names.own(c)).join(" "));
        else el.removeAttribute(name);
      } else if (name === "href" || name === "xlink:href") {
        const id = LOCAL_LINK.exec(value)?.[1];
        el.removeAttribute(name);
        if (id) el.setAttribute("href", `#${names.own(id)}`);
      } else if (name === "style") {
        const css = names.words(names.declarations(names.lex(value)));
        if (css) el.setAttribute(name, css);
        else el.removeAttribute(name);
      } else if (!name.startsWith("aria-") && /[\\(]/.test(value)) {
        el.setAttribute(name, names.words(names.value(names.lex(value))));
      }
    }
  }
  root.removeAttribute("width");
  root.removeAttribute("height");
  if (to) root.setAttribute("class", [to, root.getAttribute("class")].filter(Boolean).join(" "));
  return root;
}

/** How many parts a browser draws. A "use" draws its target again, and a chain of them doubles it. */
function drawn(root: Element): number {
  const targets = new Map<string, Element>();
  for (const el of root.querySelectorAll("[id]"))
    if (!targets.has(`#${el.id}`)) targets.set(`#${el.id}`, el);
  const counts = new Map<Element, number>();
  const count = (el: Element): number => {
    const known = counts.get(el);
    if (known) return known;
    counts.set(el, Infinity);
    let sum = 1;
    for (const child of el.children) sum += count(child);
    const target = el.localName === "use" && targets.get(el.getAttribute("href") ?? "");
    if (target) sum += count(target);
    counts.set(el, sum);
    return sum;
  };
  return count(root);
}

/**
 * Makes an uploaded SVG safe to stand inline in a public page, or throws an SvgError. Cleaning a
 * cleaned text gives the same text: the old prefix comes off before the new one is computed, so a
 * file cannot choose the prefix of another drawing either.
 */
export function cleanSvg(text: string): string {
  const size = Buffer.byteLength(text);
  if (size > MAX_KB * 1024)
    throw new SvgError(`This SVG has ${Math.ceil(size / 1024)} KB. Choose one up to ${MAX_KB} KB.`);

  const root = read(text.replace(/^\uFEFF/, ""));
  const box = (root.getAttribute("viewBox") ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (box.length !== 4 || !box.every(Number.isFinite) || box[2]! <= 0 || box[3]! <= 0)
    throw new SvgError("This SVG has no size. Export it with a viewBox.");
  if (!root.querySelector("path,rect,circle,ellipse,line,polyline,polygon,text"))
    throw new SvgError(
      "This SVG has no shapes that we can show. Export it as shapes, not as an image.",
    );

  const old = /^s[0-9a-f]{8}(?= |$)/.exec(root.getAttribute("class") ?? "")?.[0] ?? "";
  rename(root, old, "");
  if (drawn(root) > MAX_PARTS) throw new SvgError(TOO_COMPLEX);
  const bare = write(root);
  const mark = `s${createHash("sha256").update(bare).digest("hex").slice(0, 8)}`;
  const out = write(rename(read(bare), "", mark));

  if (Buffer.byteLength(out) > MAX_KB * 1024)
    throw new SvgError(
      `This SVG has too many styles and names for ${MAX_KB} KB. Choose a simpler one.`,
    );
  // A text that reads differently the second time is a text that a browser may read differently.
  if (write(rename(read(out), mark, mark)) !== out) throw new SvgError(UNREADABLE);
  return out;
}
