// Content engine (v2.1, improvement I08): turns each Corporate School guide into ready-to-post snippets for the SCS
// Content Calendar. Run `npm run snippets`; it writes snippets/social-snippets.csv (one row per post: guide, platform
// group, text, link). Every line comes from the guide's own title, excerpt and key takeaways, so nothing is invented.
// The editor reviews and schedules them; nothing is posted from here.
import { mkdirSync, writeFileSync } from "node:fs";
import { getAllPosts } from "../src/lib/posts";
import { SITE } from "../src/lib/site";

const csv = (v: string) => `"${v.replace(/"/g, '""')}"`;
const rows = [["guide", "use", "text", "link"].join(",")];

for (const p of getAllPosts()) {
  const link = `${SITE.url}/corporate-college/corporate-school/${p.slug}?utm_source=social&utm_medium=post&utm_campaign=corporate-school`;
  const add = (use: string, text: string) => rows.push([p.title, use, text, link].map(csv).join(","));
  add("LinkedIn / Facebook (introduction)", `${p.title}\n\n${p.excerpt}\n\nRead the guide:`);
  (p.takeaways ?? []).forEach((t, i) => add(`X / Threads / Instagram caption (takeaway ${i + 1})`, `${t}\n\nFrom our guide "${p.title}":`));
}

mkdirSync("snippets", { recursive: true });
writeFileSync("snippets/social-snippets.csv", "﻿" + rows.join("\n") + "\n");
console.log(`social-snippets: ${rows.length - 1} posts from ${getAllPosts().length} guides → snippets/social-snippets.csv`);
