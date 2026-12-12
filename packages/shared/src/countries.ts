/**
 * The 54 African countries Korrect Jobs covers, plus the order used when a
 * visitor's country is unknown or outside Africa.
 */
export interface Country {
  /** ISO 3166-1 alpha-2 code, upper case. */
  iso2: string;
  name: string;
  /** URL slug for hubs, e.g. /remote-jobs/kenya */
  slug: string;
  demonym: string;
  /** Other names people write in job posts. Matched case-insensitively. */
  aliases: readonly string[];
}

export const AFRICAN_COUNTRIES: readonly Country[] = [
  { iso2: 'DZ', name: 'Algeria', slug: 'algeria', demonym: 'Algerian', aliases: [] },
  { iso2: 'AO', name: 'Angola', slug: 'angola', demonym: 'Angolan', aliases: [] },
  { iso2: 'BJ', name: 'Benin', slug: 'benin', demonym: 'Beninese', aliases: [] },
  { iso2: 'BW', name: 'Botswana', slug: 'botswana', demonym: 'Motswana', aliases: [] },
  { iso2: 'BF', name: 'Burkina Faso', slug: 'burkina-faso', demonym: 'Burkinabè', aliases: [] },
  { iso2: 'BI', name: 'Burundi', slug: 'burundi', demonym: 'Burundian', aliases: [] },
  { iso2: 'CV', name: 'Cabo Verde', slug: 'cabo-verde', demonym: 'Cabo Verdean', aliases: ['Cape Verde'] },
  { iso2: 'CM', name: 'Cameroon', slug: 'cameroon', demonym: 'Cameroonian', aliases: [] },
  { iso2: 'CF', name: 'Central African Republic', slug: 'central-african-republic', demonym: 'Central African', aliases: [] },
  { iso2: 'TD', name: 'Chad', slug: 'chad', demonym: 'Chadian', aliases: [] },
  { iso2: 'KM', name: 'Comoros', slug: 'comoros', demonym: 'Comorian', aliases: [] },
  { iso2: 'CG', name: 'Republic of the Congo', slug: 'republic-of-the-congo', demonym: 'Congolese', aliases: ['Congo-Brazzaville', 'Congo Brazzaville'] },
  { iso2: 'CD', name: 'DR Congo', slug: 'dr-congo', demonym: 'Congolese', aliases: ['Democratic Republic of the Congo', 'DRC', 'Congo-Kinshasa'] },
  { iso2: 'CI', name: "Côte d'Ivoire", slug: 'cote-d-ivoire', demonym: 'Ivorian', aliases: ['Ivory Coast', "Cote d'Ivoire", 'Cote dIvoire'] },
  { iso2: 'DJ', name: 'Djibouti', slug: 'djibouti', demonym: 'Djiboutian', aliases: [] },
  { iso2: 'EG', name: 'Egypt', slug: 'egypt', demonym: 'Egyptian', aliases: ['Cairo'] },
  { iso2: 'GQ', name: 'Equatorial Guinea', slug: 'equatorial-guinea', demonym: 'Equatoguinean', aliases: [] },
  { iso2: 'ER', name: 'Eritrea', slug: 'eritrea', demonym: 'Eritrean', aliases: [] },
  { iso2: 'SZ', name: 'Eswatini', slug: 'eswatini', demonym: 'Swazi', aliases: ['Swaziland'] },
  { iso2: 'ET', name: 'Ethiopia', slug: 'ethiopia', demonym: 'Ethiopian', aliases: ['Addis Ababa'] },
  { iso2: 'GA', name: 'Gabon', slug: 'gabon', demonym: 'Gabonese', aliases: [] },
  { iso2: 'GM', name: 'Gambia', slug: 'gambia', demonym: 'Gambian', aliases: ['The Gambia'] },
  { iso2: 'GH', name: 'Ghana', slug: 'ghana', demonym: 'Ghanaian', aliases: ['Accra', 'Kumasi'] },
  { iso2: 'GN', name: 'Guinea', slug: 'guinea', demonym: 'Guinean', aliases: ['Guinea-Conakry'] },
  { iso2: 'GW', name: 'Guinea-Bissau', slug: 'guinea-bissau', demonym: 'Bissau-Guinean', aliases: ['Guinea Bissau'] },
  { iso2: 'KE', name: 'Kenya', slug: 'kenya', demonym: 'Kenyan', aliases: ['Nairobi', 'Mombasa'] },
  { iso2: 'LS', name: 'Lesotho', slug: 'lesotho', demonym: 'Basotho', aliases: [] },
  { iso2: 'LR', name: 'Liberia', slug: 'liberia', demonym: 'Liberian', aliases: [] },
  { iso2: 'LY', name: 'Libya', slug: 'libya', demonym: 'Libyan', aliases: [] },
  { iso2: 'MG', name: 'Madagascar', slug: 'madagascar', demonym: 'Malagasy', aliases: [] },
  { iso2: 'MW', name: 'Malawi', slug: 'malawi', demonym: 'Malawian', aliases: [] },
  { iso2: 'ML', name: 'Mali', slug: 'mali', demonym: 'Malian', aliases: [] },
  { iso2: 'MR', name: 'Mauritania', slug: 'mauritania', demonym: 'Mauritanian', aliases: [] },
  { iso2: 'MU', name: 'Mauritius', slug: 'mauritius', demonym: 'Mauritian', aliases: [] },
  { iso2: 'MA', name: 'Morocco', slug: 'morocco', demonym: 'Moroccan', aliases: ['Casablanca', 'Rabat'] },
  { iso2: 'MZ', name: 'Mozambique', slug: 'mozambique', demonym: 'Mozambican', aliases: [] },
  { iso2: 'NA', name: 'Namibia', slug: 'namibia', demonym: 'Namibian', aliases: [] },
  { iso2: 'NE', name: 'Niger', slug: 'niger', demonym: 'Nigerien', aliases: [] },
  { iso2: 'NG', name: 'Nigeria', slug: 'nigeria', demonym: 'Nigerian', aliases: ['Lagos', 'Abuja', 'Port Harcourt', 'Ibadan'] },
  { iso2: 'RW', name: 'Rwanda', slug: 'rwanda', demonym: 'Rwandan', aliases: ['Kigali'] },
  { iso2: 'ST', name: 'São Tomé and Príncipe', slug: 'sao-tome-and-principe', demonym: 'São Toméan', aliases: ['Sao Tome and Principe', 'Sao Tome'] },
  { iso2: 'SN', name: 'Senegal', slug: 'senegal', demonym: 'Senegalese', aliases: ['Dakar'] },
  { iso2: 'SC', name: 'Seychelles', slug: 'seychelles', demonym: 'Seychellois', aliases: [] },
  { iso2: 'SL', name: 'Sierra Leone', slug: 'sierra-leone', demonym: 'Sierra Leonean', aliases: ['Freetown'] },
  { iso2: 'SO', name: 'Somalia', slug: 'somalia', demonym: 'Somali', aliases: [] },
  { iso2: 'ZA', name: 'South Africa', slug: 'south-africa', demonym: 'South African', aliases: ['Johannesburg', 'Cape Town', 'Durban', 'Pretoria'] },
  { iso2: 'SS', name: 'South Sudan', slug: 'south-sudan', demonym: 'South Sudanese', aliases: [] },
  { iso2: 'SD', name: 'Sudan', slug: 'sudan', demonym: 'Sudanese', aliases: [] },
  { iso2: 'TZ', name: 'Tanzania', slug: 'tanzania', demonym: 'Tanzanian', aliases: ['Dar es Salaam'] },
  { iso2: 'TG', name: 'Togo', slug: 'togo', demonym: 'Togolese', aliases: ['Lomé', 'Lome'] },
  { iso2: 'TN', name: 'Tunisia', slug: 'tunisia', demonym: 'Tunisian', aliases: ['Tunis'] },
  { iso2: 'UG', name: 'Uganda', slug: 'uganda', demonym: 'Ugandan', aliases: ['Kampala'] },
  { iso2: 'ZM', name: 'Zambia', slug: 'zambia', demonym: 'Zambian', aliases: ['Lusaka'] },
  { iso2: 'ZW', name: 'Zimbabwe', slug: 'zimbabwe', demonym: 'Zimbabwean', aliases: ['Harare'] },
];

/** Shown first when the visitor's country is unknown or outside Africa. */
export const FALLBACK_COUNTRY_ORDER = ['NG', 'KE', 'GH'] as const;

const BY_ISO = new Map(AFRICAN_COUNTRIES.map((c) => [c.iso2, c]));
const BY_SLUG = new Map(AFRICAN_COUNTRIES.map((c) => [c.slug, c]));

export function countryByIso(iso2: string | null | undefined): Country | undefined {
  return iso2 ? BY_ISO.get(iso2.toUpperCase()) : undefined;
}

export function countryBySlug(slug: string | null | undefined): Country | undefined {
  return slug ? BY_SLUG.get(slug.toLowerCase()) : undefined;
}

export function isAfrican(iso2: string | null | undefined): boolean {
  return countryByIso(iso2) !== undefined;
}

/**
 * Countries in display order for a visitor: their own country first when it is
 * African, else Nigeria, Kenya and Ghana first; the rest alphabetically.
 */
export function countriesForVisitor(visitorIso2: string | null | undefined): Country[] {
  const own = countryByIso(visitorIso2);
  const head: Country[] = own ? [own] : FALLBACK_COUNTRY_ORDER.map((c) => BY_ISO.get(c)!);
  const headSet = new Set(head.map((c) => c.iso2));
  const rest = [...AFRICAN_COUNTRIES].filter((c) => !headSet.has(c.iso2)).sort((a, b) => a.name.localeCompare(b.name));
  return [...head, ...rest];
}
