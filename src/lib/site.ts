// SINGLE SOURCE OF TRUTH for verified business details.
// Header, Footer, Contact page, legal pages, JSON-LD and the sitemap all read from here.

const DOMAIN = "stephencorporateservices-scs.com";

// Google Workspace mailboxes. Who gets what:
//  contact  → default public address (header, footer, JSON-LD, CTAs) + career applications
//  sales    → consultations, assessments, training requests (all lead forms)
//  info     → information, partnerships, complaints
//  accounts → invoices and payments
//  admin    → INTERNAL ONLY (Workspace admin, hosting/CMS/analytics accounts). Never rendered on the site.
export const EMAILS = {
  admin: `admin@${DOMAIN}`,
  contact: `contact@${DOMAIN}`,
  info: `info@${DOMAIN}`,
  sales: `sales@${DOMAIN}`,
  accounts: `accounts@${DOMAIN}`,
  // No privacy@ alias exists yet, so data-protection requests use info@.
  // Create privacy@ in Google Workspace, then change ONLY this line.
  privacy: `privacy@${DOMAIN}`,
} as const;

// Shown on the Contact page ("Who to write to").
export const EMAIL_ROUTING = [
  { address: EMAILS.sales, label: "Consultations & new business" },
  { address: EMAILS.info, label: "Information, partnerships & complaints" },
  { address: EMAILS.accounts, label: "Invoices & payments" },
] as const;

export const SITE = {
  // The full name everywhere, except where space makes it impossible (then shortName "SCS"): owner decision b.
  name: "Stephen Corporate Services - SCS Ltd",
  legalName: "Stephen Corporate Services - SCS Ltd",
  // Browser tab and search-result name (owner decision, 18 October 2026).
  titleName: "Stephen Corporate Services - SCS Ltd",
  shortName: "SCS",
  tagline: "Elevate Your Company, Go Global.",
  domain: DOMAIN,
  // NEXT_PUBLIC_SITE_URL overrides the canonical URL (for example on a preview build).
  url: process.env.NEXT_PUBLIC_SITE_URL ?? `https://${DOMAIN}`,
  email: EMAILS.contact,
  phone: "+234 812 813 8222", // calls and WhatsApp (owner decision, 18 October 2026; was +234 906 403 5713)
  phoneHref: "+2348128138222",
  whatsappHref: "2348128138222", // wa.me/<number>
  // Confirmed by the client (18 October 2026): Belham Estate, Karsana. Legal pages read it from here.
  address: {
    street: "SD20 Belham Estate, Karsana",
    region: "FCT",
    city: "Abuja",
    country: "Nigeria",
    full: "SD20 Belham Estate, Karsana, FCT, Abuja, Nigeria",
  },
  linkedin: "https://www.linkedin.com/company/stephen-corporate-services/",
  threads: "https://www.threads.com/@stephen_corporate_services",
  instagram: "https://www.instagram.com/stephen_corporate_services",
  facebook: "https://web.facebook.com/profile.php?id=61593570197715",
  x: "https://x.com/SCSaccount1",
  // Discovery Call on Cal.com (free). Every "Book" call to action opens it in a new tab.
  // NEXT_PUBLIC_BOOKING_URL overrides it at build time; an empty value falls back to this default.
  bookingUrl: process.env.NEXT_PUBLIC_BOOKING_URL || "https://cal.com/support-stephen-corporate-services-scs/30min",
  academyUrl: "https://stephencorporateservicesacademy.com",
  // Owner wording (13 November 2026). Used wherever the academy is described.
  academyDescription:
    "Stephen Corporate Academy (SCA) is a versatile online academy delivering tech, digital, professional, business, entrepreneurial, and corporate education for anyone willing to grow. We equip learners of all backgrounds with practical, future-ready skills, and the discipline, resilience, intelligence, and intentionality required to create value, earn income, and design the kind of professional or corporate life they choose.",
  // CAC website only. The old deep link to the public-search portal returned 404, so visitors are given instructions instead.
  cacUrl: "https://www.cac.gov.ng",
  rc: "9041457", // SCS's own CAC registration number (confirmed by the client)
  hours: "Monday to Friday, 8:00 am to 5:00 pm WAT (UTC+1)", // from the approved v2 footer design (docs/v2/design/Footer.dc.html)
  responsePromise: "We respond within 24 hours.", // owner wording, word for word (docs/v2/02-DECISIONS.md)
} as const;

// Which build this is. Only the Cloudflare production deploy sets NEXT_PUBLIC_SITE_ENV=production; every other
// build (local, CI, previews) is treated as a preview: noindex, robots disallow, placeholders allowed.
export const IS_PRODUCTION = process.env.NEXT_PUBLIC_SITE_ENV === "production";

export const MAPS_URL =
  "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(SITE.address.full);
