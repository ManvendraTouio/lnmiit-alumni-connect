#!/usr/bin/env node
/**
 * Import the alumni entrepreneur list into data/alumni.json (the bot's database).
 *
 *   1. Open LNMIIT_Entrepreneurs_FINAL.xlsx -> File -> Save as / Download -> CSV (first sheet only)
 *   2. npm run import:alumni -- path/to/entrepreneurs.csv
 *
 * Works with the current sheet layout (#, Name, Batch, LinkedIn headline, Founder role (LinkedIn),
 * Company (your file), Location, LinkedIn URL, Found by, Note, Photo link) and with simpler sheets
 * (Name, Company, Sector, City, ...). Column names are matched loosely.
 *
 * What it does:
 *  - parses "Current: Co-Founder & CEO at Opslyft" into role + company + current/past
 *  - groups the location into a city (Gurugram/Noida/New Delhi -> Delhi NCR, etc.)
 *  - assigns a sector from keywords in the headline/company (edit SECTORS below to tune)
 *  - drops photo links (they expire) and keeps the Note column as an internal note
 */
import fs from "node:fs";
import path from "node:path";

const file = process.argv[2];
if (!file) {
  console.error("Usage: npm run import:alumni -- path/to/list.csv");
  process.exit(1);
}

function parseCSV(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

const ALIASES = {
  name: ["name", "fullname", "founder", "foundername"],
  batch: ["batch", "year", "graduationyear", "yearofgraduation", "classof"],
  branch: ["branch", "department", "dept", "programme", "program"],
  headline: ["linkedinheadline", "headline"],
  founderRole: ["founderrolelinkedin", "founderrole"],
  company: ["companyyourfile", "company", "startup", "startupname", "companyname", "venture"],
  role: ["role", "designation", "title", "position"],
  sector: ["sector", "industry", "domain", "category", "vertical"],
  location: ["location", "city", "basedin"],
  stage: ["stage", "fundingstage"],
  oneLiner: ["oneliner", "description", "about", "pitch"],
  openTo: ["opento", "interests", "canhelpwith"],
  phone: ["phone", "mobile", "whatsapp", "phonenumber", "mobilenumber"],
  email: ["email", "emailid"],
  linkedin: ["linkedinurl", "linkedin", "linkedinprofile"],
  note: ["note", "notes", "remarks"],
  consentToIntro: ["consent", "consenttointro", "optin", "introok"],
};

// Sector rules: first match wins. Tune freely.
const SECTORS = [
  ["Fintech", /\b(fintech|payments?|lending|loans?|credit|banking|insurtech|insurance|wealth|invest(ing|ment)s?|trading|ipo|capital|nbfc|upi|crypto|defi|quant)\b/i],
  ["Web3", /\b(web3|blockchain|nft|dao|decentrali[sz]ed)\b/i],
  ["Edtech", /\b(edtech|education|learning|courses?|students?|tutor|school|upskill|interviews?|career)\b/i],
  ["Health", /\b(health|healthcare|medtech|medical|clinic|pharma|wellness|fitness|mental|diagnostic|hospital|biotech)\b/i],
  ["Climate & Energy", /\b(climate|solar|energy|ev|electric vehicle|battery|sustainab\w*|carbon|green|recycl\w*|cleantech)\b/i],
  ["Agritech & Food", /\b(agri\w*|farm\w*|food|restaurant|cloud kitchen|beverage|dairy|organic)\b/i],
  ["IoT & Hardware", /\b(iot|hardware|robotics?|drones?|semiconductor|electronics|embedded|devices?|manufactur\w*|3d print\w*|wifi|networking)\b/i],
  ["Cybersecurity", /\b(security|cyber\w*|infosec|privacy)\b/i],
  ["Consumer & D2C", /\b(d2c|consumer|brand|fashion|apparel|e-?commerce|retail|beauty|jewel\w*|lifestyle|home decor|sportswear|jersey|marketplace)\b/i],
  ["Media & Content", /\b(media|content|film\w*|music|creator|podcast|anime|gaming|games?|esports|entertainment|events?|photograph\w*|studio)\b/i],
  ["Marketing & Agencies", /\b(marketing|agency|advertis\w*|branding|seo|growth|digital solutions|pr\b)/i],
  ["Mobility & Logistics", /\b(logistics|mobility|transport|last-mile|supply chain|fleet|travel|tourism|aviation)\b/i],
  ["Real Estate & Infra", /\b(real estate|proptech|construction|infra\w*|interiors?|architecture)\b/i],
  ["HR & Hiring", /\b(hr|hiring|recruit\w*|talent|staffing|jobs)\b/i],
  ["AI & SaaS", /\b(ai|a\.i\.|genai|gen ai|llm|machine learning|saas|devtools?|ai-native|agentic|ai agents?)\b/i],
  ["IT Services & Consulting", /\b(it services|software services|consult\w*|outsourc\w*|web development|app development|technologies|solutions|labs|infotech|softech|tech services)\b/i],
];

function classify(text) {
  for (const [name, re] of SECTORS) if (re.test(text)) return name;
  return "Other";
}

function cityOf(loc) {
  const l = (loc || "").toLowerCase();
  if (!l || l === "india") return "";
  if (/gurugram|gurgaon|noida|delhi|ghaziabad|faridabad/.test(l)) return "Delhi NCR";
  if (/bengaluru|bangalore/.test(l)) return "Bengaluru";
  if (/mumbai|navi mumbai|thane/.test(l)) return "Mumbai";
  if (/jaipur/.test(l)) return "Jaipur";
  if (/pune/.test(l)) return "Pune";
  if (/hyderabad/.test(l)) return "Hyderabad";
  if (/san francisco|bay area|palo alto|san jose|mountain view/.test(l)) return "SF Bay Area";
  if (/new york/.test(l)) return "New York";
  if (/london/.test(l)) return "London";
  if (/dubai/.test(l)) return "Dubai";
  if (/singapore/.test(l)) return "Singapore";
  return loc.split(",")[0].replace(/^Greater\s+|\s+(Area|Metropolitan Area|Region)$/gi, "").trim();
}

/** "Current: Co-Founder & CEO at Opslyft" -> { current: true, role: "Co-Founder & CEO", company: "Opslyft" } */
function parseFounderRole(s) {
  const m = (s || "").match(/^(Current|Past)\s*:\s*(.+?)\s+at\s+(.+)$/i);
  if (!m) return { current: null, role: "", company: "" };
  const company = m[3].split(/\s+[-–|]\s+/)[0].trim(); // "Octo - Engineering Issues to PRs" -> "Octo"
  return { current: /^current/i.test(m[1]), role: m[2].trim(), company };
}

const norm = (s) => s.toLowerCase().replace(/[^a-z]/g, "");
const [header, ...data] = parseCSV(fs.readFileSync(file, "utf8").replace(/^﻿/, ""));
const colOf = {};
header.forEach((h, i) => {
  const n = norm(h);
  for (const [field, names] of Object.entries(ALIASES)) if (names.includes(n) && colOf[field] === undefined) colOf[field] = i;
});
console.log("Matched columns:", Object.fromEntries(Object.entries(colOf).map(([f, i]) => [f, header[i]])));

const get = (r, f) => (colOf[f] === undefined ? "" : String(r[colOf[f]] ?? "").trim());
const seen = new Map();
for (const r of data) {
  const name = get(r, "name");
  if (!name) continue;
  const fr = parseFounderRole(get(r, "founderRole"));
  const company = get(r, "company") || fr.company;
  const role = get(r, "role") || fr.role || "Founder";
  const headline = get(r, "headline");
  const batchRaw = get(r, "batch");
  const batch = /^Y\d{2}$/i.test(batchRaw) ? batchRaw.toUpperCase() : batchRaw.match(/\d{4}/) ? `Y${batchRaw.match(/\d{4}/)[0].slice(2)}` : "";
  const sector = get(r, "sector") || (classify(`${company} ${role}`) !== "Other" ? classify(`${company} ${role}`) : classify(headline));
  const key = `${name}|${company}`.toLowerCase();
  if (seen.has(key)) continue;
  const consentRaw = get(r, "consentToIntro").toLowerCase();
  seen.set(key, {
    id: `fnd-${String(seen.size + 1).padStart(3, "0")}`,
    name: name.replace(/\s*\((he|she|they)\/\w+\)\s*/gi, " ").trim(),
    batch,
    branch: get(r, "branch"),
    company: company === "Stealth Startup" ? "Stealth startup" : company,
    role,
    current: fr.current ?? true,
    sector,
    sectorAuto: !get(r, "sector"), // true = guessed from LinkedIn text; review in the directory
    city: cityOf(get(r, "location")),
    location: get(r, "location"),
    stage: get(r, "stage"),
    headline,
    oneLiner: get(r, "oneLiner"),
    openTo: get(r, "openTo").split(/[;,/|]/).map((s) => s.trim().toLowerCase()).filter(Boolean),
    phone: get(r, "phone").replace(/[^\d+]/g, ""),
    email: get(r, "email"),
    linkedin: get(r, "linkedin"),
    note: get(r, "note"),
    // No consent column in the sheet -> listed by default. Run an opt-in round before a wide launch.
    consentToIntro: consentRaw ? /^(y|yes|true|1|ok)/.test(consentRaw) : true,
  });
}

const alumni = [...seen.values()];
const out = { _note: `Imported from ${path.basename(file)} on ${new Date().toISOString().slice(0, 10)}`, alumni };
fs.writeFileSync(new URL("../data/alumni.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");

const by = (k) => Object.entries(alumni.reduce((m, a) => ((m[a[k] || "(blank)"] = (m[a[k] || "(blank)"] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);
console.log(`Wrote ${alumni.length} alumni to data/alumni.json`);
console.log("By sector:", by("sector"));
console.log("Top cities:", by("city").slice(0, 10));
console.log("Current founders:", alumni.filter((a) => a.current).length, "· past:", alumni.filter((a) => !a.current).length);
