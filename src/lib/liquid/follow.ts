type Follower = (y: number) => void;

const followers = new Set<Follower>();

// One listener, so that the scroll position is read once and before any write of the frame.
function scrolled() {
  const y = window.scrollY;
  followers.forEach((follower) => follower(y));
}

/**
 * Calls paint with the place of el on the screen, on each scroll and each change of the page size.
 * measure runs on a size change only, for other sizes that paint needs. When paint returns false,
 * following ends.
 */
export function followScroll(
  el: HTMLElement,
  paint: (top: number, height: number, screen: number) => boolean | void,
  measure?: () => void,
): () => void {
  let top = 0;
  let height = 0;
  const follow = (y: number) => {
    if (height && paint(top - y, height, window.innerHeight) === false) end();
  };
  const sizes = new ResizeObserver(() => {
    const y = window.scrollY;
    const box = el.getBoundingClientRect();
    top = box.top + y;
    height = box.height;
    measure?.();
    follow(y);
  });
  const end = () => {
    sizes.disconnect();
    followers.delete(follow);
    if (!followers.size) removeEventListener("scroll", scrolled);
  };
  if (!followers.size) addEventListener("scroll", scrolled, { passive: true });
  followers.add(follow);
  sizes.observe(document.body);
  return end;
}
