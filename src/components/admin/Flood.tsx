import { Logo } from "@/components/brand/Logo";

/**
 * The liquid with the logo, only on the first load after the login and only if that load takes
 * longer than 400 ms. The server renders it and CSS moves it: in Safari, React can start late
 * while the server is still sending. "off" runs away from the page that has come.
 */
export const Flood = ({ off }: { off?: boolean }) => (
  <div className={off ? "flood off" : "flood"} aria-hidden>
    <Logo />
  </div>
);
