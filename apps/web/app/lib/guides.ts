/** Career guides (brief: /guides/[slug], Article markup with a named author and date). */
export interface Guide {
  slug: string;
  title: string;
  description: string;
  published: string;
  updated: string;
  author: string;
  /** French guides only: the English guide's `updated` date this translation was made from. */
  translatedFrom?: string;
  sections: { heading: string; paragraphs: string[]; list?: string[] }[];
}

export const GUIDES: Guide[] = [
  {
    slug: 'spot-a-fake-remote-job',
    title: 'How to spot a fake remote job',
    description: 'The signs that a remote job offer is a scam, what real employers do instead, and what to do if someone asks you to pay.',
    published: '2026-12-16',
    updated: '2026-12-16',
    author: 'Oshunwusi Oluwaseyi',
    sections: [
      {
        heading: 'The short answer',
        paragraphs: [
          'A real employer never asks you to pay to apply, train, get equipment or start work. If a job asks for money at any step, treat it as a scam and stop replying.',
        ],
      },
      {
        heading: 'Signs a remote job is fake',
        paragraphs: ['Most fake offers show two or three of these at once:'],
        list: [
          'They ask for a fee for training, a laptop, a starter kit, a visa or "processing".',
          'They offer you the job after a short chat on WhatsApp or Telegram, with no proper interview.',
          'The pay is far above what similar jobs offer, for very little work.',
          'The recruiter writes from a free email address while claiming to work for a large company.',
          'They ask for your bank login, card details or a copy of your ID before any contract.',
          'They push you to decide today, or say the offer will go to someone else within hours.',
          'They send you a cheque or money and ask you to send part of it back or on to someone else.',
        ],
      },
      {
        heading: 'What real employers do',
        paragraphs: [
          'A real hiring process has an application on the company’s own careers page or a known job board, at least one interview by video or phone, and a written offer before anything else. Equipment, if the job needs it, is sent to you or paid for by the employer.',
          'You can check a company by visiting its website directly (not through a link in a message), finding the job on its own careers page, and looking up the person who contacted you on LinkedIn.',
        ],
      },
      {
        heading: 'How Korrect Jobs checks jobs',
        paragraphs: [
          'Every job on Korrect Jobs links to the page where it was first posted, so you apply on the employer’s own site. Before a job goes live we score it for scam signs, such as fee requests and mismatched company details, and hold doubtful ones for a person to review.',
          'No check catches everything. If a job on Korrect Jobs asks you to pay, use "Report this job" on its page and a moderator will review it.',
        ],
      },
      {
        heading: 'If you already paid',
        paragraphs: [
          'Stop sending money, keep every message and receipt, and contact your bank or mobile money provider straight away to ask whether the payment can be stopped. Report the scam to the police in your country and to the platform where you met the recruiter.',
        ],
      },
    ],
  },
  {
    slug: 'who-can-apply-tags',
    title: 'What "Open to", "Africa-wide", "Africa/EMEA" and "Worldwide" mean on a job',
    description: 'How Korrect Jobs decides which African countries can apply to a remote job, and what each tag on a job means for you.',
    published: '2026-12-16',
    updated: '2026-12-16',
    author: 'Oshunwusi Oluwaseyi',
    sections: [
      {
        heading: 'The short answer',
        paragraphs: [
          'Each job on Korrect Jobs carries one tag that says who can apply. The tag comes from the job’s own text: the countries, regions or time zones the employer lists.',
        ],
      },
      {
        heading: 'What each tag means',
        paragraphs: [],
        list: [
          '"Open to [your country]": the employer names your country in its list of places it hires from.',
          '"Not open to [your country]": the employer lists specific countries and yours is not one of them.',
          '"Africa-wide": anyone living in an African country can apply.',
          '"Africa/EMEA": the job is open across Europe, the Middle East and Africa. Some EMEA employers still prefer certain countries, so read the description.',
          '"Worldwide": the employer accepts applicants from anywhere.',
        ],
      },
      {
        heading: 'Why your country shows first',
        paragraphs: [
          'Korrect Jobs uses your location, or the country you pick in "Jobs for" at the top of the page, to put jobs you can apply to first. Changing the country only changes the order and the tags. Job pages and country hubs keep the same addresses for everyone.',
        ],
      },
      {
        heading: 'When a tag looks wrong',
        paragraphs: [
          'Employers sometimes change their rules after posting. If you think a tag is wrong, use "Report this job" and pick "Wrong who can apply tag". A moderator checks the original posting and fixes the tag.',
        ],
      },
    ],
  },
];

import { GUIDES_FR } from './guides.fr';
import type { Locale } from '@kjobs/shared';

/** Guides in a language. A guide with no French version yet shows in English under /fr/ and points Google to the English page. */
export function guidesFor(locale: Locale): (Guide & { translated: boolean })[] {
  if (locale === 'en') return GUIDES.map((g) => ({ ...g, translated: true }));
  return GUIDES.map((en) => {
    const fr = GUIDES_FR.find((g) => g.slug === en.slug);
    return fr ? { ...fr, translated: true } : { ...en, translated: false };
  });
}

/** French guides whose English version changed after they were translated (shown in the back office). */
export function staleTranslations(): { slug: string; english: string; translatedFrom: string }[] {
  return GUIDES_FR.flatMap((fr) => {
    const en = GUIDES.find((g) => g.slug === fr.slug);
    return en && fr.translatedFrom && en.updated > fr.translatedFrom ? [{ slug: fr.slug, english: en.updated, translatedFrom: fr.translatedFrom }] : [];
  });
}
