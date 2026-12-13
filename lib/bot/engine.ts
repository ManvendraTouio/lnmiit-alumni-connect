/**
 * The bot. Pure logic: (incoming message) -> (messages to send).
 * Used by BOTH the real WhatsApp webhook and the simulator, so what you test
 * in the simulator is exactly what users get.
 *
 * No session state: every button / list row carries its own id
 * (e.g. "f:city:Jaipur:2" = founders in Jaipur, page 2), which suits serverless hosting.
 *
 * Wording follows the "LNMIIT Alumni Network on WhatsApp" design prototype.
 */
import {
  findFounders,
  getAlumnus,
  getAssociation,
  getStudentRep,
  listCities,
  listSectors,
  listStudentReps,
  logIntroRequest,
  type Alumnus,
} from "@/lib/db";
import type { Ctx, Incoming, Outgoing } from "./types";

const cut = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).trimEnd() + "…");
const GREETINGS = /^(hi+|hello|hey+|hii+|namaste|start|menu|home|hola)\b/i;
const MENU_BTN = { id: "menu", title: "Main menu" };
const PERSON_BTN = { id: "help", title: "Talk to a person" };
const PAGE = 9; // 9 people + 1 "More" row = WhatsApp's 10-row list limit
const FOOTER = "Type menu anytime · help for a person";

export function mainMenu(ctx: Ctx): Outgoing {
  const first = ctx.name?.split(" ")[0];
  return {
    kind: "buttons",
    headerImage: "/img/welcome.png",
    body: `Hi${first ? " " + first : ""} 👋 Welcome to the *LNMIIT Alumni Network*.\n\nWho would you like to connect with today?`,
    footer: FOOTER,
    buttons: [
      { id: "m:reps", title: "Student Reps" },
      { id: "m:assoc", title: "Alumni Association" },
      { id: "m:founders", title: "Founder Network" },
    ],
  };
}

export function handle(msg: Incoming, ctx: Ctx): Outgoing[] {
  if (msg.kind === "text") {
    const t = msg.text.trim();
    if (GREETINGS.test(t)) return [mainMenu(ctx)];
    if (/^list me\b/i.test(t)) return handle({ kind: "reply", id: "optin:yes" }, ctx);
    if (/^(help|human|person|agent)\b/i.test(t)) return handle({ kind: "reply", id: "help" }, ctx);
    if (/^stop\b/i.test(t))
      return [{ kind: "text", text: "Understood — you won't get updates from us. Send *hi* anytime if you change your mind." }];
    // Anything else = founder search ("fintech", "Jaipur", a name or company)
    if (t.length >= 3) {
      const hits = findFounders({ text: t });
      if (hits.length) return [foundersList(hits, `“${cut(t, 24)}”`, `f:q:${cut(t, 40)}`, 1)];
      return [
        {
          kind: "buttons",
          body: `I couldn't find a founder matching “${cut(t, 40)}”. Try a company, a city or a word like *fintech*.`,
          buttons: [{ id: "m:founders", title: "Founder Network" }, MENU_BTN, PERSON_BTN],
        },
      ];
    }
    return [mainMenu(ctx)];
  }

  // Template quick-reply buttons arrive with their button text as payload.
  const byTitle: Record<string, string> = {
    "student reps": "m:reps",
    "alumni association": "m:assoc",
    "founder network": "m:founders",
    "main menu": "menu",
    "yes, list me": "optin:yes",
    "not now": "optin:no",
  };
  const id = byTitle[msg.id.toLowerCase()] ?? msg.id;
  if (id === "menu") return [mainMenu(ctx)];

  // ---------- Founder opt-in replies (from the founder_network_optin template) ----------
  if (id === "optin:yes" || id === "optin:no") {
    console.log("[founder-optin]", JSON.stringify({ waId: ctx.waId, name: ctx.name, answer: id, at: new Date().toISOString() }));
    return [
      {
        kind: "buttons",
        body:
          id === "optin:yes"
            ? "Thank you! You're now listed in the LNMIIT Founder Network. We'll always ask you before sharing your details with anyone."
            : "No problem — you won't be listed. You can change your mind anytime by replying *list me*.",
        buttons: [MENU_BTN],
      },
    ];
  }

  // ---------- A person ----------
  if (id === "help") {
    const r = logIntroRequest({ fromWaId: ctx.waId, fromName: ctx.name, targetType: "help", targetId: "office", targetName: "Alumni Office" });
    return [
      {
        kind: "buttons",
        body: `I've let the *Alumni Office* know. A person will reply here, usually within 1 working day.\nRef *${r.id}*`,
        buttons: [MENU_BTN],
      },
    ];
  }

  // ---------- Student representatives ----------
  if (id === "m:reps") {
    return [
      {
        kind: "list",
        header: "Student Representatives",
        body: "Pick a student representative to connect with. I'll pass your request on — your number is only shared if they agree.",
        button: "See reps",
        footer: FOOTER,
        sections: [
          {
            title: "Current reps",
            rows: listStudentReps()
              .slice(0, 10)
              .map((r) => ({ id: `rep:${r.id}`, title: cut(r.name, 24), description: cut([r.role, r.branch, r.batch].filter(Boolean).join(" · "), 72) })),
          },
        ],
      },
    ];
  }
  if (id.startsWith("rep:")) {
    const rep = getStudentRep(id.slice(4));
    if (!rep) return [mainMenu(ctx)];
    return [
      {
        kind: "buttons",
        body: `*${rep.name}*\n${rep.role}${rep.branch ? `\n${rep.branch} · Batch of ${rep.batch ?? "—"}` : ""}\n\nWould you like me to connect you?`,
        buttons: [{ id: `intro:rep:${rep.id}`, title: "Request connect" }, { id: "m:reps", title: "Other reps" }, MENU_BTN],
      },
    ];
  }

  // ---------- Alumni association ----------
  if (id === "m:assoc") {
    const a = getAssociation();
    const bearers = a.officeBearers.map((b) => `• ${b.name} — ${b.role}`).join("\n");
    return [
      {
        kind: "buttons",
        headerImage: "/img/association.png",
        body: cut(`*${a.name}*\n${a.about}\n\n*Office bearers*\n${bearers}`, 1024),
        footer: FOOTER,
        buttons: [{ id: "intro:assoc:team", title: "Talk to the team" }, MENU_BTN],
      },
    ];
  }

  // ---------- Founder network ----------
  if (id === "m:founders") {
    const n = findFounders({}).length;
    return [
      {
        kind: "buttons",
        headerImage: "/img/founders.png",
        body: `*${n} LNMIIT alumni* have founded companies. How would you like to find them?\n\nYou can also just type a company, a city or a word like *fintech*.`,
        footer: FOOTER,
        buttons: [
          { id: "f:cities", title: "By city" },
          { id: "f:sectors", title: "By sector" },
          MENU_BTN,
        ],
      },
    ];
  }
  if (id === "f:cities") {
    const cities = listCities();
    return [
      {
        kind: "list",
        header: "Founders by city",
        body: "Where should they be based?",
        button: "Choose a city",
        sections: [
          {
            title: "Cities",
            rows: cities.slice(0, 10).map((c) => ({ id: `f:city:${c.city}:1`, title: cut(c.city, 24), description: `${c.count} founders` })),
          },
        ],
      },
    ];
  }
  if (id === "f:sectors") {
    const sectors = listSectors();
    return [
      {
        kind: "list",
        header: "Founders by sector",
        body: "Sectors are grouped from LinkedIn profiles, so a few may be off. Pick one:",
        button: "Choose a sector",
        sections: [
          {
            title: "Sectors",
            rows: sectors.slice(0, 10).map((s) => ({ id: `f:sector:${s.sector}:1`, title: cut(s.sector, 24), description: `${s.count} founders` })),
          },
        ],
      },
    ];
  }
  const paged = id.match(/^f:(city|sector|q):(.+):(\d+)$/);
  if (paged) {
    const [, kind, value, page] = paged;
    const list = kind === "city" ? findFounders({ city: value }) : kind === "sector" ? findFounders({ sector: value }) : findFounders({ text: value });
    return [foundersList(list, kind === "q" ? `“${value}”` : value, `f:${kind}:${value}`, Number(page))];
  }
  if (id.startsWith("f:open:")) {
    const f = getAlumnus(id.slice("f:open:".length));
    if (!f) return [mainMenu(ctx)];
    return [founderCard(f)];
  }

  // ---------- Intro requests (contact details are never shared without consent) ----------
  if (id.startsWith("intro:")) {
    const [, type, targetId] = id.split(":");
    let targetName = "the Alumni Association team";
    let targetType: "founder" | "studentRep" | "association" = "association";
    if (type === "founder") {
      targetType = "founder";
      targetName = getAlumnus(targetId)?.name ?? "the founder";
    } else if (type === "rep") {
      targetType = "studentRep";
      targetName = getStudentRep(targetId)?.name ?? "the student rep";
    }
    const r = logIntroRequest({ fromWaId: ctx.waId, fromName: ctx.name, targetType, targetId, targetName });
    const body =
      targetType === "association"
        ? `Done — the *Alumni Association* team will reply here, usually within 1 working day.\nRef *${r.id}*`
        : `I've asked *${targetName}* privately whether they'd like to connect. I'll only share contact details if they agree — usually within 3 days.\nRef *${r.id}*`;
    return [{ kind: "buttons", body, buttons: [MENU_BTN] }];
  }

  return [mainMenu(ctx)];
}

function founderCard(f: Alumnus): Outgoing {
  const lines = [
    `*${f.name}*${f.batch ? ` · ${f.batch}` : ""}`,
    `${f.current ? "" : "Past: "}${f.role}${f.company ? ` at *${f.company}*` : ""}`,
    [f.sector !== "Other" ? f.sector : "", f.city].filter(Boolean).join(" · "),
  ];
  const about = f.oneLiner || f.headline;
  if (about) lines.push("", cut(about, 300));
  return {
    kind: "buttons",
    body: lines.filter((l, i) => l || i > 2).join("\n"),
    buttons: [{ id: `intro:founder:${f.id}`, title: "Request intro" }, { id: "m:founders", title: "More founders" }, MENU_BTN],
  };
}

function foundersList(founders: Alumnus[], label: string, baseId: string, page: number): Outgoing {
  if (!founders.length)
    return { kind: "buttons", body: `No founders found for ${label} yet.`, buttons: [{ id: "m:founders", title: "Founder Network" }, MENU_BTN] };
  const start = (page - 1) * PAGE;
  const slice = founders.slice(start, start + PAGE);
  const hasMore = founders.length > start + PAGE;
  const rows = slice.map((f) => ({
    id: `f:open:${f.id}`,
    title: cut(f.name, 24),
    description: cut([f.company || "Stealth", f.batch, f.city].filter(Boolean).join(" · "), 72),
  }));
  if (hasMore) rows.push({ id: `${baseId}:${page + 1}`, title: "More founders →", description: `${founders.length - start - PAGE} more` });
  return {
    kind: "list",
    header: cut(`Founders · ${label}`, 60),
    body: `${founders.length} founder${founders.length > 1 ? "s" : ""}${page > 1 ? ` (page ${page})` : ""}. Tap one to see more and request an introduction.`,
    button: "See founders",
    footer: FOOTER,
    sections: [{ title: cut(label.replace(/[“”]/g, ""), 24), rows }],
  };
}
