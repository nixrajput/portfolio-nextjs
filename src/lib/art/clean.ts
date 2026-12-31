import { createHash } from "node:crypto";
import DOMPurify from "dompurify";
import { JSDOM } from "jsdom";

/** Its message is written for the person who uploads. */
export class SvgError extends Error {}

const MAX_KB = 50;
const MAX_PARTS = 1000;
// The costs come from the time to the first picture of an 800 x 520 px tile in Chrome, Firefox and
// WebKit, and are as high as the owner's drawings and the logos of real programs allow.
const MAX_COST = 1000;
const LAYER = 15;
const FUNCTION = 140;
const REPEAT = 20;
const BYTES = 400;
const LETTERS = 25;
const DASHES = 1000;
// prettier-ignore
const COSTS: Record<string, number> = {
  clippath: 6, mask: 8, pattern: 5,
  filter: 80, feblend: 10, fecolormatrix: 10, fecomposite: 10, feflood: 10, femerge: 10,
  feoffset: 10, fetile: 10,
  fecomponenttransfer: 70, fediffuselighting: 70, fedisplacementmap: 70, fedropshadow: 70, fegaussianblur: 50, fespecularlighting: 70,
  feturbulence: 500, femorphology: 2000, // Firefox needs more than 4 seconds for one with a large radius.
};
const MAX_ATTRIBUTES = 100;
const MAX_DEPTH = 32;
const MAX_STEPS = 24;
// WebKit walks over all siblings for each ":nth-last-of-type" and "~".
const MAX_SIGNS = 100;
const UNREADABLE = "We couldn't read this SVG. Choose another file.";
const TOO_COMPLEX = "This SVG has too many parts. Choose a simpler one.";
const BAD_STYLE =
  "This SVG has a style that loads a file or that we can't check. Export it with plain styles.";
const BAD_SIZE =
  "This SVG sets sizes or positions in its styles. Export it with presentation attributes instead of CSS.";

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
  FORBID_ATTR: ["name", "tabindex", "xml:id", "xlink:title", "marker-mid"],
  // It drops ids such as "body". No id can stand in for a part of the page: "rename" marks each one.
  SANITIZE_DOM: false,
  ALLOW_DATA_ATTR: false,
  // The other aria attributes can name elements of the page.
  ALLOW_ARIA_ATTR: false,
  ADD_ATTR: ["data-loop", "aria-hidden", "aria-label"],
  // Without this, a label with a colon counts as an address.
  ADD_URI_SAFE_ATTR: ["aria-label"],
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

/**
 * jsdom does not know "feDropShadow" and writes it in small letters, which XML does not accept.
 * WebKit 27.2 crashes on U+2028 and U+2029 in a text. A parser changes a carriage return.
 */
const write = (root: Element) =>
  new window.XMLSerializer()
    .serializeToString(root)
    .replace(/(<\/?)fedropshadow\b/g, "$1feDropShadow")
    .replace(/[\r\u2028\u2029]/g, " ");

// The control characters that XML does not accept, as a character or as its number.
const CONTROL =
  /[^\P{Cc}\t\n\r]|[\ufffe\uffff]|&#(?:0*(?:[0-8]|1[124-9]|2\d|3[01]|127|6553[45])(?!\d)|x0*(?:[0-8bcef]|1[\da-f]|7f|fff[ef])(?![\da-f]));?/giu;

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
// Every other property is dropped. A drawing needs no shadow, no background picture and no place on
// the page, and its sizes stand in attributes.
const PROPERTIES = new RegExp(
  "^(?:--.+|fill(?:-opacity|-rule)?|stroke(?:-width|-opacity|-linecap|-linejoin|-miterlimit|-dasharray|-dashoffset)?|" +
    "(?:stop|flood)-(?:color|opacity)|lighting-color|color(?:-interpolation(?:-filters)?)?|paint-order|vector-effect|" +
    "(?:shape|text)-rendering|opacity|visibility|display|overflow|isolation|mix-blend-mode|background(?:-color)?|" +
    "clip-path|clip-rule|mask|mask-type|filter|marker-start|marker-end|translate|rotate|scale|" +
    "(?:-webkit-)?(?:transform(?:-box|-origin)?|animation(?:-.+)?)|" +
    "font(?:-.+)?|(?:letter|word)-spacing|text-(?:anchor|transform|decoration)|white-space|direction|writing-mode|" +
    "(?:dominant|alignment)-baseline|baseline-shift)$",
  "i",
);
const SIZE = /^(?:d|c?[xy]|r[xy]?|width|height)$/i;
const SIZED = /^(?:svg|use|rect|circle|ellipse|path)$/;
const CHECKED =
  /^(?:fill|stroke|mask|clip-path|filter|marker-start|marker-end|stroke-dasharray|numoctaves)$/i;
const REFERS = /^(?:mask|clip-path|filter|marker-start|marker-end)$/;
const NOT_IN_FRAMES = /^(?:mask|filter|marker-start|marker-end|mix-blend-mode|stroke-dasharray)$/;
const ONE_URL = new RegExp(`^url\\(#${NAME}\\)(?: ?! ?important)?$`, "iu");
const PAINT = new RegExp(`^url\\(#${NAME}\\)(?!.*url\\()`, "iu");
const NUMBER = /-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/gi;
const DASH = /^(?:\d+(?:\.\d*)?|\.\d+)(?:px)?$/i;

/**
 * False drops a property, an error refuses the drawing. "cost" reads only what this lets through, so
 * a reference, a filter and a dash stand here in one plain form.
 */
function usable(property: string, text: string, inFrames = false): boolean {
  const name = property.toLowerCase();
  const value = text.trim();
  if (/\binherit\b/i.test(value) || (inFrames && NOT_IN_FRAMES.test(name))) return false;
  const refers = /url\(/i.test(value);
  let plain = !refers;
  if (REFERS.test(name)) plain = refers ? ONE_URL.test(value) : !/var\(/i.test(value);
  else if (name === "fill" || name === "stroke") plain ||= PAINT.test(value);
  else if (name === "numoctaves") plain = /^[0-5]?$/.test(value);
  // A picture of the page can stand in a variable. Without a size, it is drawn once.
  else if (name === "background") plain &&= !value.includes("/");
  else if (name === "stroke-dasharray" && value && !/^none\b/i.test(value)) {
    const dashes = value.replace(/ ?! ?important$/i, "").split(/[ ,]+/);
    plain = dashes.every((one) => DASH.test(one));
    // The motion from "0 0" to another value would pass through very small dashes.
    if (plain && !period(value)) return false;
  }
  if (!plain) throw new SvgError(BAD_STYLE);
  return true;
}

const numbers = (text: string) => (text.match(NUMBER) ?? []).map((n) => Math.abs(Number(n)));
const total = (all: number[]) => all.reduce((sum, n) => sum + n, 0);
const period = (dashes: string) => total(numbers(dashes));

const STEP = /^(?:from|to|[\d.]+%)(?: ?, ?(?:from|to|[\d.]+%))*$/i;

// Every other function is refused, so nothing that loads a file (image-set, src, ...) gets through.
const FUNCTIONS = new Set(
  (
    "url var calc min max clamp rgb rgba hsl hsla hwb lab lch oklab oklch color color-mix light-dark " +
    "translate translateX translateY translate3d rotate rotateX rotateY rotateZ scale scaleX scaleY " +
    "skew skewX skewY matrix matrix3d perspective cubic-bezier steps linear " +
    "drop-shadow blur brightness contrast grayscale " +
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
  private signs = 0;

  constructor(
    private from: string,
    private to: string,
    private hasPlay: boolean,
    private sized: Set<string>,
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
      .replace(/[ \t\r\n\f\u2028\u2029]+/g, " ")
      .trim();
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

  /** "changes" tells if the drawing looks different without a size or a position. */
  declarations(
    text: string,
    changes: (property: string, value: string) => boolean,
    inFrames = false,
  ): string {
    const kept: string[] = [];
    for (const part of text.split(";").map((p) => p.trim())) {
      if (!part) continue;
      const [, property, value] = DECLARATION.exec(part) ?? [];
      if (!property || !value || !balanced(part)) throw new SvgError(BAD_STYLE);
      if (SIZE.test(property) && changes(property.toLowerCase(), value))
        throw new SvgError(BAD_SIZE);
      if (!PROPERTIES.test(property) || !usable(property, value, inFrames)) continue;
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
    this.signs += bare.match(/[:~+]/g)?.length ?? 0;
    if (this.signs > MAX_SIGNS) throw new SvgError(TOO_COMPLEX);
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
        out += `${head}{${this.declarations(body, () => true, true)}}`;
      } else if (frames && WHOLE_NAME.test(frames[2]!)) {
        out += `${frames[1]} ${this.own(frames[2]!)}{${this.rules(body, level + 1, true)}}`;
      } else if (/^@(media|supports)[ (][^@;}]*$/i.test(head) && balanced(head)) {
        out += `${head}{${this.rules(body, level + 1)}}`;
      } else {
        const selectors = this.selectors(head);
        let sized: boolean | undefined;
        const changes = () =>
          (sized ??= splitCommas(head).some((one) => this.sized.has(lastName(one))));
        out += `${selectors}{${this.declarations(body, changes)}}`;
      }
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

/** True if the attribute of the element already says the same as its style. */
function sameSize(el: Element, property: string, value: string): boolean {
  const bare = (text: string) => text.replace(/ ?! ?important$/i, "").replace(/px$/i, "");
  const attribute = el.getAttribute(property) ?? (/^c?[xy]$/.test(property) ? "0" : null);
  return attribute !== null && bare(attribute) === bare(value);
}

/** Not "classList", because jsdom needs time by the square of the count for it. */
const classes = (el: Element) => (el.getAttribute("class") ?? "").split(/[ \t\r\n\f]+/);

function rename(root: Element, from: string, to: string): Element {
  const all = [root, ...root.querySelectorAll("*")];
  const hasPlay = all.some((el) =>
    classes(el).some((c) => c === "play" || (from && c === `${from}-play`)),
  );
  const sized = new Set(
    all
      .filter((el) => el !== root && SIZED.test(el.localName))
      .flatMap((el) => ["*", el.localName, `#${el.id}`, ...classes(el).map((c) => `.${c}`)]),
  );
  const names = new Names(from, to, hasPlay, sized);
  const styles = [...root.querySelectorAll("style")].map(
    (style) => [style, names.lex(style.textContent ?? "")] as const,
  );
  for (const [style, css] of styles) style.textContent = names.words(names.rules(css));

  for (const el of all) {
    // A browser follows "href" when both exist.
    if (el.hasAttribute("href")) el.removeAttribute("xlink:href");
    for (const { name, value } of [...el.attributes]) {
      if (name.startsWith("xmlns")) el.removeAttribute(name);
      else if (name === "id") {
        if (WHOLE_NAME.test(value)) el.id = names.own(value);
        else el.removeAttribute(name);
      } else if (name === "class") {
        const kept = classes(el).filter((c) => WHOLE_NAME.test(c) && c !== from);
        if (kept.length) el.setAttribute(name, kept.map((c) => names.own(c)).join(" "));
        else el.removeAttribute(name);
      } else if (name === "href" || name === "xlink:href") {
        const id = LOCAL_LINK.exec(value)?.[1];
        el.removeAttribute(name);
        if (id) el.setAttribute("href", `#${names.own(id)}`);
      } else if (name === "style") {
        const css = names.words(
          names.declarations(
            names.lex(value),
            (property, size) =>
              el !== root && SIZED.test(el.localName) && !sameSize(el, property, size),
          ),
        );
        if (css) el.setAttribute(name, css);
        else el.removeAttribute(name);
      } else if (CHECKED.test(name) || (!name.startsWith("aria-") && /[\\(*]/.test(value))) {
        const css = names.lex(value);
        if (usable(name, css)) el.setAttribute(name, names.words(names.value(css)));
        else el.removeAttribute(name);
      }
    }
  }
  root.removeAttribute("width");
  root.removeAttribute("height");
  if (to) root.setAttribute("class", [to, root.getAttribute("class")].filter(Boolean).join(" "));
  return root;
}

/** The last name of a selector, outside of parentheses. The rule counts for each element with it. */
function lastName(selector: string): string {
  let last = "";
  let open = 0;
  for (const c of selector) {
    if (c === "(") open++;
    else if (c === ")") open--;
    else if (!open) last = /[ >+~]/.test(c) ? "" : last + c;
  }
  const name = [...last.matchAll(SELECTOR_NAME)].at(-1)?.[0];
  return name ?? /^[\w-]+/.exec(last)?.[0].toLowerCase() ?? "*";
}

type Style = { ids: string[]; layers: number; period: number; font: number };

/** What a list of declarations refers to, and what its layers, filter functions and length cost. */
function readStyle(css: string, frames: number): Style {
  const style: Style = { ids: [], layers: css.length / BYTES, period: Infinity, font: 16 };
  for (const [id] of css.matchAll(LOCAL_URL)) style.ids.push(id.slice(5, -1));
  for (const one of css.split(";")) {
    const colon = one.indexOf(":");
    const property = one.slice(0, colon).trim().toLowerCase();
    const value = one.slice(colon + 1);
    if (property === "opacity" || property === "isolation") style.layers += LAYER;
    else if (/^(?:-webkit-)?animation/.test(property)) style.layers += LAYER + frames;
    else if (property === "mix-blend-mode") style.layers += 2 * LAYER;
    else if (property === "filter")
      style.layers += FUNCTION * (style.ids.length ? 0 : value.split("(").length - 1);
    else if (property === "stroke-dasharray") style.period = period(value) || Infinity;
    else if (property === "font" || property === "font-size")
      // No browser draws a font larger than 10,000 px.
      style.font = /\d(?!px)[a-z%]|\(/i.test(value) ? 10_000 : Math.max(16, ...numbers(value));
  }
  return style;
}

const SHAPE = /^(?:path|rect|circle|ellipse|line|polyline|polygon)$/;
const GEOMETRY = /^(?:d|points|pathLength|[xy][12]?|c[xy]|r[xy]?|width|height)$/;

/** Never less than the length of the lines that an element draws. */
function reach(el: Element, font: number, side: number): number {
  if (el.localName === "text") return el.textContent!.length * 10 * font;
  if (!SHAPE.test(el.localName)) return 0;
  let sum = 0;
  for (const { name, value } of el.attributes) {
    if (!GEOMETRY.test(name)) continue;
    if (value.includes("(")) return Infinity;
    const all = numbers(value);
    // Each "t" of a path can swing further out than the one before.
    const swing = name === "d" && /t/i.test(value) ? all.length : 1;
    const unit = name !== "d" && /[a-z%]/i.test(value) ? Math.max(100, side) : 1;
    sum += total(all) * swing * unit;
  }
  return 7 * sum;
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
  return most;
}

/**
 * What the drawing costs a browser, or more, never less. A part costs 1, and a layer, a step of a
 * filter, a long path and many dashes cost more. An element that refers to another one (use, mask,
 * pattern, clip path, marker, filter) draws it again. A circle counts as endless.
 */
function cost(root: Element, side: number): number {
  const all = [root, ...root.querySelectorAll("*")];
  const targets = new Map(
    all
      .filter((el) => el.id)
      .map((el) => [el.id, el] as const)
      .reverse(),
  );
  const text = root.outerHTML;
  // A marker can take a pattern from its path, and a line without scaling gets longer with a "scale".
  if (/<pattern/i.test(text) && /context-(?:fill|stroke)/i.test(text)) return Infinity;
  if (/stroke-dasharray/i.test(text) && /non-scaling/i.test(text)) return Infinity;

  const css = all.filter((el) => el.localName === "style").map((el) => el.textContent!);
  const frames = css.join("").length / BYTES;
  const rules = new Map<string, Set<Style>>();
  for (const rule of css.flatMap((one) => one.split("}"))) {
    const [body, selectors] = rule.split("{").reverse();
    if (selectors === undefined) continue;
    const style = readStyle(body!, frames);
    for (const name of new Set(splitCommas(selectors).map(lastName)))
      rules.set(name, (rules.get(name) ?? new Set()).add(style));
  }
  const attributes = new Map(
    all.map((el) => {
      const own = [...el.attributes].map(({ name, value }) =>
        name === "style" ? value : `${name}:${value}`,
      );
      return [el, readStyle(own.join(";"), frames)];
    }),
  );
  const styles = [...attributes.values(), ...[...rules.values()].flatMap((one) => [...one])];
  const dash = styles.reduce((least, one) => Math.min(least, one.period), Infinity);
  const font = styles.reduce((most, one) => Math.max(most, one.font), 0);

  const known = <T>(of: (key: T) => number) => {
    const values = new Map<T, number>();
    return (key: T): number => {
      const value = values.get(key);
      if (value !== undefined) return value;
      values.set(key, Infinity);
      const found = of(key);
      values.set(key, found);
      return found;
    };
  };
  // WebKit draws each stop of a gradient that repeats again.
  const gradient = /spreadMethod/i.test(text) ? REPEAT : 0;
  const target = (id: string | undefined): number => {
    const el = id && targets.get(id);
    if (!el) return 0;
    return /Gradient$/.test(el.localName) ? gradient : whole(el);
  };
  const styled = known((style: Style) => total([style.layers, ...style.ids.map(target)]));
  const named = known((name: string) => total([...(rules.get(name) ?? [])].map(styled)));
  const paints = (style: Style) =>
    style.ids.some((id) => /^(?:pattern|marker)$/.test(targets.get(id)?.localName ?? ""));
  const painting = new Set(
    [...rules].filter(([, one]) => [...one].some(paints)).map(([name]) => name),
  );
  const whole = known((el: Element) => {
    const names = ["*", el.localName.toLowerCase(), `#${el.id}`];
    for (const one of classes(el)) names.push(`.${one}`);
    // Every part inside would inherit it, and every letter paints it again.
    if (!SHAPE.test(el.localName))
      if (paints(attributes.get(el)!) || names.some((name) => painting.has(name))) return Infinity;
    let sum = own(el) + styled(attributes.get(el)!) + total(names.map(named));
    sum += target(el.getAttribute("href")?.slice(1)) + reach(el, font, side) / dash / DASHES;
    if (el.localName === "text") sum += el.textContent!.length / LETTERS;
    if (el.localName === "filter")
      return el.children.length > MAX_STEPS ? Infinity : sum + steps(el);
    // A filter draws only where it is used.
    for (const child of el.children) if (child.localName !== "filter") sum += whole(child);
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

  const root = read(text.replace(/^\uFEFF/, "").replace(CONTROL, " "));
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
  if (cost(root, Math.max(...box)) > MAX_COST) throw new SvgError(TOO_COMPLEX);
  // A text that reads differently the second time is a text that a browser may read differently.
  if (write(rename(read(out), mark, mark)) !== out) throw new SvgError(UNREADABLE);
  return out;
}
