import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { submitTestimonialSchema } from "@/lib/validation/testimonial";
import { check, type FieldName } from "../form/Fields";
import { SubmitTestimonialForm } from "../SubmitTestimonialForm";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue({ ok: true, status: 201 });
  vi.stubGlobal("fetch", fetchMock);
  // next/link watches its link with an IntersectionObserver, and unstubAllGlobals takes it away.
  for (const name of ["ResizeObserver", "IntersectionObserver"])
    vi.stubGlobal(
      name,
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

const field = (name: string) => screen.getByLabelText(name, { exact: true }) as HTMLInputElement;
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });

function fill(content = "A".repeat(25)) {
  type("Your name", "Jane Smith");
  type("Your email", "jane@example.test");
  type("How do you know me?", "Colleague");
  type("Your testimonial", content);
}

const send = async (container: HTMLElement) => {
  await act(async () => {
    fireEvent.submit(container.querySelector("form")!);
  });
};
const problem = () => document.getElementById("t-problem")!;

describe("SubmitTestimonialForm", () => {
  it("has a honeypot that no person reaches", () => {
    const { container } = render(<SubmitTestimonialForm />);
    const honeypot = container.querySelector<HTMLInputElement>('input[name="website"]')!;
    expect(honeypot.tabIndex).toBe(-1);
    expect(honeypot.closest('[aria-hidden="true"]')).toBeTruthy();
  });

  it("cannot submit before React runs", () => {
    const html = renderToString(<SubmitTestimonialForm />);
    expect(html).toMatch(/<button type="submit"[^>]*disabled=""/);
  });

  it("sends the answers, forgets the draft and thanks", async () => {
    const onSent = vi.fn();
    const { container } = render(<SubmitTestimonialForm onSent={onSent} />);
    fill();
    await send(container);
    expect(onSent).toHaveBeenCalledOnce();
    const body = fetchMock.mock.calls[0]![1].body as FormData;
    expect(Object.fromEntries(body)).toEqual({
      name: "Jane Smith",
      email: "jane@example.test",
      relationship: "Colleague",
      content: "A".repeat(25),
      website: "",
    });
    expect(container.querySelector("form")).toBeNull();
    expect(screen.getByRole("heading", { name: "Thank you - truly" })).toHaveFocus();
    expect(sessionStorage.getItem("testimonial-draft")).toBeNull();
  });

  it("sends nothing while fields are wrong, and links each one", async () => {
    const { container } = render(<SubmitTestimonialForm />);
    await send(container);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText("4 answers need a change")).toBeInTheDocument();
    expect(field("Your name")).toHaveFocus();
    expect(screen.getByRole("link", { name: "Your email" })).toHaveAttribute("href", "#t-email");
  });

  /** A request that answers when the test says so. No test may leave one open. */
  function held() {
    let answer: (reply: object) => void = () => {};
    fetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    return (reply: object) => act(async () => answer(reply));
  }

  it("sends once while a request is on its way", async () => {
    const reply = held();
    const { container } = render(<SubmitTestimonialForm />);
    fill();
    await send(container);
    await send(container);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(container.querySelector("form")).toHaveAttribute("aria-busy", "true");
    await reply({ ok: true, status: 201 });
  });

  // A closed dialog takes its form away. The request is still on its way.
  it.each([
    ["is accepted", { ok: true, status: 201 }],
    ["fails", { ok: false, status: 500 }],
  ])("a form that comes anew knows the running send, which %s", async (name, answer) => {
    const reply = held();
    const onSent = vi.fn();
    const first = render(<SubmitTestimonialForm />);
    fill();
    await send(first.container);
    first.unmount();

    const { container } = render(<SubmitTestimonialForm onSent={onSent} />);
    expect(container.querySelector("form")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Submitting" })).toHaveAttribute("aria-disabled");
    fill();
    await send(container);
    expect(fetchMock).toHaveBeenCalledOnce();

    await reply(answer);
    if (name === "is accepted") {
      expect(screen.getByRole("heading", { name: "Thank you - truly" })).toBeInTheDocument();
      expect(onSent).toHaveBeenCalledOnce();
      expect(sessionStorage.getItem("testimonial-draft")).toBeNull();
    } else {
      expect(problem()).toHaveTextContent("Something went wrong. Try again.");
      expect(container.querySelector("form")).toHaveAttribute("aria-busy", "false");
      expect(sessionStorage.getItem("testimonial-draft")).not.toBeNull();
    }
  });

  it("a form that comes after a failed send tells of it, until the next send", async () => {
    const reply = held();
    const first = render(<SubmitTestimonialForm />);
    fill();
    await send(first.container);
    first.unmount();
    await reply({ ok: false, status: 429 });

    const second = render(<SubmitTestimonialForm />);
    expect(problem()).toHaveTextContent("Too many tries");
    expect(screen.getByText("Your testimonial was not sent")).toBeInTheDocument();
    second.unmount();

    fetchMock.mockResolvedValue({ ok: true, status: 201 });
    const third = render(<SubmitTestimonialForm />);
    expect(problem()).toHaveTextContent("Too many tries");
    fill();
    await send(third.container);
    third.unmount();

    render(<SubmitTestimonialForm />);
    expect(problem()).toBeEmptyDOMElement();
  });

  it("a form that comes after a failed send asks for what was not kept, until it sends", async () => {
    const reply = held();
    const first = render(<SubmitTestimonialForm />);
    fill();
    await send(first.container);
    first.unmount();
    const second = render(<SubmitTestimonialForm />);
    await reply({ ok: false, status: 500 });
    // No photo was given, so nobody asks for one.
    const kept = () => screen.getByRole("button", { name: "Start again" }).parentElement!;
    expect(kept()).toHaveTextContent("Enter your email address again.");
    second.unmount();

    const third = render(<SubmitTestimonialForm />);
    expect(kept()).toHaveTextContent("Enter your email address again.");
    type("Your email", "jane@example.test");
    fetchMock.mockResolvedValue({ ok: false, status: 500 });
    await send(third.container);
    // It stands in this form.
    expect(kept()).not.toHaveTextContent("again.");
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
  });

  it("does not say that a visitor is offline who is back", async () => {
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    fetchMock.mockRejectedValue(new TypeError("offline"));
    const first = render(<SubmitTestimonialForm />);
    fill();
    await send(first.container);
    first.unmount();

    onLine.mockReturnValue(true);
    render(<SubmitTestimonialForm />);
    expect(problem()).toHaveTextContent("Something went wrong. Try again.");
    expect(problem()).not.toHaveTextContent("offline");
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    expect(problem()).toBeEmptyDOMElement();
  });

  it.each([
    [400, { error: "Choose a picture under 4 MB." }, "Choose a picture under 4 MB."],
    // The host answers with a page of its own.
    [413, null, "Choose a picture under 4 MB."],
    [429, { error: "x" }, "Too many tries"],
    [500, { error: "BLOB_READ_WRITE_TOKEN is not set" }, "Something went wrong. Try again."],
    [502, null, "Something went wrong. Try again."],
  ])("a %i answer is told in plain words", async (status, body, text) => {
    fetchMock.mockResolvedValue({ ok: false, status, json: async () => body });
    const { container } = render(<SubmitTestimonialForm />);
    fill();
    await send(container);
    await waitFor(() => expect(problem()).toHaveTextContent(text));
    expect(problem()).not.toHaveTextContent("BLOB");
    // The same photo can't go through a second time.
    if (status === 413) expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(field("Your testimonial").value).toBe("A".repeat(25));
  });

  it.each([
    [true, "Something went wrong. Try again."],
    [false, "You are offline"],
  ])("a request that fails with onLine %s", async (onLine, text) => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(onLine);
    fetchMock.mockRejectedValue(new TypeError("offline"));
    const { container } = render(<SubmitTestimonialForm />);
    fill();
    await send(container);
    await waitFor(() => expect(problem()).toHaveTextContent(text));
  });

  it("counts a line break as the server does", async () => {
    const { container } = render(<SubmitTestimonialForm />);
    fill("a\n".repeat(400));
    await send(container);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText("Shorten your text by 198 characters.")).toBeInTheDocument();
  });

  it("keeps the text for this tab, never the email address", () => {
    const first = render(<SubmitTestimonialForm />);
    fill();
    expect(sessionStorage.getItem("testimonial-draft")).not.toContain("jane@example.test");
    first.unmount();

    render(<SubmitTestimonialForm />);
    expect(screen.getByText(/You can go on where you stopped\./)).toBeInTheDocument();
    expect(field("Your name").value).toBe("Jane Smith");
    expect(field("Your email").value).toBe("");
  });

  it("works when storage is blocked", async () => {
    for (const method of ["getItem", "setItem", "removeItem"] as const)
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException("blocked", "SecurityError");
      });
    const { container } = render(<SubmitTestimonialForm />);
    fill();
    await send(container);
    expect(screen.getByRole("heading", { name: "Thank you - truly" })).toBeInTheDocument();
  });

  it("shows that one was sent already, and lets another be written", () => {
    render(<SubmitTestimonialForm already />);
    expect(screen.getByRole("heading", { name: "You already sent one" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Write another one" }));
    expect(field("Your name")).toHaveFocus();
  });
});

// The rules of the client are a copy of the schema. They must not let through what it refuses.
describe("the rules of the fields", () => {
  const good = {
    name: "Jane",
    email: "jane@example.com",
    relationship: "Friend",
    content: "A".repeat(20),
  };
  const samples: [FieldName, string[]][] = [
    ["name", ["", "J", " J ", "Jo", "a".repeat(80), "a".repeat(81)]],
    [
      "email",
      [
        "a@b.co",
        "a.b+c@sub.example.org",
        "a@b",
        "a@b.c",
        ".a@b.co",
        "a..b@c.de",
        "a b@c.de",
        "a@-b.co",
        "ü@b.co",
      ],
    ],
    ["relationship", ["", "a", "ab", "a".repeat(120), "a".repeat(121)]],
    ["content", ["", "a".repeat(19), "a".repeat(20), "a".repeat(1000), "a".repeat(1001)]],
    ["linkedinUrl", ["", "me-1", "@me-1", "m", "me_1", "https://x.y/z", "http://", "ftp://x"]],
    ["githubUrl", ["", "me", "me_1", "a".repeat(40)]],
    ["xUrl", ["", "me_1", "me-1", "a".repeat(16)]],
    ["instagramUrl", ["", "me.1_a", "me-1"]],
    ["websiteUrl", ["", "https://a.test", "a.test", "javascript:alert(1)"]],
  ];

  const link = "https://a.test/";
  for (const [name, values] of samples)
    if (name.endsWith("Url")) values.push(link.padEnd(300, "a"), link.padEnd(301, "a"));

  it("says that a link is too long", () => {
    expect(check("websiteUrl", link.padEnd(301, "a"))).toBe("Shorten this link to 300 characters.");
  });

  it.each(samples)("%s agrees with the server", (name, values) => {
    for (const value of values) {
      const server = submitTestimonialSchema.safeParse({ ...good, [name]: value }).success;
      expect(!check(name, value), JSON.stringify(value)).toBe(server);
    }
  });
});
