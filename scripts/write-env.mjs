#!/usr/bin/env node
/**
 * Amplify build step: copy this app's environment variables into .env.production,
 * because Amplify's Next.js runtime only sees variables written there at build time.
 * Values are quoted and "$" is escaped, so passwords with #, $, spaces or quotes survive.
 */
import fs from "node:fs";

const KEYS = /^(WHATSAPP_|GRAPH_API_VERSION$|PUBLIC_BASE_URL$|ADMIN_KEY$)/;
const lines = [];
for (const [k, raw] of Object.entries(process.env)) {
  if (!KEYS.test(k) || raw === undefined) continue;
  const v = raw.replace(/\$/g, "\\$"); // stop ${...} expansion
  const q = !v.includes("'") ? "'" : !v.includes('"') ? '"' : "`";
  lines.push(`${k}=${q}${v}${q}`);
}
fs.writeFileSync(".env.production", lines.join("\n") + "\n");
console.log("Wrote .env.production with:", lines.map((l) => l.split("=")[0]).join(", ") || "(nothing)");
