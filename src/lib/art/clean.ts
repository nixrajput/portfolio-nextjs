import { createHash } from "node:crypto";
import DOMPurify from "dompurify";
import { JSDOM } from "jsdom";

/** Its message is written for the person who uploads. */
export class SvgError extends Error {}

const MAX_KB = 50;
const MAX_PARTS = 1000;
// Measured in Chrome and Firefox: below this cost, the first picture takes less than 1 second.
const MAX_COST = 1000;
const LAYER = 5;
const SLOW = 70;
// prettier-ignore
const COSTS: Record<string, number> = {
  clippath: 6, mask: 8, pattern: 5,
  filter: 10, feblend: 20, fecolormatrix: 20, fecomposite: 20, feflood: 20, femerge: 20,
  feoffset: 20, fetile: 20,
  fecomponenttransfer: 70, fediffuselighting: 70, fedisplacementmap: 70, fedropshadow: 70, fegaussianblur: 60, fespecularlighting: 70,
  feturbulence: 500, femorphology: 2000, // Firefox needs more than 4 seconds for one with a large radius.
};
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
    "script", "foreignObject", "iframe", "image", "a", "audio", "video", "feImage", "feConvolveMatrix",
    "set", "animate", "animateColor", "animateMotion", "animateTransform", "title", "desc", "metadata",
  ],
  ADD_FORBID_CONTENTS: ["metadata"],
  ADD_TAGS: ["use"],
  // "marker-mid" draws its marker at every point of a path.
  FORBID_ATTR: ["tabindex", "xml:id", "xlink:title", "marker-mid"],
  ALLOW_DATA_ATTR: false,
  // The other aria attributes can name elements of the page.
  ALLOW_ARIA_ATTR: false,
  ADD_ATTR: ["data-loop", "aria-hidden", "aria-label"],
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
  // Some programs bind another prefix than "xlink", and an HTML parser knows only that one.
  const prefix = /\sxmlns:([\w-]+)\s*=\s*["']http:\/\/www\.w3\.org\/1999\/xlink["']/.exec(
    text,
  )?.[1];
  const link = new RegExp(`(\\s)${prefix ?? "xlink"}:href(?=\\s*=)`, "g");
  for (const [all, cdata, end, start, attributes, empty, words] of text.matchAll(PIECE)) {
    at += all.length;
    if (start) {
      if (!open.length && (out || start !== "svg")) throw new SvgError(UNREADABLE);
      const count = attributes!.match(/=\s*["']/g)?.length ?? 0;
      if (++parts > MAX_PARTS || open.length >= MAX_DEPTH || count > MAX_ATTRIBUTES)
        throw new SvgError(TOO_COMPLEX);
      out += `<${start}${attributes!.replace(link, "$1xlink:href")}>`;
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

/** jsdom does not know "feDropShadow" and writes it in small letters, which XML does not accept. */
const write = (root: Element) =>
  new window.XMLSerializer()
    .serializeToString(root)
    .replace(/(<\/?)fedropshadow\b/g, "$1feDropShadow");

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
// They lie over the page, change its counters or transitions, draw a marker at every point, or hide
// from "cost" which part uses a filter.
const DROPPED =
  /^(?:position|counter-.*|view-transition-.*|marker|marker-mid|text-shadow|all|(?:-webkit-)?backdrop-filter)$/i;
const INHERIT = /^ ?inherit(?: ?!important)? ?$/i;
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
    private hasPlay: boolean,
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
        if (id) return `url(#${id})`;
        if (/[{}]/.test(all)) throw new SvgError(BAD_STYLE);
        return `"${this.strings.push(all) - 1}"`;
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
      if (DROPPED.test(property) || INHERIT.test(value)) continue;
      if (property.startsWith("--") && value.includes("url(")) throw new SvgError(BAD_STYLE);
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
        // The page puts "play" on a parent to start the motion. A drawing can have its own "play".
        const named = one.replace(SELECTOR_NAME, (all, sign, name) =>
          all === ".play" && !this.hasPlay ? all : sign + this.own(name),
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
        if (!STEP.test(head) || body.includes("url(")) throw new SvgError(BAD_STYLE);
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
  const hasPlay = !!root.parentNode?.querySelector(from ? `.play,.${from}-play` : ".play");
  const names = new Names(from, to, hasPlay);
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
      } else if (!name.startsWith("aria-") && /[\\(*]|inherit/i.test(value)) {
        const css = names.lex(value);
        if (INHERIT.test(css)) el.removeAttribute(name);
        else el.setAttribute(name, names.words(names.value(css)));
      }
    }
  }
  root.removeAttribute("width");
  root.removeAttribute("height");
  if (to) root.setAttribute("class", [to, root.getAttribute("class")].filter(Boolean).join(" "));
  return root;
}

type Face = { tag: string; id: string; classes: Set<string> };

/** The last part of a selector names the elements it can hit. What stands in parentheses is left out. */
function hits(selector: string): (face: Face) => boolean {
  let last = "";
  let open = 0;
  for (const c of selector) {
    if (c === "(") open++;
    else if (c === ")") open--;
    else if (!open) last = /[ >+~]/.test(c) ? "" : last + c;
  }
  const tag = /^[\w-]+/.exec(last)?.[0].toLowerCase();
  const names = [...last.matchAll(SELECTOR_NAME)];
  return (face) =>
    (!tag || tag === face.tag) &&
    names.every(([, sign, name]) => (sign === "#" ? face.id === name : face.classes.has(name!)));
}

/** What a list of declarations refers to, and what its layers and filter functions cost. */
function readReferences(css: string) {
  const passedOn: string[] = [];
  const kept: string[] = [];
  let layers = 0;
  for (const one of css.split(";")) {
    const colon = one.indexOf(":");
    const property = one.slice(0, colon).trim();
    const value = one.slice(colon + 1);
    const ids = [...value.matchAll(LOCAL_URL)].map((m) => m[1]!);
    (/^(?:fill|stroke|marker-)/i.test(property) ? passedOn : kept).push(...ids);
    if (/^(?:opacity|(?:-webkit-)?animation)/i.test(property)) layers += LAYER;
    if (/^mix-blend-mode$/i.test(property)) layers += 3 * LAYER;
    if (/filter$/i.test(property))
      layers += 2 * SLOW * (value.match(/[\w-]+\((?!#)/g)?.length ?? 0);
  }
  return { passedOn, kept, layers };
}

const own = (el: Element) => COSTS[el.localName.toLowerCase()] ?? 1;

/** What the most expensive step of a filter costs. A step that reads another one twice draws it twice. */
function steps(filter: Element): number {
  const results = new Map([
    ["SourceGraphic", 0],
    ["SourceAlpha", 0],
  ]);
  let last = 0;
  let most = 0;
  for (const step of filter.children) {
    const read = (name: string | null) => (name ? results.get(name) : undefined) ?? last;
    const inputs =
      step.localName === "feMerge"
        ? [...step.children].map((node) => read(node.getAttribute("in")))
        : /^fe(Blend|Composite|DisplacementMap)$/.test(step.localName)
          ? [read(step.getAttribute("in")), read(step.getAttribute("in2"))]
          : /^fe(Flood|Turbulence)$/.test(step.localName)
            ? []
            : [read(step.getAttribute("in"))];
    last = inputs.reduce((sum, one) => sum + one, own(step));
    most = Math.max(most, last);
    results.set(step.getAttribute("result") ?? "", last);
  }
  return own(filter) + most;
}

/**
 * What the drawing costs a browser, or more, never less. A part costs 1, a layer or a step of a
 * filter more. An element that refers to another one (use, mask, pattern, clip path, marker, filter) draws it
 * again. The parts inside an element inherit fill, stroke and markers, so these count for each of them.
 * A circle counts as endless.
 */
function cost(root: Element): number {
  const all = [root, ...root.querySelectorAll("*")];
  const targets = new Map(
    all
      .filter((el) => el.id)
      .map((el) => [el.id, el] as const)
      .reverse(),
  );
  const rules = all
    .filter((el) => el.localName === "style")
    .flatMap((style) => style.textContent!.split("}"))
    .map((rule) => rule.split("{"))
    .filter(
      (block) => block.length > 1 && /url\(|filter|opacity|blend|animation/i.test(block.at(-1)!),
    )
    .flatMap((block) => {
      const found = readReferences(block.at(-1)!);
      return splitCommas(block.at(-2)!).map((selector) => ({ hit: hits(selector), ...found }));
    });
  const found = new Map(
    all.map((el) => {
      const face = { tag: el.localName.toLowerCase(), id: el.id, classes: new Set(el.classList) };
      const css = [...el.attributes].map(({ name, value }) =>
        name === "style" ? value : `${name}:${value}`,
      );
      return [el, [readReferences(css.join(";")), ...rules.filter((rule) => rule.hit(face))]];
    }),
  );

  const known = (of: (el: Element) => number) => {
    const values = new Map<Element, number>();
    return (el: Element): number => {
      const value = values.get(el);
      if (value !== undefined) return value;
      values.set(el, Infinity);
      const found = of(el);
      values.set(el, found);
      return found;
    };
  };
  const target = (id: string | undefined): number => {
    const el = id && targets.get(id);
    if (!el || /Gradient$/.test(el.localName)) return 0;
    let sum = whole(el);
    for (let up = el; up !== root;) sum *= inherited((up = up.parentElement!));
    return sum;
  };
  const hasPattern = !!root.querySelector("pattern");
  // Multiplied, because the parts of a marker can take the fill and the stroke of its path.
  const inherited = known((el) =>
    found
      .get(el)!
      .reduce((all, { passedOn }) => passedOn.reduce((n, id) => n * (1 + target(id)), all), 1),
  );
  const whole = known((el) => {
    let sum = own(el) + target(el.getAttribute("href")?.slice(1));
    // A filter draws only where it is used.
    for (const child of el.children) if (child.localName !== "filter") sum += whole(child);
    if (el.localName === "filter") sum = Math.max(sum, steps(el));
    // Each letter paints a pattern again.
    if (hasPattern && /^t/.test(el.localName)) sum += el.textContent!.length;
    sum *= inherited(el);
    for (const { kept, layers } of found.get(el)!)
      sum += kept.reduce((all, id) => all + target(id), layers);
    return sum;
  });
  return whole(root);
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
  const bare = write(root);
  const mark = `s${createHash("sha256").update(bare).digest("hex").slice(0, 8)}`;
  const out = write(rename(read(bare), "", mark));

  if (Buffer.byteLength(out) > MAX_KB * 1024)
    throw new SvgError(
      `This SVG has too many styles and names for ${MAX_KB} KB. Choose a simpler one.`,
    );
  // After the size, because the time of this count grows with the number of rules.
  if (cost(root) > MAX_COST) throw new SvgError(TOO_COMPLEX);
  // A text that reads differently the second time is a text that a browser may read differently.
  if (write(rename(read(out), mark, mark)) !== out) throw new SvgError(UNREADABLE);
  return out;
}
