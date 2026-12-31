import { HomeSections } from "@/components/home/HomeSections";
import { loadHome } from "@/lib/home-data";

// ISR: prerendered at build time, so the build needs a reachable database. 12h is a Neon compute
// budget decision, not a freshness one - admin saves publish immediately. See AGENTS.md.
export const revalidate = 43200;

export default async function Home() {
  return <HomeSections data={await loadHome()} />;
}
