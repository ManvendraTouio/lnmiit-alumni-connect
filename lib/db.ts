/**
 * Internal database layer.
 *
 * Today: reads JSON files in /data (bundled at build time) and keeps intro
 * requests in memory. Everything else in the app talks ONLY to the functions
 * below, so swapping this file for DynamoDB (or Postgres) later changes nothing
 * in the bot, the webhook or the UI.
 */
import alumniFile from "@/data/alumni.json";
import networkFile from "@/data/network.json";

export type Alumnus = {
  id: string;
  name: string;
  batch: string; // "Y12" = joined LNMIIT in 2012; "" if unknown
  branch: string;
  company: string;
  role: string;
  current: boolean; // false = past venture
  sector: string;
  sectorAuto?: boolean; // true = guessed from LinkedIn text
  city: string;
  location?: string;
  stage: string;
  headline?: string;
  oneLiner: string;
  openTo: string[];
  phone: string;
  email: string;
  linkedin: string;
  note?: string; // internal only, never sent to users
  consentToIntro: boolean;
};

/** Someone users may contact directly. phone = international digits, e.g. 918209243472 ("" = not shared yet). */
export type Person = { id: string; name: string; role: string; batch?: string; branch?: string; phone?: string };

/**
 * An alumni chapter (city group). joinMode:
 *  "open"     -> the bot gives the group invite link straight away (needs inviteLink)
 *  "approval" -> the bot sends the person to the chapter coordinator, who checks they're an alum and adds them
 */
export type Chapter = { id: string; name: string; region: string; coordinatorId: string; inviteLink: string; joinMode: "open" | "approval" };

export type IntroRequest = {
  id: string; // also the reference shown to the user, e.g. IN-4K2F

  at: string;
  fromWaId: string;
  fromName?: string;
  targetType: "founder" | "studentRep" | "association" | "help" | "chapter";
  category?: string;
  text?: string;
  targetId: string;
  targetName: string;
  status: "new" | "sent" | "done";
};

const alumni = ((alumniFile as unknown) as { alumni: Alumnus[] }).alumni
  .slice()
  .sort((a, b) => Number(b.current) - Number(a.current) || a.name.localeCompare(b.name));
const network = networkFile as {
  studentReps: Person[];
  chapters?: Chapter[];
  association: { name: string; about: string; officeBearers: Person[]; website: string };
};

// ---- Alumni / founder network ----
export function listAlumni(): Alumnus[] {
  return alumni;
}

/** Sectors with at least one founder who agreed to intros, most populated first. */
export function listSectors(): { sector: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const a of alumni) {
    if (!a.consentToIntro) continue;
    counts.set(a.sector, (counts.get(a.sector) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([sector, count]) => ({ sector, count }))
    .sort((x, y) => Number(x.sector === "Other") - Number(y.sector === "Other") || y.count - x.count || x.sector.localeCompare(y.sector));
}

/** Cities with founders, most populated first ("" = unknown is left out). */
export function listCities(): { city: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const a of alumni) if (a.consentToIntro && a.city) counts.set(a.city, (counts.get(a.city) ?? 0) + 1);
  return [...counts.entries()].map(([city, count]) => ({ city, count })).sort((x, y) => y.count - x.count || x.city.localeCompare(y.city));
}

export function findFounders(q: { sector?: string; city?: string; openTo?: string; text?: string }): Alumnus[] {
  const t = q.text?.toLowerCase();
  return alumni.filter(
    (a) =>
      a.consentToIntro &&
      (!q.sector || a.sector === q.sector) &&
      (!q.city || a.city === q.city) &&
      (!q.openTo || a.openTo.includes(q.openTo)) &&
      (!t || [a.name, a.company, a.sector, a.oneLiner, a.headline ?? "", a.city, a.location ?? ""].join(" ").toLowerCase().includes(t))
  );
}

export function getAlumnus(id: string): Alumnus | undefined {
  return alumni.find((a) => a.id === id);
}

// ---- Student reps & association ----
export function listStudentReps(): Person[] {
  return network.studentReps;
}
export function getStudentRep(id: string): Person | undefined {
  return network.studentReps.find((r) => r.id === id);
}
export function listChapters(): Chapter[] {
  return network.chapters ?? [];
}
export function getChapter(id: string): Chapter | undefined {
  return listChapters().find((c) => c.id === id);
}
/** Anyone with a public contact role: club coordinators + LAA office bearers. */
export function getContact(id: string): Person | undefined {
  return [...network.studentReps, ...network.association.officeBearers].find((p) => p.id === id);
}
export function getAssociation() {
  return network.association;
}

// ---- Intro requests (in memory for now -> DynamoDB next) ----
const g = globalThis as unknown as { __intros?: IntroRequest[] };
g.__intros ??= [];

export function logIntroRequest(r: Omit<IntroRequest, "id" | "at" | "status">): IntroRequest {
  const req: IntroRequest = {
    ...r,
    id: `${{ help: "HP", chapter: "CH" }[r.targetType as string] ?? "IN"}-${Date.now().toString(36).slice(-4).toUpperCase()}`,
    at: new Date().toISOString(),
    status: "new",
  };
  g.__intros!.unshift(req);
  // Also goes to CloudWatch logs on Amplify, so nothing is lost while storage is in memory.
  console.log("[intro-request]", JSON.stringify(req));
  return req;
}

export function listIntroRequests(): IntroRequest[] {
  return g.__intros!;
}
