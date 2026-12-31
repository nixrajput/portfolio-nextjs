import { isAllowedImageHost } from "@/lib/image-hosts";
import { PICTURE_MAX, PICTURE_TOO_LARGE } from "@/lib/limits";
import { askSignedOut } from "../kit/Ask";

const SVG = "image/svg+xml";
const PICTURES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];
export const PICTURE_TYPES = PICTURES.join();
export const ART_TYPES = [".svg", SVG, ...PICTURES].join();

export const isSvg = (file: File) => file.type === SVG;

const tooLarge = (file: File) => `"${file.name}" is too large. ${PICTURE_TOO_LARGE}`;

/** Why this file can't be used, or null. "Art" also takes an SVG, which the server checks further. */
export function refusal(file: File, art: boolean): string | null {
  if (!PICTURES.includes(file.type) && !(art && isSvg(file)))
    return art
      ? "Choose an SVG for art, or a JPG, PNG, WebP, AVIF or GIF for a cover."
      : `"${file.name}" was left out. Use a JPG, PNG, WebP, AVIF or GIF.`;
  if (!file.size) return `"${file.name}" is empty. Choose another file.`;
  if (file.size >= PICTURE_MAX) return tooLarge(file);
  return null;
}

/**
 * Sends a file and answers with the address of the picture, or with the cleaned text of a drawing
 * (folder "art"). An error has a message for the page. fetch can't tell how much has gone.
 */
export function send(
  file: File,
  folder: "art" | "projects",
  onPart?: (part: number) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const no = (message: string) => reject(new Error(message));
    const failed = `We couldn't upload "${file.name}". Try again.`;
    const request = new XMLHttpRequest();
    request.upload.onprogress = (e) => e.lengthComputable && onPart?.(e.loaded / e.total);
    request.onerror = () => no("You are offline. Connect again, then choose the file again.");
    request.onload = () => {
      let answer: { url?: string; svg?: string; error?: string } = {};
      try {
        answer = JSON.parse(request.responseText);
      } catch {
        // The host refuses a file that is too large before our code runs, and answers with a page.
      }
      const got = folder === "art" ? answer.svg : answer.url;
      if (request.status < 300 && got) return resolve(got);
      if (request.status === 401) {
        void askSignedOut();
        return no("You are signed out. Log in, then choose the file again.");
      }
      if (request.status === 413) return no(tooLarge(file));
      // The cleaner of drawings says what is wrong with the file. Other causes stay on the server.
      no(folder === "art" && request.status === 400 && answer.error ? answer.error : failed);
    };
    const body = new FormData();
    body.append("file", file);
    body.append("folder", folder);
    request.open("POST", "/api/admin/upload");
    request.send(body);
  });
}

/** Why the site can't show the picture at this link, or undefined. */
export function linkError(link: string): string | undefined {
  const url = link.trim();
  if (!/^https:\/\//i.test(url) || !URL.canParse(url))
    return "Enter a full link like https://nixrajput.com/cover.png.";
  if (!isAllowedImageHost(url))
    return "Images from this address do not show on your site. Upload the file instead.";
}
