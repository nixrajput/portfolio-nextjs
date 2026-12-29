import { act, cleanup } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installMatchMedia } from "@/test/matchMedia";
import { useReducedMotion } from "./useReducedMotion";

const REDUCE = { "(prefers-reduced-motion: reduce)": true };

afterEach(cleanup);

function Probe() {
  return <p>{String(useReducedMotion())}</p>;
}

describe("useReducedMotion", () => {
  it("is false in the server render, whatever the browser prefers", () => {
    installMatchMedia(REDUCE);
    expect(renderToString(<Probe />)).toBe("<p>false</p>");
  });

  it("hydrates without a mismatch, then follows the preference", async () => {
    installMatchMedia(REDUCE);
    const container = document.createElement("div");
    container.innerHTML = "<p>false</p>";
    const onRecoverableError = vi.fn();
    await act(async () => {
      hydrateRoot(container, <Probe />, { onRecoverableError });
    });
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(container.textContent).toBe("true");
  });
});
