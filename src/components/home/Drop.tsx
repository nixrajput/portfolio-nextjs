import "@/styles/drop.css";
import { DropMotion } from "./DropMotion";
import { heavy, Says } from "./Says";

/** Section 2: the sentence in big letters, and the dot of the logo that grows over it. */
export function Drop({ text }: { text: string }) {
  const says = <Says text={text} />;
  return (
    <DropMotion className={`drop ${heavy.variable}`}>
      <div className="pin">
        <p className="say">{says}</p>
        <i className="halo" aria-hidden="true" />
        <div className="sea" aria-hidden="true">
          <i className="tint" />
          <i className="glint" />
          <div className="say">{says}</div>
        </div>
      </div>
    </DropMotion>
  );
}
