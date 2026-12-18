/** Plain data the server hands to components. Nothing here imports server code. */

export interface BadgeVM {
  label: string;
  bg: string;
  fg: string;
}

export interface CardVM {
  id: number;
  path: string;
  title: string;
  company: string;
  companyPath: string | null;
  verified: boolean;
  initial: string;
  logoBg: string;
  logoUrl: string | null;
  badge: BadgeVM;
  type: string;
  place: string;
  salary: string;
  source: string;
  posted: string;
  postedIso: string;
  addedIso: string;
}

export interface CountryOption {
  iso2: string;
  name: string;
  slug: string;
}
