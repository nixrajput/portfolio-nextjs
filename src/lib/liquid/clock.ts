/** One frame of work. It returns true while it still has to move. */
export type Task = (dt: number) => boolean;

const tasks = new Set<Task>();
let frame = 0;
let last = 0;

function tick(now: number) {
  const dt = last ? Math.min(0.05, Math.max(0.001, (now - last) / 1000)) : 1 / 60;
  last = now;
  for (const task of tasks) if (!task(dt)) tasks.delete(task);
  frame = tasks.size ? requestAnimationFrame(tick) : 0;
}

function wake() {
  if (frame || document.hidden || !tasks.size) return;
  last = 0;
  frame = requestAnimationFrame(tick);
}

export function run(task: Task): void {
  tasks.add(task);
  wake();
}

export function stop(task: Task): void {
  tasks.delete(task);
}

// Client components are also rendered on the server, where there is no document.
if (typeof document !== "undefined")
  document.addEventListener("visibilitychange", () => {
    cancelAnimationFrame(frame);
    frame = 0;
    wake();
  });
