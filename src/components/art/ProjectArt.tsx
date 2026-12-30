import Image from "next/image";
import type { CSSProperties } from "react";
import type { Picture } from "@/lib/art/kind";
import "@/styles/art.css";

/* The colours that GitHub shows for a language. */
const LANGUAGE_COLOURS: Record<string, string> = {
  Rust: "#dea584",
  Go: "#00add8",
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  Dart: "#00b4ab",
  PHP: "#4f5d95",
  "C++": "#f34b7d",
  C: "#555555",
  Shell: "#89e051",
  Python: "#3572a5",
  Java: "#b07219",
  Ruby: "#701516",
  Swift: "#f05138",
  Kotlin: "#a97bff",
  HTML: "#e34c26",
  CSS: "#663399",
  Vue: "#41b883",
  "C#": "#178600",
};

type Props = { picture: Picture; title: string; language: string | null; sizes: string };

/** The picture box of a project. The card that holds it gives it its height. */
export default function ProjectArt({ picture, title, language, sizes }: Props) {
  const colour = LANGUAGE_COLOURS[language ?? ""];
  const style = colour ? ({ "--art-lang": colour } as CSSProperties) : undefined;

  // The svg stands right in the box, as art.css and ArtMotion expect it. An uploaded file may not
  // hide itself from screen readers, so the box does.
  if (picture.type === "svg")
    return (
      <div
        className="art"
        style={style}
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: picture.svg }}
      />
    );

  return (
    <div className="art" style={style}>
      {picture.type === "cover" ? (
        <Image src={picture.src} alt="" fill sizes={sizes} className="cover" />
      ) : (
        // Also while a drawing is on its way: a slow one must not leave an empty box.
        <div className="plain">
          <strong>{title}</strong>
          {language && <span>{language}</span>}
        </div>
      )}
    </div>
  );
}
