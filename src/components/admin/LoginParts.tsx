"use client";

import { useRef } from "react";
import { useFormStatus } from "react-dom";
import { GithubIcon } from "@/components/brand/BrandIcons";
import { useLiquid } from "@/hooks/useLiquid";
import { run, stop } from "@/lib/liquid/clock";
import { pathOf, type Point } from "@/lib/liquid/outline";
import { settle, spring } from "@/lib/liquid/spring";

export function LoginButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn primary lg lit" aria-disabled={pending}>
      {pending ? (
        <span>
          Opening GitHub
          <span className="drops" aria-hidden>
            <i />
            <i />
            <i />
          </span>
        </span>
      ) : (
        <span>
          <GithubIcon className="size-[1em] flex-none" />
          Login with GitHub
        </span>
      )}
    </button>
  );
}

const { sin, exp } = Math;

/** The liquid comes up to the lower third and comes to rest there, with a last wave. */
function rise(el: HTMLDivElement) {
  const level = spring(0.3);
  level.goal = 0.46;
  let energy = 1;
  let phase = 0;
  const task = (dt: number) => {
    const rest = settle(level, level.goal > level.at ? 7 : 6, dt, 0.002);
    energy += ((rest ? 0 : 1) - energy) * (1 - exp(-dt * (rest ? 0.8 : 5)));
    phase += dt * (1.2 + 4 * energy);
    const width = el.clientWidth;
    const height = el.clientHeight;
    const y = height * (1 - level.at * 1.12) + 14;
    const wave = 10 + 26 * energy;
    const points: Point[] = [
      [2 * width, height * 2],
      [-width, height * 2],
    ];
    for (let i = 0; i <= 26; i++) {
      const k = i / 26;
      const lift =
        0.62 * sin(k * (5 + width / 420) + phase) + 0.38 * sin(k * (9 + width / 300) - phase * 1.4);
      points.push([k * (width + 120) - 60, y + wave * lift]);
    }
    el.style.clipPath = `path("${pathOf(points)}")`;
    return !rest || energy > 0.02;
  };
  const again = () => run(task);
  again();
  addEventListener("resize", again);
  return () => {
    removeEventListener("resize", again);
    stop(task);
    el.style.clipPath = "";
  };
}

export function LoginTide({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLiquid(ref, rise);
  return (
    <div ref={ref} className="tide" aria-hidden>
      {children}
    </div>
  );
}
