/** Width of a text in letters: I and commas are narrow, M and W are wide. */
const letters = (text: string) =>
  +[...text.toUpperCase()]
    .reduce(
      (n, c) =>
        n + (/[I1]/.test(c) ? 0.45 : /[\s,.'!:;-]/.test(c) ? 0.4 : /[MW]/.test(c) ? 1.35 : 1),
      0,
    )
    .toFixed(2);

export const widthOf = (texts: string[]) => Math.max(5, ...texts.map(letters));

/** The big words of section 2. Short words share a line. `width` is the longest line. */
export function sayLines(text: string): { lines: string[][]; width: number; few: boolean } {
  const words = text.trim().split(/\s+/);
  const full = Math.max(8, ...words.map((w) => w.length), Math.ceil(text.trim().length / 4));
  const lines: string[][] = [];
  for (const word of words) {
    const line = lines.at(-1);
    if (line && [...line, word].join(" ").length <= full) line.push(word);
    else lines.push([word]);
  }
  return { lines, width: widthOf(lines.map((l) => l.join(" "))), few: words.length <= 4 };
}
