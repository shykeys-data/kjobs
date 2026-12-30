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
  {
    slug: 'remote-jobs-open-to-africa-december-2026',
    title: 'Remote jobs open to Africa: what the listings showed in December 2026',
    description: 'How many remote jobs accepted applicants in Africa on 29 December 2026, who could apply, which fields hired, and how many jobs stated pay.',
    published: '2026-12-30',
    updated: '2026-12-30',
    author: 'Oshunwusi Oluwaseyi',
    sections: [
      {
        heading: 'The short answer',
        paragraphs: [
          'On 29 December 2026, Korrect Jobs listed 93 live remote jobs that people living in Africa could apply to. 70 of them went up in the last 7 days. Most were open worldwide, and fewer than a third stated pay.',
          'The figures below come from the live jobs report on Korrect Jobs, which refreshes every hour. They show one day, so use them as a picture of the market at the end of 2026, not as a forecast.',
        ],
      },
      {
        heading: 'Who could apply',
        paragraphs: ['Every job on Korrect Jobs carries a tag that says where applicants can live. On 29 December the 93 jobs split like this:'],
        list: [
          'Open to anyone, worldwide: 57 jobs (61%).',
          'Open across Europe, the Middle East and Africa: 15 jobs (16%).',
          'Open only to named African countries: 19 jobs (20%).',
          'Open to all of Africa: 2 jobs (2%).',
        ],
      },
      {
        heading: 'What this means for your search',
        paragraphs: [
          'Worldwide jobs make up most of the list, so you compete with applicants everywhere. A short, specific application matters more there than on a local job board.',
          'Jobs that name African countries are rarer but closer to you. South Africa was named most often (15 jobs), then Nigeria (7), Morocco (5) and Ghana (4). If your country is on the list, set it under "Jobs for" so those jobs show first.',
        ],
      },
      {
        heading: 'Which fields hired',
        paragraphs: ['Software engineering and data led the named fields:'],
        list: [
          'Software engineering: 17 jobs.',
          'Data: 16 jobs.',
          'Operations: 10 jobs.',
          'Sales: 10 jobs.',
          'Marketing: 7 jobs.',
          'Customer support: 3 jobs.',
          'Design, finance, people and HR, and product: 2 jobs each.',
          'Writing and translation: 1 job.',
          'Other fields: 21 jobs.',
        ],
      },
      {
        heading: 'Who was hiring',
        paragraphs: [
          'Alpaca had the most open roles (11), followed by Deccan AI (8), Supabase (7) and Yestonite LTD (6). Clera and Mindrift had 4 each. Canonical, Mercor, micro1, Moniepoint and SEARADAR had 3 each.',
          'Some of these companies post several similar roles at once, such as the same sales job for different regions. Read each posting before you apply to more than one.',
        ],
      },
      {
        heading: 'Pay and where jobs come from',
        paragraphs: [
          '30% of the jobs stated a salary, and 27% gave pay in US dollars. When a job states no pay, look up the company’s other postings or ask for the range at the first interview.',
          '30% of the jobs came straight from employers’ own careers pages or posts on Korrect Jobs. The rest came from job boards whose terms allow reuse. Each job page links to the original posting, and you apply there.',
        ],
      },
      {
        heading: 'How the count works',
        paragraphs: [
          'A job leaves the count when its source removes it, or 30 days after it was posted. The live jobs report shows today’s figures, and you can republish them with credit to Korrect Jobs (korrectjobs.com) and a link to the report.',
        ],
      },
    ],
  },
  {
    slug: 'remote-cv-for-foreign-employers',
    title: 'How to write a remote CV that foreign employers read',
    description: 'A one-page CV layout for remote jobs abroad: what to put first, how to show results, and the details employers outside Africa look for.',
    published: '2026-12-30',
    updated: '2026-12-30',
    author: 'Oshunwusi Oluwaseyi',
    sections: [
      {
        heading: 'The short answer',
        paragraphs: [
          'Keep your CV to one page, put the job title you want at the top, and show results with numbers. Add one line that says where you live, your time zone and how you work remotely.',
        ],
      },
      {
        heading: 'What a recruiter checks first',
        paragraphs: [
          'A recruiter abroad often has hundreds of applications for one remote role, so they decide fast. They look for three things before they read further:',
        ],
        list: [
          'The role you do, in the same words the job post uses.',
          'Whether you can work their hours, or enough of them.',
          'Proof that you have done this work before, in a form they can check.',
        ],
      },
      {
        heading: 'A layout that works',
        paragraphs: ['Use this order, with plain headings and one column:'],
        list: [
          'Name, the job title you want, email, LinkedIn and a link to your work (GitHub, portfolio or published writing).',
          'A location line, such as "Lagos, Nigeria (UTC+1). Remote since 2021. Works 9am to 6pm UTC+1 and can overlap with UK and US East Coast mornings."',
          'Two or three lines on what you do and the result you bring.',
          'Experience, newest first, with three or four bullet points per job.',
          'Skills and tools, grouped, with only the ones you use at work.',
          'Education and certificates, short.',
        ],
      },
      {
        heading: 'Write results, not duties',
        paragraphs: [
          'Start each bullet with what you did, then add the result and a number. "Built the checkout for an online store; orders rose 40% in three months" tells a recruiter more than "Responsible for front-end development".',
          'If you can’t share exact figures, give a scale: how many users, how many people on the team, how big the community you ran.',
        ],
      },
      {
        heading: 'Details that matter for remote jobs abroad',
        list: [
          'Write dates as month and year, such as "Mar 2024 to Dec 2026".',
          'Name the country of each employer, so a reader abroad knows where you worked.',
          'Mention the tools remote teams use, such as Slack, Notion, Jira or GitHub, if you use them.',
          'Leave out your photo, date of birth, marital status and religion. Many employers abroad don’t expect them, and some can’t consider them.',
          'Save the CV as a PDF with your name in the file name.',
        ],
        paragraphs: [],
      },
      {
        heading: 'Match each CV to the job',
        paragraphs: [
          'Copy the job title from the post into your CV’s top line, and move the bullets that match the post to the top of each job. That takes ten minutes per application and does more than sending the same CV everywhere.',
          'Before you send it, check who can apply. On Korrect Jobs, the tag on each job tells you whether your country is accepted, so you don’t spend time on jobs that can’t hire you.',
        ],
      },
    ],
  },
  {
    slug: 'work-across-time-zones-from-africa',
    title: 'Working for US and European teams from an African time zone',
    description: 'How many working hours you share with US and European teams from Lagos, Accra, Johannesburg and Nairobi, and how to say it on your CV.',
    published: '2026-12-30',
    updated: '2026-12-30',
    author: 'Oshunwusi Oluwaseyi',
    sections: [
      {
        heading: 'The short answer',
        paragraphs: [
          'Most of Africa shares a full working day with the UK and Europe, and three to four hours with the US East Coast. Say on your CV which hours you work in the employer’s time zone, not only in yours.',
        ],
      },
      {
        heading: 'African time zones at a glance',
        paragraphs: [],
        list: [
          'Accra and Dakar: UTC+0, no daylight saving.',
          'Lagos, Kinshasa and Algiers: UTC+1 (West Africa Time), no daylight saving.',
          'Johannesburg, Harare and Kigali: UTC+2, no daylight saving.',
          'Nairobi, Addis Ababa and Dar es Salaam: UTC+3 (East Africa Time), no daylight saving.',
        ],
      },
      {
        heading: 'Overlap with Europe and the UK',
        paragraphs: [
          'London is on UTC+0 in winter and UTC+1 from late March to late October. Berlin, Paris and Amsterdam are on UTC+1 in winter and UTC+2 in summer. So from Lagos you share the whole working day with them, give or take one hour.',
          'From Nairobi you are two or three hours ahead of most of Europe. A 9am start in Berlin is 11am in Nairobi in winter, so a 9am to 6pm day in Nairobi still covers most of a European day.',
        ],
      },
      {
        heading: 'Overlap with the United States',
        paragraphs: [
          'New York is on UTC-5 in winter and UTC-4 in summer. When it is 9am in New York, it is 3pm in Lagos in winter and 2pm in summer. A Lagos day that runs from 11am to 8pm gives you about five shared hours.',
          'San Francisco is on UTC-8 in winter. Its 9am is 6pm in Lagos and 8pm in Nairobi, so US West Coast teams usually expect only one or two shared hours, with the rest of the work done without meetings.',
        ],
      },
      {
        heading: 'How to work well across the gap',
        list: [
          'Agree on fixed overlap hours with your team and keep them.',
          'Write updates so people can read them when they wake up: what you finished, what is next, what you need.',
          'Record short screen videos instead of booking a call for small questions.',
          'Keep a backup for power and internet during your overlap hours, since those are the hours your team counts on.',
        ],
        paragraphs: [],
      },
      {
        heading: 'What to put on your CV',
        paragraphs: [
          'Add one line under your name, such as "Lagos, Nigeria (UTC+1). Available 9am to 1pm US Eastern." It answers the first question a US or European recruiter has about a remote hire in Africa.',
          'On Korrect Jobs, many worldwide jobs also name the time zones they want in the description. Check that line before you apply.',
        ],
      },
    ],
  },
  {
    slug: 'get-paid-remote-job-africa',
    title: 'How to get paid from a remote job when you live in Africa',
    description: 'The main ways foreign employers pay remote workers in Africa, what each one costs, and what to check before you accept an offer.',
    published: '2026-12-30',
    updated: '2026-12-30',
    author: 'Oshunwusi Oluwaseyi',
    sections: [
      {
        heading: 'The short answer',
        paragraphs: [
          'Most foreign employers pay remote workers in Africa as contractors, through a payroll platform such as Deel, through a service such as Payoneer, or by international bank transfer. Ask how you will be paid before you sign, and compare what reaches you after fees and currency conversion, not the figure on the contract.',
        ],
      },
      {
        heading: 'Ask these questions before you accept',
        paragraphs: [],
        list: [
          'Will I be an employee or a contractor, and who issues the contract?',
          'Which currency is my pay in, and how often do you pay?',
          'Which payment platform or bank do you use, and who pays its fees?',
          'Do you need an invoice from me each month, and in what format?',
        ],
      },
      {
        heading: 'Payroll platforms such as Deel',
        paragraphs: [
          'Many remote companies hire contractors through a platform such as Deel. The company pays the platform, and you withdraw your balance with the method you choose.',
          'Deel’s withdrawal guide, last updated in July 2026, lists local bank transfer at no cost to the contractor, international bank transfer (SWIFT) with fees from banks along the way, Payoneer at 1%, PayPal at 2.5%, and Wise with no Deel fee but Wise’s own fees on top. It also lists a Deel card and a stablecoin wallet, and it says availability varies by country. Open the guide from your Deel account to see which options your country gets today.',
        ],
      },
      {
        heading: 'Payoneer and similar receiving accounts',
        paragraphs: [
          'Payoneer gives you receiving account details in currencies such as US dollars, euros and pounds, so a client abroad can pay you by a local bank transfer in their own country. You then convert the money or withdraw it to your bank at home.',
          'Payoneer’s page says its fees vary by country and currency and shows them inside your account. When a client sends a SWIFT wire instead, banks along the way can take around 20 to 30 US dollars, according to the same page.',
        ],
      },
      {
        heading: 'Wise',
        paragraphs: [
          'Wise is cheap for sending money, but its help page says people with an address in Nigeria can’t get Wise USD account details, and it lists several other African countries as unavailable too. If you live elsewhere in Africa, check Wise’s list for your country before you give an employer Wise details.',
        ],
      },
      {
        heading: 'Direct bank transfer',
        paragraphs: [
          'Some employers pay straight into your bank by international transfer. Ask your bank whether you need a domiciliary (foreign currency) account to receive dollars, and what it charges for incoming transfers. Give the employer the exact account name, number and SWIFT code from your bank, and send them a small test payment first if they agree.',
          'Expect an international transfer to take several working days, and expect banks along the way to take a fee before the money reaches you.',
        ],
      },
      {
        heading: 'Fintech apps with foreign account details',
        paragraphs: [
          'Several African fintech apps now offer US or UK account details for receiving pay. Before you use one, check that a regulator in your country licenses it, read its fees for receiving, converting and withdrawing, and test it with a small payment.',
        ],
      },
      {
        heading: 'Work out what you actually receive',
        paragraphs: ['For each option, add up the costs on one month’s pay:'],
        list: [
          'The platform’s withdrawal fee.',
          'Fees from banks along the way, for SWIFT transfers.',
          'The gap between the exchange rate you get and the market rate.',
          'Your own bank’s fee for incoming money.',
        ],
      },
      {
        heading: 'Keep records for tax',
        paragraphs: [
          'Income from a foreign employer is usually still taxable where you live. Keep your contract, invoices and payment statements in one place, and ask a tax adviser in your country how to declare it.',
        ],
      },
      {
        heading: 'Warning signs',
        paragraphs: [
          'A real employer never asks you to pay a fee to receive your salary, and never sends you money to pass on to someone else. If either happens, stop and read How to spot a fake remote job on Korrect Jobs.',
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
