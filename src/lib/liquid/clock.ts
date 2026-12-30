/**
 * One frame of work. It returns true while it still has to move. A call of run(itself) in a
 * step gives it the next frame, also when that step returns false.
 */
export type Task = (dt: number) => boolean;

const tasks = new Set<Task>();
let frame = 0;
let last = 0;
let current: Task | null = null;
let again = false;

function tick(now: number) {
  const dt = last ? Math.min(0.05, Math.max(0.001, (now - last) / 1000)) : 1 / 60;
  last = now;
  // A copy, so that a task which leaves and comes back in its own step is not met twice.
  for (const task of [...tasks]) {
    if (!tasks.has(task)) continue;
    current = task;
    again = false;
    try {
      if (!task(dt) && !again) tasks.delete(task);
    } catch (error) {
      tasks.delete(task);
      reportError(error);
    }
  }
  current = null;
  frame = tasks.size ? requestAnimationFrame(tick) : 0;
}

function wake() {
  if (frame || document.hidden || !tasks.size) return;
  last = 0;
  frame = requestAnimationFrame(tick);
}

export function run(task: Task): void {
  if (task === current) again = true;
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
