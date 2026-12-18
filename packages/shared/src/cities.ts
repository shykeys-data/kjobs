/**
 * Major African job cities. Aliases are districts and spellings that mean the same place in a
 * job's location text. Pages live at /jobs-in-{slug}.
 */
export interface City {
  slug: string;
  name: string;
  iso2: string;
  aliases: string[];
}

export const CITIES: City[] = [
  { slug: 'lagos', name: 'Lagos', iso2: 'NG', aliases: ['lagos', 'ikeja', 'lekki', 'victoria island', 'yaba', 'ikoyi', 'surulere'] },
  { slug: 'abuja', name: 'Abuja', iso2: 'NG', aliases: ['abuja', 'fct'] },
  { slug: 'port-harcourt', name: 'Port Harcourt', iso2: 'NG', aliases: ['port harcourt', 'port-harcourt'] },
  { slug: 'ibadan', name: 'Ibadan', iso2: 'NG', aliases: ['ibadan'] },
  { slug: 'nairobi', name: 'Nairobi', iso2: 'KE', aliases: ['nairobi', 'westlands'] },
  { slug: 'mombasa', name: 'Mombasa', iso2: 'KE', aliases: ['mombasa'] },
  { slug: 'accra', name: 'Accra', iso2: 'GH', aliases: ['accra', 'tema', 'east legon'] },
  { slug: 'kumasi', name: 'Kumasi', iso2: 'GH', aliases: ['kumasi'] },
  { slug: 'johannesburg', name: 'Johannesburg', iso2: 'ZA', aliases: ['johannesburg', 'joburg', 'sandton', 'midrand', 'randburg'] },
  { slug: 'cape-town', name: 'Cape Town', iso2: 'ZA', aliases: ['cape town', 'capetown', 'stellenbosch'] },
  { slug: 'durban', name: 'Durban', iso2: 'ZA', aliases: ['durban', 'umhlanga'] },
  { slug: 'pretoria', name: 'Pretoria', iso2: 'ZA', aliases: ['pretoria', 'centurion', 'tshwane'] },
  { slug: 'cairo', name: 'Cairo', iso2: 'EG', aliases: ['cairo', 'giza', 'new cairo', 'heliopolis'] },
  { slug: 'alexandria', name: 'Alexandria', iso2: 'EG', aliases: ['alexandria'] },
  { slug: 'kigali', name: 'Kigali', iso2: 'RW', aliases: ['kigali'] },
  { slug: 'kampala', name: 'Kampala', iso2: 'UG', aliases: ['kampala'] },
  { slug: 'addis-ababa', name: 'Addis Ababa', iso2: 'ET', aliases: ['addis ababa', 'addis abeba'] },
  { slug: 'dar-es-salaam', name: 'Dar es Salaam', iso2: 'TZ', aliases: ['dar es salaam', 'dar-es-salaam'] },
  { slug: 'casablanca', name: 'Casablanca', iso2: 'MA', aliases: ['casablanca'] },
  { slug: 'dakar', name: 'Dakar', iso2: 'SN', aliases: ['dakar'] },
  { slug: 'abidjan', name: 'Abidjan', iso2: 'CI', aliases: ['abidjan'] },
  { slug: 'lusaka', name: 'Lusaka', iso2: 'ZM', aliases: ['lusaka'] },
  { slug: 'harare', name: 'Harare', iso2: 'ZW', aliases: ['harare'] },
  { slug: 'tunis', name: 'Tunis', iso2: 'TN', aliases: ['tunis'] },
];

export function cityBySlug(slug: string): City | undefined {
  return CITIES.find((c) => c.slug === slug);
}

/** The city named in a job's location text, if it is one of ours. Whole words only. */
export function detectCity(text: string | null | undefined): City | undefined {
  const t = ` ${(text ?? '').toLowerCase().replace(/[^a-z\u00C0-\u024F]+/g, ' ')} `;
  if (t.trim() === '') return undefined;
  return CITIES.find((c) => c.aliases.some((a) => t.includes(` ${a.replace(/-/g, ' ')} `)));
}
