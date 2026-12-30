/** Reads the layout, and returns the write that follows from it. */
type Follower = (screen: number, atEnd: boolean, resized: boolean) => (() => void) | void;

const followers = new Set<Follower>();
let sizes: ResizeObserver | undefined;

// All followers read before any of them writes, so that no read waits for a new layout.
function update(resized: boolean) {
  const screen = window.innerHeight;
  const atEnd = window.scrollY + screen >= document.documentElement.scrollHeight - 2;
  Array.from(followers, (follower) => follower(screen, atEnd, resized)).forEach((write) =>
    write?.(),
  );
}
const scrolled = () => update(false);
const resized = () => update(true);

/**
 * Calls paint with the place of el on the screen, on each scroll and each change of the page size.
 * atEnd says that the page cannot scroll further. measure runs on a size change only, before any
 * write, for other sizes that paint needs. When paint returns false, following ends.
 */
export function followScroll(
  el: HTMLElement,
  paint: (top: number, height: number, screen: number, atEnd: boolean) => boolean | void,
  measure?: () => void,
): () => void {
  let measured = false;
  const follower: Follower = (screen, atEnd, sized) => {
    if (sized) {
      measured = true;
      measure?.();
    }
    if (!measured) return;
    // Read each time: in a sticky column the place in the page does not stay the same.
    const { top, height } = el.getBoundingClientRect();
    if (height)
      return () => {
        if (paint(top, height, screen, atEnd) === false) end();
      };
  };
  const end = () => {
    followers.delete(follower);
    if (followers.size) return;
    removeEventListener("scroll", scrolled);
    sizes?.disconnect();
    sizes = undefined;
  };
  if (!followers.size) {
    addEventListener("scroll", scrolled, { passive: true });
    sizes = new ResizeObserver(resized);
  }
  followers.add(follower);
  // Observed anew, so that this follower gets its first call too.
  sizes!.disconnect();
  sizes!.observe(document.body);
  return end;
}
