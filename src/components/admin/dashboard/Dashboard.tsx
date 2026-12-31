import Link from "next/link";
import { ArrowRight, EyeOff } from "lucide-react";
import ArtMotion from "@/components/art/ArtMotion";
import ProjectArt from "@/components/art/ProjectArt";
import { Num } from "@/components/motion/Num";
import type { DashboardData } from "@/lib/dashboard";
import { pluralize } from "@/utils/plural";
import { Needs } from "./Needs";
import "@/styles/admin-dashboard.css";

export function Dashboard({ data }: { data: DashboardData }) {
  const { words, bare, bareCount, picks, tally } = data;
  return (
    <ArtMotion>
      <p className="label">
        <span>
          {words.length ? (
            <>
              <b>{words.length}</b>
              <span>waiting for you</span>
            </>
          ) : (
            "Everything is done"
          )}
        </span>
        <i />
      </p>
      <header className="top-line">
        <div>
          <h1 tabIndex={-1}>Dashboard</h1>
          <p>What needs you, and what is on your site.</p>
        </div>
      </header>

      <Needs words={words}>
        {bareCount ? (
          <section className="bare">
            <h2>{pluralize(bareCount, "project")} without a picture</h2>
            <p className="soft">Until you choose one, your site shows a drawing by kind.</p>
            <ul>
              {bare.map((p) => (
                <li key={p.repo} data-card={p.repo}>
                  <ProjectArt {...p} sizes="104px" />
                  <div>
                    <div className="line">
                      <b>{p.title}</b>
                      {p.hidden ? (
                        <span className="tag quiet">
                          <EyeOff className="i" aria-hidden />
                          Hidden
                        </span>
                      ) : null}
                    </div>
                    <Link
                      className="link wet"
                      href={`/admin/projects/${p.repo}`}
                      aria-label={`Choose a picture for ${p.title}`}
                    >
                      Choose a picture
                      <ArrowRight className="i" aria-hidden />
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </Needs>

      <section className="part">
        <h2>What is on your site</h2>
        <div className="tally">
          {tally.map(({ href, label, n, sub }) => (
            <Link key={href} className="wet" href={href}>
              <b>
                <Num value={n} />
              </b>{" "}
              <span className="l">{label}</span> <small>{sub}</small>
            </Link>
          ))}
        </div>
      </section>

      <section className="part">
        <div className="head-line">
          <h2>Your top picks, in this order</h2>
          <Link className="link wet" href="/admin/projects">
            Change them
            <ArrowRight className="i" aria-hidden />
          </Link>
        </div>
        {picks.length ? (
          <div className="shelf">
            {picks.map((p, i) => (
              <Link
                key={p.repo}
                href={`/admin/projects/${p.repo}`}
                aria-label={`${i + 1} ${p.title}`}
                data-card={p.repo}
              >
                <ProjectArt {...p} sizes="(min-width: 760px) 25vw, 50vw" />
                <small>{i + 1}</small> {p.title}
              </Link>
            ))}
          </div>
        ) : (
          <p className="soft">You have no top picks yet. Choose them on the projects page.</p>
        )}
      </section>
    </ArtMotion>
  );
}
