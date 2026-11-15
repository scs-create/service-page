// Site navigation for v2 (docs/v2/02-DECISIONS.md §4, 05-SITE-SPEC.md §2). The service clusters for the menus are in
// navClusters.ts, so the client header does not bundle the service catalogue.

export type NavLink = { href: string; label: string };

export const PRIMARY_NAV: NavLink[] = [
  { href: "/", label: "Home" },
  { href: "/services", label: "Services" },
  { href: "/about", label: "About" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/tools", label: "Tools" },
  { href: "/clients", label: "Clients" },
  { href: "/process", label: "Process" },
  { href: "/partnership", label: "Partnership" },
  { href: "/corporate-college/corporate-school", label: "Insights" },
  { href: "/corporate-college", label: "Corporate College" },
  { href: "/contact", label: "Contact Us" },
];

// v2.1 (owner settings, 11 November 2026): eleven items on the bar; these sit beside the brand row and in the menu.
export const SECONDARY_NAV: NavLink[] = [
  { href: "/career", label: "Join us" },
  { href: "/verification", label: "Verification" },
  { href: "/search", label: "Search" },
];

export const PROPOSAL_HREF = "/contact/proposal";
export const SERVICE_FINDER_HREF = "/find-my-service";

export const COMPANY_LINKS: NavLink[] = [
  { href: "/about", label: "About" },
  { href: "/about/standards", label: "Our standards" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/verification", label: "Verification" },
  { href: "/nigeria", label: "Nigeria" },
  { href: "/tools", label: "Tools" },
  { href: "/corporate-college", label: "Corporate College" },
  { href: "/career", label: "Join us" },
  { href: "/contact", label: "Contact Us" },
];

export const POLICY_LINKS: NavLink[] = [
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/cookies", label: "Cookie Policy" },
  { href: "/terms", label: "Terms of Service" },
  { href: "/accessibility", label: "Accessibility statement" },
  { href: "/search", label: "Search" },
];

// "/" is active only on the home page; any other item is active on its own page and the pages below it.
export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  // Insights lives under Corporate College: on an Insights page only Insights is marked.
  if (href === "/corporate-college" && pathname.startsWith("/corporate-college/corporate-school")) return false;
  return pathname === href || pathname.startsWith(href + "/");
}
