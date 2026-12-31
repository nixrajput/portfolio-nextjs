import { PROFILES, SITE } from "@/lib/seo/site";
import { getFaqs } from "@/lib/queries";

export const dynamic = "force-static";

export async function GET() {
  const faqs = await getFaqs();
  const body = `# ${SITE.name}

> ${SITE.description}

## Identity

- Name: Nikhil Rajput (nixrajput)
- Role: Software Development Engineer & AI Lead
- Based in: India
- Founder of: NixLab

## Links

${PROFILES.map((p) => `- [${p.name}](${p.url})`).join("\n")}
- [Website](${SITE.url})

## FAQ

${faqs.map((f) => `### ${f.question}\n${f.answer}`).join("\n\n")}

See ${SITE.url}/llms-full.txt for the full profile.
`;

  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
