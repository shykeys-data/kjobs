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
  /** True for remote jobs (place then reads "Remote" / "À distance"). */
  remote: boolean;
  salary: string;
  source: string;
  posted: string;
  postedIso: string;
  addedIso: string;
}

export interface CountryOption {
  iso2: string;
  /** In the page's language: "Senegal" / "Sénégal". */
  name: string;
  slug: string;
  /** "in/to" form: "Senegal" in English, "au Sénégal" in French. */
  in: string;
  /** With its article: "Senegal" / "le Sénégal". */
  the: string;
}
