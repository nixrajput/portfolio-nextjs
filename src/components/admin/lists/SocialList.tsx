"use client";

import { useMemo } from "react";
import { Share2 } from "lucide-react";
import {
  createSocialLink,
  deleteSocialLink,
  reorderSocialLinks,
  updateSocialLink,
} from "@/app/admin/actions";
import { platformIcon } from "@/components/home/SocialButtons";
import type { SocialLink } from "@/db/schema";
import type { PreviewDraft } from "@/lib/preview";
import type { Field } from "./fields";
import { ListPage, PlainRow } from "./ListPage";

const fields: Field[] = [
  {
    name: "platform",
    label: "Platform",
    type: "text",
    need: "Enter a platform.",
    placeholder: "GitHub",
    list: ["GitHub", "LinkedIn", "Instagram", "X", "Telegram", "Email"],
    hint: "These have their own icon: GitHub, LinkedIn, Instagram, X, Telegram and Email.",
  },
  { name: "username", label: "Username", type: "text", placeholder: "nixrajput" },
  {
    name: "url",
    label: "Link",
    type: "url",
    mail: true,
    need: "Enter a full link like https://github.com/nixrajput or mailto:you@example.com.",
  },
];

/** The preview refuses a whole draft for one address that it does not know (lib/preview.ts). */
const shows = ({ platform, url }: SocialLink) =>
  /^(https?:\/\/|mailto:)/i.test(url) && url.length <= 2000 && platform.length <= 200;

export function SocialList({ rows, hidden }: { rows: SocialLink[]; hidden: boolean }) {
  const site = useMemo(
    (): { text: string; draft: PreviewDraft } => ({
      text: 'In "Contact", and smaller in the footer.',
      draft: {
        visible: { contact: true },
        socials: rows
          .filter(shows)
          .slice(0, 50)
          .map(({ platform, url }) => ({ platform, url })),
        at: "contact",
      },
    }),
    [rows],
  );
  return (
    <ListPage
      title="Social links"
      text='The round buttons in the section "Contact" and in the footer.'
      icon={Share2}
      one="social link"
      counted={["link", "links"]}
      hidden={hidden}
      rows={rows}
      name="platform"
      list="rows2"
      item="it"
      card={(link, { hand }) => {
        const Icon = platformIcon(link.platform);
        return (
          <PlainRow
            pic={<Icon aria-hidden />}
            title={link.platform}
            text={link.url.replace(/^(https?:\/\/(www\.)?|mailto:)/, "")}
            hand={hand}
          />
        );
      }}
      fields={fields}
      site={site}
      actions={{
        create: createSocialLink,
        update: updateSocialLink,
        remove: deleteSocialLink,
        reorder: reorderSocialLinks,
      }}
    />
  );
}
