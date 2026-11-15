// The kind of authority behind each agency code in src/content/regulators.json (CEO, 15 November 2026: the tools
// and sector pages speak to organisations anywhere, so they name the kind of authority; the Nigerian agencies stay
// available in a closed "In Nigeria" note and on /nigeria).
export const AUTHORITY_TYPE: Record<string, string> = {
  CAC: "Company registry",
  NRS: "National tax authority",
  SIRS: "State or local tax authority",
  NDPC: "Data protection authority",
  SEC: "Securities regulator",
  FRCN: "Financial reporting regulator",
  CBN: "Central bank or financial services regulator",
  NAICOM: "Insurance regulator",
  PENCOM: "Pensions regulator",
  ITF: "Workforce training levy body",
  NSITF: "Employee compensation and social insurance body",
  NAFDAC: "Food and drug regulator",
  SON: "Standards body",
  LANDS: "Planning and land authorities",
};
export const authorityType = (code: string) => AUTHORITY_TYPE[code] ?? "Sector regulator";
export const authorityTypes = (codes: string[]) => [...new Set(codes.map(authorityType))];
