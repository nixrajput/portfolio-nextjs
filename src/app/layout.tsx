import "./globals.css";
import "@/styles/base.css";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { ReactNode } from "react";
import { Metadata } from "next";
import dynamic from "next/dynamic";
import { Analytics as VercelAnalytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { GoogleAnalytics } from "@/components/analytics/GoogleAnalytics";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { HashScrollFix } from "@/components/util/HashScrollFix";
import { AmbientBackground } from "@/components/background/AmbientBackground";
import { CustomCursor } from "@/components/motion/CustomCursor";
import { MOTION_STORAGE_KEY } from "@/lib/look";
import { PersonJsonLd, WebSiteJsonLd } from "@/lib/seo/jsonld";
import { SITE } from "@/lib/seo/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: SITE.title,
    template: `%s | Nikhil Rajput`,
  },
  description: SITE.description,
  keywords: [
    "nikhil rajput",
    "nixrajput",
    "software engineer",
    "full-stack developer",
    "ai lead",
    "flutter",
    "react",
    "next.js",
    "node.js",
    "open source",
    "indian developer",
  ],
  authors: [{ name: SITE.name, url: SITE.url }],
  creator: SITE.name,
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: SITE.url,
    siteName: SITE.name,
    title: SITE.title,
    description: SITE.description,
    locale: "en_US",
    images: [{ url: "/opengraph-image" }],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE.title,
    description: SITE.description,
    creator: SITE.handle,
  },
  ...(process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION_TOKEN
    ? {
        verification: {
          google: process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION_TOKEN,
        },
      }
    : {}),
};

const ScrollToTop = dynamic(() => import("@/components/common/ScrollToTop"));

const RootLayout = ({ children }: Readonly<{ children: ReactNode }>) => {
  return (
    <html
      lang="en"
      // globals.css scrolls smoothly. With this the router jumps to the top of a new page at once,
      // or the jump stops half way.
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable}`}
    >
      <head>
        {/* Without this, the initial system-theme flip animates through every element's own
            transition-* and reads as a flicker. globals.css suppresses transitions until
            `theme-ready`; blocking and in <head> so no unguarded frame exists. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "requestAnimationFrame(function(){document.documentElement.classList.add('theme-ready')})",
          }}
        />
        {/* Applies the stored palette before paint, or the page shows the default for a frame
            and snaps. The default is the ABSENCE of the attribute, hence no else branch. Key
            duplicates PALETTE_STORAGE_KEY in lib/palettes.ts. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var p=localStorage.getItem('palette');" +
              "if(p&&['glacier','ember','verdant','magenta'].indexOf(p)>-1)" +
              "document.documentElement.dataset.palette=p}catch(e){}",
          }}
        />
        {/* "live" = motion is on: the saved choice, else not reduced motion. Set before paint. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              `var m=null;try{m=localStorage.getItem('${MOTION_STORAGE_KEY}')}catch(e){}` +
              "if(m==='on'||m!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)" +
              "document.documentElement.classList.add('live')",
          }}
        />
      </head>
      <body className={GeistSans.className}>
        <PersonJsonLd />
        <WebSiteJsonLd />
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {/* Inside ThemeProvider: the canvas reads resolvedTheme for its blend mode.
              The palette needs no provider - usePalette is an external-store hook. */}
          <AmbientBackground />
          <main>{children}</main>
          <ScrollToTop />
          <CustomCursor />
        </ThemeProvider>
        <HashScrollFix />
        <VercelAnalytics />
        <SpeedInsights />
        <GoogleAnalytics />
      </body>
    </html>
  );
};

export default RootLayout;
