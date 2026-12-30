import { beforeEach, describe, expect, test, vi } from "vitest";
import { run, stop, type Task } from "./clock";
import { blob, hull, pathOf, type Point } from "./outline";
import { pill } from "./pill";
import { settle, spring } from "./spring";

test("a spring reaches its goal without overshoot, at 30 and 144 frames a second", () => {
  for (const fps of [30, 144]) {
    const s = spring(0);
    s.goal = 100;
    let most = 0,
      frames = 0;
    while (!settle(s, 12, 1 / fps) && frames++ < 2000) most = Math.max(most, s.at);
    expect(most).toBeLessThanOrEqual(100.1);
    expect(s.at).toBe(100);
  }
});

test("a spring can turn round in the middle", () => {
  const s = spring(0);
  s.goal = 100;
  for (let i = 0; i < 6; i++) settle(s, 12, 1 / 60);
  s.goal = 0;
  for (let i = 0; i < 2000 && !settle(s, 12, 1 / 60); i++);
  expect(s.at).toBe(0);
});

test("pathOf closes the outline", () => {
  expect(pathOf(blob(50, 50, 20))).toMatch(/^M.*Z$/i);
});

test("hull drops the points inside and leaves the input alone", () => {
  const points: Point[] = [
    [5, 5],
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ];
  expect(hull(points)).toHaveLength(4);
  expect(points[0]).toEqual([5, 5]);
});

describe("the clock", () => {
  let queue: FrameRequestCallback[];
  const next = (now: number) => queue.splice(0).forEach((cb) => cb(now));

  beforeEach(() => {
    queue = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => queue.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => queue.splice(0));
  });

  test("runs every task in one frame, limits dt and sleeps when all rest", () => {
    const steps: number[] = [];
    let more = true;
    const a: Task = (dt) => steps.push(dt) > 0 && more;
    const b: Task = () => false;
    run(a);
    run(b);
    expect(queue).toHaveLength(1);
    next(1000);
    next(1000.1);
    next(9000);
    expect(steps).toEqual([1 / 60, 0.001, 0.05]);
    more = false;
    next(9016);
    expect(queue).toHaveLength(0);
  });

  test("a task that throws is dropped, and the clock goes on", () => {
    const report = vi.fn();
    vi.stubGlobal("reportError", report);
    const broken: Task = () => {
      throw new Error("broken");
    };
    const after = vi.fn(() => false);
    run(broken);
    next(1000);
    run(after);
    next(1016);
    expect(after).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledTimes(1);
    expect(queue).toHaveLength(0);
  });

  test("a task that runs itself again from its last step gets the next frame", () => {
    let calls = 0;
    const again: Task = () => {
      if (++calls === 1) run(again);
      return false;
    };
    run(again);
    next(1000);
    expect(calls).toBe(1);
    next(1016);
    expect(calls).toBe(2);
    expect(queue).toHaveLength(0);
  });

  test("a task that stops and runs itself in a step is called once a frame", () => {
    let calls = 0;
    const restart: Task = () => {
      if (++calls < 10) {
        stop(restart);
        run(restart);
      }
      return false;
    };
    run(restart);
    next(1000);
    expect(calls).toBe(1);
    stop(restart);
    next(1016);
    expect(queue).toHaveLength(0);
  });

  test("stop wins over a step that still wants to move", () => {
    let calls = 0;
    const done: Task = () => {
      calls++;
      stop(done);
      return true;
    };
    run(done);
    next(1000);
    expect(calls).toBe(1);
    expect(queue).toHaveLength(0);
  });

  test("sleeps while the tab is hidden", () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    const task: Task = () => true;
    run(task);
    expect(queue).toHaveLength(0);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(queue).toHaveLength(1);
    stop(task);
    next(10);
    expect(queue).toHaveLength(0);
    hidden.mockRestore();
  });
});

test("pill copies the options, jumps to the chosen one without motion, and off removes it", () => {
  const watched: Element[] = [];
  let resize = () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(cb: () => void) {
        resize = cb;
      }
      observe(el: Element) {
        watched.push(el);
      }
      disconnect() {}
    },
  );
  const box = document.createElement("div");
  box.innerHTML = '<a class="opt" href="#a">One</a><a class="opt" href="#b">Two</a>';
  document.body.append(box);
  const second = box.children[1];
  for (const [key, value] of [
    ["offsetLeft", 40],
    ["offsetTop", 0],
    ["offsetWidth", 40],
    ["offsetHeight", 44],
  ] as const)
    Object.defineProperty(second, key, { value });
  Object.defineProperty(box, "clientWidth", { value: 80, configurable: true });
  Object.defineProperty(box, "clientHeight", { value: 44 });
  let chosen: Element | null = second;
  const p = pill(box, () => chosen);
  const over = box.querySelector<HTMLElement>(":scope > .pill")!;
  p.go();
  expect(over.getAttribute("aria-hidden")).toBe("true");
  expect(over.textContent).toBe("OneTwo");
  expect(over.querySelector("a")).toBeNull();
  expect(over.style.clipPath).toBe("inset(0px 0px 0px 40px round 19.9px)");
  chosen = null;
  p.go();
  expect(over.style.clipPath).toBe("inset(50%)");

  // With motion on, an option that comes back is still placed at once and not slid to.
  const frames = vi.fn(() => 1);
  vi.stubGlobal("requestAnimationFrame", frames);
  document.documentElement.classList.add("live");
  chosen = second;
  p.go();
  expect(over.style.clipPath).toContain("inset(0px 0px 0px 40px");
  expect(frames).not.toHaveBeenCalled();
  document.documentElement.classList.remove("live");

  // A new size of the box or of one option places it again.
  expect(watched).toEqual([box, ...box.querySelectorAll(":scope > a")]);
  Object.defineProperty(box, "clientWidth", { value: 90, configurable: true });
  resize();
  expect(over.style.clipPath).toContain("inset(0px 10px 0px 40px");
  expect(over.hasAttribute("inert")).toBe(true);
  p.off();
  expect(box.querySelector(".pill")).toBeNull();
  box.remove();
});

// A page that is left takes the box away before the pill hears off().
test("pill asks for nothing when its box has left the page", () => {
  let resize = () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(cb: () => void) {
        resize = cb;
      }
      observe() {}
      disconnect() {}
    },
  );
  const box = document.createElement("div");
  document.body.append(box);
  const wanted = vi.fn(() => null);
  const p = pill(box, wanted);
  box.remove();
  resize();
  expect(wanted).not.toHaveBeenCalled();
  p.off();
});
