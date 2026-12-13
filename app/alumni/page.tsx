import { findFounders, listAlumni, listCities, listSectors } from "@/lib/db";

export const dynamic = "force-dynamic";

type SP = { sector?: string; city?: string; q?: string; past?: string };

export default async function AlumniPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const all = listAlumni();
  let rows = findFounders({ sector: sp.sector, city: sp.city, text: sp.q });
  if (sp.past !== "1") rows = rows.filter((a) => a.current);
  const link = (patch: Partial<SP>) => {
    const p = new URLSearchParams({ ...sp, ...patch } as Record<string, string>);
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return `/alumni?${p}`;
  };

  return (
    <>
      <h1>Founder directory</h1>
      <p className="sub">
        {all.length} alumni founders from <i>LNMIIT_Entrepreneurs_FINAL.xlsx</i> — the database the WhatsApp bot reads from. Users see name, batch,
        role, company, city and headline; contact details and notes stay here, and intros go through the alumni office.
      </p>

      <form className="card" style={{ display: "flex", gap: 10, alignItems: "end", flexWrap: "wrap", marginBottom: 14 }}>
        <div style={{ flex: "2 1 220px" }}>
          <label>Search</label>
          <input name="q" defaultValue={sp.q} placeholder="Name, company, keyword…" />
        </div>
        <div style={{ flex: "1 1 160px" }}>
          <label>City</label>
          <select name="city" defaultValue={sp.city ?? ""}>
            <option value="">Any</option>
            {listCities().map((c) => (
              <option key={c.city} value={c.city}>{c.city} ({c.count})</option>
            ))}
          </select>
        </div>
        <div style={{ flex: "1 1 160px" }}>
          <label>Sector</label>
          <select name="sector" defaultValue={sp.sector ?? ""}>
            <option value="">Any</option>
            {listSectors().map((s) => (
              <option key={s.sector} value={s.sector}>{s.sector} ({s.count})</option>
            ))}
          </select>
        </div>
        <label style={{ display: "flex", gap: 6, alignItems: "center", margin: "0 0 10px" }}>
          <input type="checkbox" name="past" value="1" defaultChecked={sp.past === "1"} style={{ width: "auto" }} /> Include past ventures
        </label>
        <button className="primary" style={{ marginTop: 0 }}>Filter</button>
        <a href="/alumni" className="meta" style={{ marginBottom: 10 }}>Reset</a>
      </form>

      <p className="meta">Showing {rows.length}{sp.past === "1" ? "" : " current"} founders. <a href={link({ past: sp.past === "1" ? "" : "1" })}>{sp.past === "1" ? "Hide" : "Show"} past ventures</a></p>

      <table>
        <thead>
          <tr>
            <th>Name</th><th>Venture</th><th>Sector</th><th>Batch</th><th>City</th><th>LinkedIn</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a.id}>
              <td>
                <b>{a.name}</b>
                {a.note && <div className="meta" title={a.note}>📝 {a.note.length > 60 ? a.note.slice(0, 59) + "…" : a.note}</div>}
              </td>
              <td>
                {a.current ? "" : <span className="pill" style={{ marginRight: 6 }}>past</span>}
                {a.role}
                {a.company && <> at <b>{a.company}</b></>}
                {a.headline && <div className="meta">{a.headline.length > 110 ? a.headline.slice(0, 109) + "…" : a.headline}</div>}
              </td>
              <td>
                {a.sector}
                {a.sectorAuto && <div className="meta">auto</div>}
              </td>
              <td>{a.batch || "—"}</td>
              <td>{a.city || "—"}</td>
              <td>{a.linkedin ? <a href={a.linkedin} target="_blank" rel="noreferrer">Profile ↗</a> : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
