import { CLUSTERS, SERVICES } from "@/content/v2/catalogue";
import { AUDIENCES } from "@/content/v2/pages";
import { getAllPosts } from "@/lib/posts";
import { SITE } from "@/lib/site";

export const dynamic = "force-static";

// /llms.txt (v2.1, improvement I13): a plain summary of the site for AI assistants and search tools, built from the
// same content as the pages, so it can never say something the site does not.
export function GET() {
  const u = (path: string) => `${SITE.url}${path}`;
  const lines = [
    `# ${SITE.titleName}`,
    "",
    `> ${SITE.titleName} (RC ${SITE.rc}) is a business support and corporate services company serving organisations worldwide. It is not a law firm and does not give legal advice. ${SITE.responsePromise}`,
    "",
    `Contact: ${SITE.email} · ${SITE.phone} (phone and WhatsApp) · Book a Discovery Call: ${SITE.bookingUrl}`,
    "Fee amounts and delivery timelines are not published; each engagement is scoped in a written proposal.",
    "",
    "## Start here",
    `- [Services](${u("/services")}): ${SERVICES.length} services in ${CLUSTERS.length} areas`,
    `- [Partnership](${u("/partnership")}): the SCS Business Support Partnership`,
    `- [Process](${u("/process")}): the six steps and the SCS Enterprise Scale System`,
    `- [Portfolio](${u("/portfolio")}): client work that can be checked on the public register`,
    `- [Verification](${u("/verification")}): registration records`,
    `- [Contact](${u("/contact")})`,
    "",
    "## Service areas",
    ...CLUSTERS.map((c) => `- [${c.name}](${u(c.path)}): ${c.summary}`),
    "",
    "## Who SCS works with",
    ...AUDIENCES.map((a) => `- [${a.name}](${u(`/clients/${a.slug}`)}): ${a.lead}`),
    "",
    "## Guides (Corporate School)",
    ...getAllPosts().map((p) => `- [${p.title}](${u(`/corporate-college/corporate-school/${p.slug}`)})`),
    "",
  ];
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
