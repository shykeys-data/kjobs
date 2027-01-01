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
  /** Pages the facts came from, shown at the end of the guide. */
  sources?: { name: string; url: string }[];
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
          'A job leaves the count when its source removes it. Jobs from job boards also leave 30 days after they were posted, and jobs from employers’ careers pages after six months. The live jobs report shows today’s figures, and you can republish them with credit to Korrect Jobs (korrectjobs.com) and a link to the report.',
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
  {
    slug: 'check-if-a-remote-job-hires-in-africa',
    title: '"Remote" doesn’t mean anyone can apply: how to check before you apply',
    description: 'Many remote jobs only hire in the US or Europe and don’t say so clearly. Here is where to look, and what to ask, before you spend an hour applying.',
    published: '2027-01-01',
    updated: '2027-01-01',
    author: 'Oshunwusi Oluwaseyi',
    sections: [
      {
        heading: 'The short answer',
        paragraphs: [
          '"Remote" tells you there is no office to go to. It doesn’t tell you which countries the employer hires from. Look for a country list, a work permit rule, the currency and the benefits. If the advert still doesn’t say, ask the recruiter one short question before you apply.',
        ],
      },
      {
        heading: 'What we found when we checked 15 adverts',
        paragraphs: [
          'On 31 December 2026 we went through 15 remote adverts that Korrect Jobs had held for a person to check. Fourteen of them never said who could apply. We looked for the same jobs elsewhere, and in none of the fourteen did we find clear proof that someone living in Africa could get the job.',
          'One carried "EMEA" in its title, which covers Africa, but another listing of the same job took applicants in the United Kingdom only. Another was marked "Remote" and turned out to need the legal right to work in the United States. We kept all of them off the site.',
        ],
      },
      {
        heading: 'Where the real answer hides',
        paragraphs: ['Read these parts of the advert before anything else:'],
        list: [
          'The location line. "Remote, US" or "Remote (UK/EU)" means those places only.',
          'The last few paragraphs. Work permit rules often sit near the end, such as "must be authorised to work in the US without sponsorship".',
          'The benefits. A 401(k), US health cover, French meal cards or a UK pension scheme suggest that the contract is for people who live there.',
          'The contract type. A "CDI" is a permanent contract under French law. "Contractor" or "freelance" roles are easier to do from another country.',
          'The time zone. "US hours" can suit someone in Lagos or Nairobi. "Must live within two hours of New York time" can’t.',
        ],
      },
      {
        heading: 'Words that sound open but may not be',
        paragraphs: [],
        list: [
          '"Global company": describes the business, not who it hires.',
          '"Work from anywhere": sometimes means anywhere inside one country. Read the next sentence.',
          '"EMEA": Europe, the Middle East and Africa. Some employers use it for a sales region and hire only in Europe.',
          '"Distributed team": ask which countries the team lives in today.',
        ],
      },
      {
        heading: 'Check the same job in a second place',
        paragraphs: [
          'Job boards shorten adverts, and the country rule is often what gets cut. Find the job on the employer’s own careers page and read the full version there. If the two disagree, trust the careers page.',
        ],
      },
      {
        heading: 'The question to send',
        paragraphs: [
          'If you can’t find the answer, write to the recruiter: "I live in Ghana and would work from here as a contractor or through an employer of record. Can you hire from Ghana for this role?" Change the country to yours.',
          'It takes a minute to send, and a clear "no" saves you an afternoon. It also shows that you know how companies hire across borders.',
        ],
      },
      {
        heading: 'How Korrect Jobs helps',
        paragraphs: [
          'Every job here carries a tag that says who can apply, taken from the advert’s own words. When an advert doesn’t say, a person checks it before it goes live. If you find a tag that looks wrong, use "Report this job" and we will check the original.',
        ],
      },
    ],
  },
  {
    slug: 'remote-job-pay-open-to-africa-january-2027',
    title: 'What remote jobs open to Africa pay: figures from January 2027',
    description: 'Pay stated in remote jobs open to people in Nigeria on 1 January 2027, from $5 an hour to $400,000 a year, and how to answer "What is your expected salary?"',
    published: '2027-01-01',
    updated: '2027-01-01',
    author: 'Oshunwusi Oluwaseyi',
    sections: [
      {
        heading: 'The short answer',
        paragraphs: [
          'On 1 January 2027, 19 of the 62 remote jobs Korrect Jobs showed a visitor in Nigeria stated their pay. That is 31%. Seventeen gave it in US dollars and two in euros. The figures ran from $5 an hour for simple recording tasks to $400,000 a year for a senior engineer, so the role matters far more than the word "remote".',
        ],
      },
      {
        heading: 'Jobs that stated a yearly figure',
        paragraphs: ['Eight jobs gave yearly pay in US dollars:'],
        list: [
          'Senior fraud prevention engineer: $250,000 to $400,000.',
          'Product owner: $250,000 to $350,000.',
          'Founding software engineer: $150,000 to $200,000.',
          'Lead Salesforce developer: $130,000 to $160,000.',
          'Account director: $80,000 to $150,000.',
          'Recruiting coordinator: $42,000 to $52,000.',
          'Freelance copywriter: $20,000 to $35,000.',
          'Content orchestrator: $24,000.',
        ],
      },
      {
        heading: 'Jobs that stated monthly or hourly pay',
        paragraphs: ['Nine more gave a monthly or hourly figure in US dollars:'],
        list: [
          'AI engineer: $1,000 to $12,000 a month.',
          'Student onboarding specialist: $2,000 to $3,000 a month.',
          'In-house video creator: $1,000 to $2,500 a month.',
          'Mechanical design engineer: $90 to $155 an hour.',
          'Humanitarian aid representative: $50 to $170 an hour.',
          'Freelance writer: $50 to $75 an hour.',
          'Part-time online English teacher: $6 to $15 an hour.',
          'Recording videos of everyday tasks: $5 an hour, in two separate adverts.',
        ],
      },
      {
        heading: 'How to read these numbers',
        paragraphs: [
          'These are the amounts employers advertised, not what anyone was paid. Seventeen jobs is a small group, and a different week would give different figures.',
          'Be careful with hourly rates. Project work such as AI training may offer a high rate and only a few hours a week. Ask how many hours you can expect before you compare it with a salary.',
          'A very wide range, such as $1,000 to $12,000, tells you the employer hasn’t settled on a level. Ask what someone with your experience would get.',
        ],
      },
      {
        heading: 'How to answer "What is your expected salary?"',
        paragraphs: ['Work out your number before the call:'],
        list: [
          'Find three similar jobs that state their pay and write down the ranges.',
          'Work out the least you can accept after tax, transfer fees, power and internet.',
          'If you would be a contractor, add what an employer would normally cover, such as paid leave, health cover and a pension.',
          'Give a range whose lowest figure you would be happy to accept.',
        ],
      },
      {
        heading: 'Words you can use',
        paragraphs: [
          '"For this role I’m looking for $2,500 to $3,200 a month as a contractor, depending on the hours and benefits. What range have you set?" Give your own figures, and always end by asking for theirs.',
          'Some employers set pay by where you live and others pay one rate for everyone. It is fair to ask which one they use.',
        ],
      },
      {
        heading: 'When no pay is stated',
        paragraphs: [
          'Most jobs in our count, 43 of 62, gave no figure. Ask for the range in your first reply or first call. If an employer won’t give any number after two interviews, think about whether you want to keep going.',
          'You may quote these figures with credit to Korrect Jobs (korrectjobs.com) and a link to this page.',
        ],
      },
    ],
  },
  {
    slug: 'contractor-employee-or-eor',
    title: 'Contractor, employee or EOR: what your remote contract means in Africa',
    description: 'Three ways a foreign company can hire you from Africa, who pays your tax and leave in each one, and what to check before you sign.',
    published: '2027-01-01',
    updated: '2027-01-01',
    author: 'Oshunwusi Oluwaseyi',
    sections: [
      {
        heading: 'The short answer',
        paragraphs: [
          'A foreign company can hire you as an independent contractor, as its own employee, or as an employee of a third company called an employer of record (EOR). As a contractor you handle your own tax and get no automatic leave or benefits. As an employee, directly or through an EOR, tax is taken from your pay and you get the benefits your country’s law requires.',
        ],
      },
      {
        heading: 'Independent contractor',
        paragraphs: [
          'You run a small business, and the company is your client. You send invoices and the company pays them in full, often through a platform such as Deel or Payoneer.',
        ],
        list: [
          'You declare and pay your own income tax.',
          'Paid leave, sick pay, a pension and health cover are yours to arrange, unless the contract adds them.',
          'You can usually take other clients. Check the contract for a clause that stops you.',
          'The contract decides how much notice each side gives, so read that line closely.',
        ],
      },
      {
        heading: 'Employee of a company registered in your country',
        paragraphs: [
          'Some foreign companies have a registered business in Lagos, Nairobi, Cairo or Johannesburg. You then get a local employment contract, usually paid in local currency. Your employer takes tax from your salary before you receive it, and local labour law covers your leave, notice and dismissal.',
        ],
      },
      {
        heading: 'Employer of record (EOR)',
        paragraphs: [
          'An EOR is a company that employs you in your country on behalf of a business that has no office there. The EOR signs your contract, runs payroll and deducts tax. The business you work for gives you your daily work.',
          'On paper your employer is the EOR, so its name appears on your contract and payslip. That is normal. Ask the company you interviewed with to confirm in writing which EOR it uses, so you know the contract is real.',
        ],
      },
      {
        heading: 'Compare offers fairly',
        paragraphs: [
          '$3,000 a month as a contractor is not the same as $3,000 as an employee. Before you compare, take away from the contractor offer:',
        ],
        list: [
          'The income tax you will pay yourself.',
          'Health cover and pension savings.',
          'Unpaid holidays and sick days. Four weeks off without pay costs about 8% of the year.',
          'Transfer and currency conversion fees.',
        ],
      },
      {
        heading: 'Check these lines before you sign',
        paragraphs: [],
        list: [
          'The name of the company you are signing with, and the country whose law applies.',
          'The currency, the pay date, and what happens if payment is late.',
          'The notice period on both sides.',
          'Who owns the work you produce, and from what date.',
          'Any clause that stops you working for others, now or after you leave.',
          'Who pays for equipment, software and platform fees.',
        ],
      },
      {
        heading: 'When a "contractor" is really an employee',
        paragraphs: [
          'If one company sets your hours, manages your daily work and stops you from taking other clients, the law in your country may see you as an employee, whatever the contract says. Rules differ from country to country. If the amount is large or the contract is long, pay a local lawyer to read it once.',
        ],
      },
      {
        heading: 'Which one should you choose?',
        paragraphs: [
          'You often won’t get a choice, because the company already has a way of hiring. When you do, think about what you need. Contracting suits people who want several clients. An EOR or local contract suits people who want payslips, for example to apply for a visa, a loan or an apartment.',
          'This guide is general information, not legal advice.',
        ],
      },
    ],
    sources: [
      { name: 'Deel: Independent contractor vs employee, the legal and tax differences', url: 'https://www.deel.com/blog/independent-contractor-vs-employee-legal-and-tax-differences/' },
      { name: 'Payoneer: Employer of record vs contractor', url: 'https://www.payoneer.com/resources/workforce-management/employer-of-record/employer-of-record-vs-contractor/' },
      { name: 'BambooHR: Employer of record vs contractor of record', url: 'https://www.bamboohr.com/resources/guides/cor-vs-eor' },
    ],
  },
  {
    slug: 'nigeria-tax-on-foreign-remote-income',
    title: 'Tax on foreign remote income in Nigeria: the rules for 2026 income',
    description: 'If you live in Nigeria and a foreign company pays you, your income is taxable here. The bands, the reliefs, where to file and the 31 March deadline.',
    published: '2027-01-01',
    updated: '2027-01-01',
    author: 'Oshunwusi Oluwaseyi',
    sections: [
      {
        heading: 'The short answer',
        paragraphs: [
          'If you are tax resident in Nigeria, your income from a foreign employer or client is taxable in Nigeria, even if the money stays in a foreign account. The first ₦800,000 of taxable income a year is taxed at 0%, and rates then rise in steps from 15% to 25%. If nobody deducts tax from your pay, you file a return yourself with the tax service of the state where you live. For 2026 income, the usual deadline is 31 March 2027.',
        ],
      },
      {
        heading: 'Who counts as resident',
        paragraphs: [
          'The Nigeria Tax Act 2025 took effect on 1 January 2026. Under its tests you can be resident because you have a permanent home in Nigeria, because you have substantial economic and family ties here, or because you spend 183 days or more here in a 12-month period. One test is enough. Most people who live in Nigeria and work online for a company abroad will be resident.',
        ],
      },
      {
        heading: 'The tax bands for 2026',
        paragraphs: ['The rates apply to each slice of your yearly taxable income, after reliefs:'],
        list: [
          'First ₦800,000: 0%.',
          'Next ₦2,200,000: 15%.',
          'Next ₦9,000,000: 18%.',
          'Next ₦13,000,000: 21%.',
          'Next ₦25,000,000: 23%.',
          'Above ₦50,000,000: 25%.',
        ],
      },
      {
        heading: 'A worked example',
        paragraphs: [
          'Suppose your taxable income for the year, after reliefs, is ₦12,000,000. You pay nothing on the first ₦800,000, ₦330,000 on the next ₦2,200,000, and ₦1,620,000 on the remaining ₦9,000,000. The total is ₦1,950,000, which is about 16% of your taxable income.',
        ],
      },
      {
        heading: 'Reliefs that lower your bill',
        paragraphs: ['The Joint Revenue Board’s 2026 guidelines list these. Keep proof of each one:'],
        list: [
          'Rent relief: 20% of the rent you paid in the year, up to ₦500,000.',
          'Pension contributions.',
          'National Housing Fund and national health insurance contributions.',
          'Life insurance premiums.',
          'Interest on a mortgage for the home you live in.',
        ],
      },
      {
        heading: 'If you were also taxed abroad',
        paragraphs: [
          'When a foreign country has already taxed the same income, you can claim a credit for that tax in Nigeria. Keep the certificate or statement that shows what was taken. Most foreign companies don’t deduct tax from contractors who work in Nigeria, so many remote workers have nothing to claim here.',
        ],
      },
      {
        heading: 'How to file',
        paragraphs: [
          'The tax service of your state of residence handles your personal income tax: the Lagos State Internal Revenue Service if you live in Lagos, or the FCT Internal Revenue Service in Abuja. It is where you live that counts, not your state of origin.',
        ],
        list: [
          'Get a tax ID if you don’t have one.',
          'Add up everything you earned from January to December 2026, from Nigeria and abroad.',
          'Gather your contract, invoices, payment statements and proof of reliefs.',
          'File your self-assessment return and pay by 31 March 2027.',
          'Keep the receipt and your records.',
        ],
      },
      {
        heading: 'Three things to ask your state tax office',
        paragraphs: ['We couldn’t find a clear official answer to these, so ask before you file:'],
        list: [
          'Which exchange rate to use for pay you received in dollars, pounds or euros.',
          'Which work costs you can deduct as a contractor, and what proof they want.',
          'Whether any exemption for foreign income applies to you. Don’t assume pay is tax-free because it came in through a bank or an approved channel.',
        ],
      },
      {
        heading: 'If you file late or not at all',
        paragraphs: [
          'The guidelines set fixed penalties for people who fail to register or to file a return. If you missed an earlier year, speak to your state tax office or a tax adviser before they contact you.',
          'This guide is general information, not tax advice. Rules change, and your case may differ. For large amounts, pay a chartered tax practitioner to check your return.',
        ],
      },
    ],
    sources: [
      { name: 'Joint Revenue Board of Nigeria: Personal Income Tax Guidelines, 24 February 2026 (PDF)', url: 'https://cms-api.jrb.gov.ng/api/publication-assets/file/2026-pit-guidelines-TJG3n9-T%20(1).pdf' },
      { name: 'PwC: Nigeria, taxes on personal income (reviewed 29 May 2026)', url: 'https://taxsummaries.pwc.com/nigeria/individual/taxes-on-personal-income' },
      { name: 'PwC: Nigeria, significant developments', url: 'https://taxsummaries.pwc.com/nigeria/individual/significant-developments' },
      { name: 'a2lance: Nigeria’s new tax law for freelancers, with section numbers', url: 'https://a2lance.com/blog/nigeria-tax-act-freelancers/' },
    ],
  },
  {
    slug: 'remote-job-interview-from-africa',
    title: 'How to prepare for a remote job interview from Africa',
    description: 'What to test the day before, answers to the questions African applicants get about time zones, power and internet, and what to ask the employer.',
    published: '2027-01-01',
    updated: '2027-01-01',
    author: 'Oshunwusi Oluwaseyi',
    sections: [
      {
        heading: 'The short answer',
        paragraphs: [
          'Prepare three things: a backup for power and internet, three short stories about work you have done, and clear answers on your time zone and how you can be hired. Employers abroad ask about the last one early, and a ready answer puts them at ease.',
        ],
      },
      {
        heading: 'The day before',
        paragraphs: [],
        list: [
          'Confirm the time in both time zones and write it down. Clocks change in the US and Europe but not in most of Africa.',
          'Open the meeting link and test your camera and microphone in the same app.',
          'Charge your laptop, phone and power bank.',
          'Buy data on a second network and test your phone’s hotspot with your laptop.',
          'Pick a quiet place with light in front of you, not behind you.',
          'Save the interviewer’s email on your phone, so you can write if the call drops.',
        ],
      },
      {
        heading: 'If the power or internet fails during the call',
        paragraphs: [
          'Say so early in the call: "If I drop, I’ll rejoin from my phone within two minutes." Then do exactly that. A quick, calm recovery shows the interviewer how you would handle the same problem at work.',
          'If video keeps breaking up, offer to turn your camera off and carry on by voice.',
        ],
      },
      {
        heading: 'Questions you will probably get',
        paragraphs: ['Write your own answers to these and say them out loud once:'],
        list: [
          '"What hours can you work?" Give them in the employer’s time zone: "I can work 9am to 1pm New York time every day."',
          '"How is your internet and power?" Name your main connection and your backup, such as fibre with a mobile hotspot, and an inverter.',
          '"Can we hire you in your country?" Say: "Yes, as a contractor, or through an employer of record."',
          '"How do you work when nobody is online?" Describe how you write updates, record problems and decide what to do next.',
          '"Why do you want to work remotely?" Talk about the work and the team, not about leaving your country.',
        ],
      },
      {
        heading: 'Prepare three short stories',
        paragraphs: [
          'Most questions about experience can be answered with one of three stories: a result you are proud of, a problem you fixed, and a disagreement you handled. For each, say what was happening, what you did and what changed, with a number if you have one. Keep each under two minutes.',
        ],
      },
      {
        heading: 'Ask the employer these',
        paragraphs: ['Save two or three for the end of the call:'],
        list: [
          'Which countries does the team live in now?',
          'Would I be a contractor or an employee, and who issues the contract?',
          'How do you pay people in my country, and in which currency?',
          'How many hours a day should I overlap with the team?',
          'What should the person in this role have done after three months?',
        ],
      },
      {
        heading: 'Test tasks',
        paragraphs: [
          'A short task is normal. Ask how long it should take and how it will be marked. If it would take more than a few hours, or looks like real work for a client, ask whether it is paid.',
        ],
      },
      {
        heading: 'After the call',
        paragraphs: [
          'Send a short thank-you the same day. Mention one thing you discussed and repeat the hours you can work. If you hear nothing by the date they gave you, write once to ask where things stand.',
          'A real employer never asks you to pay for the interview, for training or for equipment. If someone does, stop, and use "Report this job" if you found it on Korrect Jobs.',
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
