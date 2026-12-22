import { describe, expect, it } from 'vitest';
import { AFRICAN_COUNTRIES } from './countries.js';
import { CATEGORIES } from './categories.js';
import {
  badgeLabel,
  categoryName,
  cityIn,
  countryIn,
  countryName,
  countryThe,
  formatNumber,
  formatSalaryIn,
  localeFromPath,
  stripLocale,
  suggestedLocale,
  timeAgoIn,
  withLocale,
} from './i18n.js';

describe('addresses', () => {
  it('reads the language from the path', () => {
    expect(localeFromPath('/fr')).toBe('fr');
    expect(localeFromPath('/fr/remote-jobs-senegal')).toBe('fr');
    expect(localeFromPath('/france-jobs')).toBe('en');
    expect(localeFromPath('/')).toBe('en');
  });
  it('strips and adds the prefix', () => {
    expect(stripLocale('/fr/')).toBe('/');
    expect(stripLocale('/fr/guides/x')).toBe('/guides/x');
    expect(withLocale('/', 'fr')).toBe('/fr/');
    expect(withLocale('/companies', 'fr')).toBe('/fr/companies');
    expect(withLocale('/jobs?q=x', 'fr')).toBe('/fr/jobs?q=x');
    expect(withLocale('/fr/companies', 'en')).toBe('/companies');
    expect(withLocale('/fr/companies', 'fr')).toBe('/fr/companies');
  });
  it('leaves shared paths, full URLs and anchors alone', () => {
    expect(withLocale('/api/apply/12', 'fr')).toBe('/api/apply/12');
    expect(withLocale('/country', 'fr')).toBe('/country');
    expect(withLocale('/logos/a.png', 'fr')).toBe('/logos/a.png');
    expect(withLocale('/alerts/confirm?token=1', 'fr')).toBe('/alerts/confirm?token=1');
    expect(withLocale('/alerts', 'fr')).toBe('/fr/alerts');
    expect(withLocale('https://example.com/x', 'fr')).toBe('https://example.com/x');
    expect(withLocale('#alerts', 'fr')).toBe('#alerts');
  });
});

describe('suggested language', () => {
  it('offers French to French-speaking countries', () => {
    expect(suggestedLocale('SN')).toBe('fr');
    expect(suggestedLocale('ci')).toBe('fr');
    expect(suggestedLocale('MA')).toBe('fr');
  });
  it('keeps English for other African countries, whatever the browser says', () => {
    expect(suggestedLocale('NG', 'fr-FR')).toBe('en');
    expect(suggestedLocale('AO')).toBe('en');
  });
  it('falls back to the browser language outside Africa', () => {
    expect(suggestedLocale('FR', 'fr-FR,fr;q=0.9')).toBe('fr');
    expect(suggestedLocale(undefined, 'en-US')).toBe('en');
  });
});

describe('French country names', () => {
  it('has a French name for every country', () => {
    for (const c of AFRICAN_COUNTRIES) {
      expect(countryName(c.iso2, 'fr'), c.iso2).toBeTruthy();
      expect(countryIn(c.iso2, 'fr'), c.iso2).toMatch(/^(au|en|aux|à) /);
    }
  });
  it('uses the right article', () => {
    expect(countryIn('SN', 'fr')).toBe('au Sénégal');
    expect(countryIn('CI', 'fr')).toBe("en Côte d'Ivoire");
    expect(countryIn('KM', 'fr')).toBe('aux Comores');
    expect(countryIn('MG', 'fr')).toBe('à Madagascar');
    expect(countryThe('CM', 'fr')).toBe('le Cameroun');
    expect(countryThe('DZ', 'fr')).toBe("l'Algérie");
    expect(countryName('SN', 'en')).toBe('Senegal');
    expect(cityIn('cairo', 'Cairo', 'fr')).toBe('au Caire');
    expect(cityIn('dakar', 'Dakar', 'fr')).toBe('à Dakar');
  });
  it('names every field in French', () => {
    for (const c of CATEGORIES) expect(categoryName(c.slug, 'fr'), c.slug).not.toBe(c.slug);
  });
});

describe('French formats', () => {
  const now = new Date('2026-12-22T12:00:00Z');
  it('formats numbers, times and pay', () => {
    expect(formatNumber(1234, 'fr').replace(/\s/g, ' ')).toBe('1 234');
    expect(formatNumber(1234, 'en')).toBe('1,234');
    expect(timeAgoIn(new Date('2026-12-22T09:00:00Z'), 'fr', now)).toBe('il y a 3 heures');
    expect(timeAgoIn(new Date('2026-12-21T12:00:00Z'), 'fr', now)).toBe('il y a 1 jour');
    expect(timeAgoIn(new Date('2026-12-22T09:00:00Z'), 'en', now)).toBe('3 hours ago');
    expect(formatSalaryIn(4000, 6000, 'USD', 'MONTH', 'en')).toBe('$4,000–$6,000 / month');
    expect(formatSalaryIn(4000, 6000, 'USD', 'MONTH', 'fr').replace(/\s/g, ' ')).toBe('4 000 $–6 000 $ / mois');
    expect(formatSalaryIn(null, null, null, null, 'fr')).toBe('Salaire non indiqué');
  });
  it('words the who-can-apply tags', () => {
    expect(badgeLabel('open', 'SN', 'fr')).toBe('Ouvert au Sénégal');
    expect(badgeLabel('open', 'NG', 'en')).toBe('Open to Nigeria');
    expect(badgeLabel('africa', 'NG', 'fr')).toBe('Toute l’Afrique');
  });
});
