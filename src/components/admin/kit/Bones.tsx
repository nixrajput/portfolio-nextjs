/** Grey shapes in the form of the page, under its real heading. They show after 200 ms. */
export type Shape = "dashboard" | "cards" | "rows" | "tiles" | "form" | "words";

const many = (n: number, key = "") => Array.from({ length: n }, (_, i) => <i key={`${key}${i}`} />);

const SHAPES: Record<Shape, React.ReactNode> = {
  dashboard: (
    <>
      <div className="bone-two">{many(2)}</div>
      <div className="bone-tiles">{many(10)}</div>
    </>
  ),
  cards: (
    <>
      <div className="bone-tools">{many(2)}</div>
      <div className="bone-grid">{many(6)}</div>
    </>
  ),
  rows: <div className="bone-rows">{many(7)}</div>,
  tiles: <div className="bone-grid">{many(4)}</div>,
  words: (
    <>
      <div className="bone-tools">{many(1)}</div>
      <div className="bone-two">{many(2)}</div>
    </>
  ),
  form: (
    <div className="bone-form">
      <div>
        {many(2)}
        <i className="tall" />
        {many(3, "b")}
      </div>
      <div>
        <i className="tall" />
        <i className="tall" />
      </div>
    </div>
  ),
};

export function Bones({ shape }: { shape: Shape }) {
  return (
    <>
      <p className="vh" role="status">
        Loading.
      </p>
      <div className="bones" aria-hidden inert>
        {SHAPES[shape]}
      </div>
    </>
  );
}

/** For loading.tsx: the frame of the page at once, its content as shapes. */
export function PageBones({ title, text, shape }: { title: string; text: string; shape: Shape }) {
  return (
    <>
      <p className="label" />
      <header className="top-line">
        <div>
          <h1>{title}</h1>
          <p>{text}</p>
        </div>
      </header>
      <Bones shape={shape} />
    </>
  );
}
