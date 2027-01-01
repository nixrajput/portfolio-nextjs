# Project art

Each project on the page has one living picture. A drawing is one SVG file, for example `keepwake.svg`. The admin panel stores the choice (`projects.art` holds the file name without `.svg`), and the server puts the file into the page.

## Which picture a project shows

1. A cover image (photo or screenshot).
2. Else the drawing that was uploaded for it.
3. Else the file from this folder that was picked for it.
4. Else, if a kind was picked, the drawing of that kind from `kinds/`.
5. Else the file from this folder with the name of its repository. So a new `<repo>.svg` shows by itself, and nothing has to be picked.
6. Else the drawing of the kind that the server guesses from the words of the project.
7. Else, if the kind is not known, a plain tile with the name and the language.

## Rules for every art file

- **True:** the picture shows what this project really does. Commands, labels and routes come from its README. No invented numbers.
- **One format:** `viewBox="0 0 400 260"`, no width or height. Keep everything important inside this box. The page shows it in wide, square and tall tiles and never cuts it. Leave the background empty, because the page paints it.
- **Alone:** only SVG and CSS in the file. No script, no address on the internet, no embedded picture, no font file. Text uses a system font: `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`.
- **Names:** every `id`, class and `@keyframes` name starts with the file name (`keepwake-eye`, and `kind-cli-` in `kinds/cli.svg`). Many files live in one page, so a name without the prefix can break another picture.
- **Size:** 12 KB at most.
- **Hidden from screen readers:** `aria-hidden="true"` on the `<svg>`. The card already says everything in text.

## Colours

Use the variables of the page, each with a fallback, so the file also looks right when it is opened alone. Light, dark and all five palettes then work without a change.

| Use | Value |
| --- | --- |
| Paper of windows, phones, cards | `var(--sheet, #fff)` |
| Lines and strong text | `var(--accent-on-chip, #3730a3)` |
| Normal text | `var(--fg, #18162b)` |
| Main shape | gradient from `var(--brand-deep, #3730a3)` to `var(--brand-fill, #7c3aed)`, white text on it |
| Light accent | `var(--brand-bright, #c084fc)` |

Grey bars and soft areas are mixes of these, for example `color-mix(in srgb, var(--fg, #18162b) 26%, var(--sheet, #fff))`. Text is at least 14 units high, because a phone shows the picture smaller.

## Motion

- CSS only, one loop of 5 to 7 seconds. All movements of a file have the same length. Put the length in seconds on the `<svg>`: `data-loop="6"`.
- The first and the last moment of the loop are the finished still picture. The last sixth of the loop rests.
- Nothing moves without the class `play` on a parent: `.play .keepwake-eye { animation: ... }`. The page adds this class to one visible picture at a time, or to the one under the mouse.
- Everything stands inside `@media (prefers-reduced-motion: no-preference)`.
- Move `transform` and `opacity`. For a hose or a ring, `stroke-dashoffset` is fine.
- If an element has a movement, do not also give it a `transform` attribute. Put that on a `<g>` around it.

## Drawings by kind

`kinds/<kind>.svg` follows the same rules. The kinds are `cli`, `package`, `mobile`, `web`, `api`, `desktop`, `database` and `card` (a card for a profile README).

- They hold two placeholders: `{{name}}` and `{{language}}`. The page fills them with escaped text.
- A text with a placeholder says how much room it has: `<text style="font-size:19px" data-room="300">{{name}}</text>`. The page makes the letters smaller until the name fits, and cuts it with `…` only below 11 px. Test with `keepwake` and `github-readme-streak-stats`.
- The part with the language is `<g data-if="language">...</g>`. The page removes it when a project has no language.
- The colour dot of the language is `var(--art-lang, var(--brand-bright, #c084fc))`. The page sets `--art-lang` to the colour that GitHub shows.

## Check before you add a file

1. Open it alone: it is a good still picture.
2. Look at it on the page in light, dark and one more palette, at 340 px and at 700 px width.
3. Hover it: it moves, rests, and the end meets the start without a jump.
4. `xmllint --noout <file>` reports nothing, and `pnpm vitest run src/lib/art` passes.
