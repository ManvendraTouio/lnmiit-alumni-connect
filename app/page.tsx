import Link from "next/link";
import SendPanel from "@/components/SendPanel";
import IntroPanel from "@/components/IntroPanel";
import WebhookPanel from "@/components/WebhookPanel";
import ConnectionPanel from "@/components/ConnectionPanel";
import { getAssociation, listSectors, listStudentReps, findFounders } from "@/lib/db";
import { isConfigured } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export default function Dashboard() {
  const reps = listStudentReps();
  const assoc = getAssociation();
  const sectors = listSectors();
  const founders = findFounders({});

  return (
    <>
      <h1>Dashboard</h1>
      <p className="sub">Send WhatsApp messages and manage the three networks the bot connects people to.</p>
      {!isConfigured() && (
        <div className="banner">
          WhatsApp isn&apos;t connected yet, so real sending is off. Everything works in the{" "}
          <Link href="/simulator">simulator</Link>. Add the environment variables from <code>.env.example</code> to go live.
        </div>
      )}

      <div className="grid" style={{ marginBottom: 18 }}>
        <SendPanel />
        <WebhookPanel />
        <ConnectionPanel />
        <IntroPanel />
      </div>

      <div className="grid">
        <section className="card">
          <h2>Student Representatives <span className="pill">{reps.length}</span></h2>
          <p className="hint">Shown when a user taps “Student Reps”.</p>
          <ul className="list">
            {reps.map((r) => (
              <li key={r.id}>
                <span>{r.name}</span>
                <span className="meta">{r.role}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <h2>Alumni Association <span className="pill">{assoc.officeBearers.length}</span></h2>
          <p className="hint">{assoc.about}</p>
          <ul className="list">
            {assoc.officeBearers.map((b) => (
              <li key={b.id}>
                <span>{b.name}</span>
                <span className="meta">{b.role}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <h2>Founder Network <span className="pill">{founders.length}</span></h2>
          <p className="hint">From the LNMIIT entrepreneurs sheet. Sectors are guessed from LinkedIn; check them in the directory.</p>
          <ul className="list">
            {sectors.slice(0, 8).map((s) => (
              <li key={s.sector}>
                <span>{s.sector}</span>
                <span className="meta">{s.count}</span>
              </li>
            ))}
          </ul>
          <p className="note">
            <Link href="/alumni">Open the full directory →</Link>
          </p>
        </section>
      </div>
    </>
  );
}
