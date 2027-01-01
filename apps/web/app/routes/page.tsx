import { useMatches } from 'react-router';
import type { Route } from './+types/page';
import type { Locale } from '@kjobs/shared';
import { Link, alternates, useLocale } from '../lib/i18n';
import { UI } from '../lib/ui';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { OPERATOR } from '../lib/operator';
import { seoMeta } from '../lib/seo';

const CONTACT = 'info@korrectjobs.com';
const UPDATED = '30 December 2026';
const UPDATED_FR = '30 décembre 2026';

const PAGES: Record<string, { path: string; title: string; h1: string; description: string }> = {
  about: { path: '/about', title: 'About Korrect Jobs', h1: 'About Korrect Jobs', description: 'Korrect Jobs lists remote and local jobs for people in Africa and says on every job which countries can apply.' },
  sourcing: { path: '/how-we-source-jobs', title: 'How we source jobs', h1: 'How we source jobs', description: 'Where Korrect Jobs gets its jobs, how we decide who can apply, and how we check every job for scams before it goes live.' },
  scam: { path: '/report-a-scam', title: 'Report a scam', h1: 'Report a scam', description: 'Seen a job on Korrect Jobs that asks for money or looks fake? Here is how to report it and what happens next.' },
  privacy: { path: '/privacy', title: 'Privacy policy', h1: 'Privacy policy', description: 'What Korrect Jobs collects, why, how long we keep it, and how to get it deleted.' },
  terms: { path: '/terms', title: 'Terms of use', h1: 'Terms of use', description: 'The terms for using Korrect Jobs as a job seeker or an employer.' },
  contact: { path: '/contact', title: 'Contact Korrect Jobs', h1: 'Contact us', description: 'How to reach the Korrect Jobs team about a job, your alerts, posting a job or partnerships.' },
};

const PAGES_FR: Record<string, { title: string; h1: string; description: string }> = {
  about: { title: 'À propos de Korrect Jobs', h1: 'À propos de Korrect Jobs', description: 'Korrect Jobs publie des emplois à distance et locaux pour les personnes en Afrique et indique sur chaque offre quels pays peuvent postuler.' },
  sourcing: { title: 'D’où viennent nos offres', h1: 'D’où viennent nos offres', description: 'Où Korrect Jobs trouve ses offres, comment nous décidons qui peut postuler, et comment nous vérifions chaque offre contre les arnaques avant sa mise en ligne.' },
  scam: { title: 'Signaler une arnaque', h1: 'Signaler une arnaque', description: 'Vous avez vu sur Korrect Jobs une offre qui demande de l’argent ou semble fausse ? Voici comment la signaler et ce qui se passe ensuite.' },
  privacy: { title: 'Politique de confidentialité', h1: 'Politique de confidentialité', description: 'Ce que Korrect Jobs collecte, pourquoi, combien de temps nous le gardons, et comment le faire supprimer.' },
  terms: { title: 'Conditions d’utilisation', h1: 'Conditions d’utilisation', description: 'Les conditions d’utilisation de Korrect Jobs pour les candidats et les employeurs.' },
  contact: { title: 'Contacter Korrect Jobs', h1: 'Nous contacter', description: 'Comment joindre l’équipe Korrect Jobs au sujet d’une offre, de vos alertes, d’une publication ou d’un partenariat.' },
};

/** Route ids are "about" in English and "fr/about" in French. */
const pageId = (id: string | undefined) => (id ?? 'contact').replace(/^fr\//, '');

function pageText(id: string, locale: Locale) {
  const en = PAGES[id] ?? PAGES.contact!;
  const fr = PAGES_FR[id] ?? PAGES_FR.contact!;
  return locale === 'fr' ? { ...fr, path: en.path } : en;
}

export async function loader({ context }: Route.LoaderArgs) {
  const origin = context.config.PUBLIC_URL;
  const sources = await context.db
    .selectFrom('sources')
    .select(['name', 'tier', 'type', 'home_url', 'terms_url', 'schedule_minutes'])
    .where('enabled', '=', 1)
    .orderBy('tier')
    .orderBy('name')
    .execute();
  return {
    origin,
    sources: sources.map((s) => ({ name: s.name, tier: s.tier, type: s.type, home: s.home_url, terms: s.terms_url, every: s.schedule_minutes })),
  };
}

export const meta: Route.MetaFunction = ({ data, matches, location }) => {
  const id = pageId(matches[matches.length - 1]?.id);
  if (!PAGES[id] || !data) return [];
  const locale: Locale = location.pathname.startsWith('/fr/') ? 'fr' : 'en';
  const p = pageText(id, locale);
  const urls = alternates(data.origin, p.path);
  return seoMeta({ title: `${p.title} | Korrect Jobs`, description: p.description, canonical: urls[locale], alternates: urls, locale });
};

function every(min: number): string {
  if (!min) return 'when employers post';
  if (min < 60) return `every ${min} minutes`;
  if (min % 1440 === 0) return min === 1440 ? 'once a day' : `every ${min / 1440} days`;
  return `every ${min / 60} hours`;
}

function everyFr(min: number): string {
  if (!min) return 'quand les employeurs publient';
  if (min < 60) return `toutes les ${min} minutes`;
  if (min % 1440 === 0) return min === 1440 ? 'une fois par jour' : `tous les ${min / 1440} jours`;
  return min === 60 ? 'toutes les heures' : `toutes les ${min / 60} heures`;
}

function Body({ id, sources }: { id: string; sources: Route.ComponentProps['loaderData']['sources'] }) {
  switch (id) {
    case 'about':
      return (
        <>
          <p>
            Korrect Jobs is a job board for people who live in Africa. Most remote job boards leave you to work out whether a job accepts applicants from your country. We read
            each job, tag who can apply, and put the jobs you can actually get first.
          </p>
          <h2>What we do</h2>
          <ul>
            <li>Collect remote and local jobs from employers' own careers pages and from job boards whose terms allow it.</li>
            <li>Tag every job: open to your country, Africa-wide, Africa/EMEA, or worldwide.</li>
            <li>Check every job for scam signs before it goes live, and hold doubtful ones for a person to review.</li>
            <li>Send you to the original posting to apply. We never take applications or fees from job seekers.</li>
          </ul>
          <h2>Who runs it</h2>
          <p>
            Korrect Jobs is run from Lagos, Nigeria, by {OPERATOR.name}, a business name registered with Nigeria's Corporate Affairs Commission (registration number{' '}
            {OPERATOR.number}). It belongs to the Korrect family of sites.
          </p>
          <p>
            {OPERATOR.name} is owned by <a href={OPERATOR.owners.person.url}>{OPERATOR.owners.person.name}</a> and{' '}
            <a href={OPERATOR.owners.company.url}>{OPERATOR.owners.company.name}</a>. Oluwaseyi also writes our career guides.
          </p>
          <p>Our address is {OPERATOR.address}.</p>
          <p>
            <Link to="/how-we-source-jobs">Read how we source jobs</Link> or <Link to="/contact">get in touch</Link>.
          </p>
        </>
      );
    case 'sourcing':
      return (
        <>
          <p>
            Every job on Korrect Jobs shows where it came from, and the Apply button takes you to that original posting. This page lists our sources, how often we check them, and
            the checks every job goes through.
          </p>
          <h2>Our sources</h2>
          <table>
            <thead>
              <tr>
                <th scope="col">Source</th>
                <th scope="col">Kind</th>
                <th scope="col">Checked</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((s) => (
                <tr key={s.name}>
                  <td>{s.home ? <a href={s.home}>{s.name}</a> : s.name}</td>
                  <td>{s.type === 'employer' ? 'Posted on Korrect Jobs by the employer' : s.type === 'ats' ? "Employers' own careers pages" : 'Job board (free public feed)'}</td>
                  <td>{every(s.every)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>We only use feeds whose terms allow reuse, and we follow each board's attribution rules. Jobs from boards credit the board by name and link back to it.</p>
          <h2>How we decide who can apply</h2>
          <p>
            We read the countries, regions and time zones each job lists. A job that names countries gets "Open to [country]" for those countries. A job open across Africa gets
            "Africa-wide", one open across Europe, the Middle East and Africa gets "Africa/EMEA", and one with no location limit gets "Worldwide". When the text is unclear, a person
            reviews the job before it goes live.
          </p>
          <h2>How we check for scams</h2>
          <p>
            Before a job goes live we score it for scam signs: requests for fees, pay far above the norm, company details that don't match, and apply links to suspicious places.
            High scores are blocked; borderline ones wait for a moderator. You can report any job from its page.
          </p>
          <h2>How fresh the jobs are</h2>
          <p>We re-check each source on the schedule above. When a job is no longer listed at its source, we close it on Korrect Jobs at that check.</p>
        </>
      );
    case 'scam':
      return (
        <>
          <p>
            <strong>Legitimate employers never ask you to pay.</strong> No fees for training, equipment, visas or "processing". If anyone asks you for money after you found a job
            on Korrect Jobs, stop replying and tell us.
          </p>
          <h2>How to report a job</h2>
          <ol>
            <li>Open the job on Korrect Jobs.</li>
            <li>Tap "Report this job" under "Legitimate employers never ask you to pay".</li>
            <li>Pick what is wrong and add any details, such as the message you received.</li>
          </ol>
          <p>A moderator reviews every report. If you can't find the job any more, email {CONTACT} with the job title, company and what happened.</p>
          <h2>If you already paid</h2>
          <p>
            Contact your bank or mobile money provider straight away, keep every message and receipt, and report it to the police. Our guide{' '}
            <Link to="/guides/spot-a-fake-remote-job">How to spot a fake remote job</Link> explains the warning signs.
          </p>
        </>
      );
    case 'privacy':
      return (
        <>
          <p className="updated">Last updated {UPDATED}</p>
          <h2>What we collect</h2>
          <ul>
            <li>
              <strong>Job alerts:</strong> your email address and the search you saved, so we can send matching jobs.
            </li>
            <li>
              <strong>Employers:</strong> your work email, company name and the job you post.
            </li>
            <li>
              <strong>Reports:</strong> what you tell us about a job, and a scrambled form of your IP address to stop abuse.
            </li>
            <li>
              <strong>Your country choice:</strong> a cookie that remembers the country you picked under "Jobs for".
            </li>
            <li>
              <strong>Your language choice:</strong> a cookie that remembers whether you picked English or French.
            </li>
            <li>
              <strong>Visit statistics and ads:</strong> Google Analytics counts visits and the pages people open, and Google AdSense may show ads. Both use Google cookies;
              we never send them your name or email.
            </li>
            <li>
              <strong>Saved jobs:</strong> kept in your own browser only. We never see them.
            </li>
            <li>
              <strong>Recommendations:</strong> your recent searches and the jobs you opened are stored on your device, not on our servers. To suggest jobs, your
              browser sends us up to two search terms and two job categories; we don't keep them. Use "Clear my history" on the home page to wipe them.
            </li>
          </ul>
          <h2>Ads and cookies</h2>
          <p>Korrect Jobs shows ads from Google AdSense to keep the site free for job seekers.</p>
          <ul>
            <li>Third-party vendors, including Google, use cookies to show ads based on your earlier visits to this website or other websites.</li>
            <li>Google's advertising cookies let Google and its partners show you ads based on your visits to Korrect Jobs and other sites on the internet.</li>
            <li>
              You can turn off personalised ads in <a href="https://adssettings.google.com">Google's Ads Settings</a>. You can also opt out of some third-party vendors'
              cookies at <a href="https://www.aboutads.info/choices">aboutads.info/choices</a>.
            </li>
            <li>Your saved jobs and recent searches still stay on your own device. Ads don't change that.</li>
          </ul>
          <h2>What we don't do</h2>
          <p>We don't sell your data, and we don't take job applications. When you apply, you do it on the employer's or board's own site under their privacy policy.</p>
          <h2>How long we keep it</h2>
          <p>We keep your alert until you unsubscribe. Every alert email has a one-click unsubscribe link.</p>
          <h2>Your rights</h2>
          <p>
            To see, correct or delete what we hold about you, email {CONTACT}. Nigeria's Data Protection Act 2023 and similar laws in other African countries give you these
            rights.
          </p>
        </>
      );
    case 'terms':
      return (
        <>
          <p className="updated">Last updated {UPDATED}</p>
          <h2>For job seekers</h2>
          <p>
            Korrect Jobs is free. We list jobs from employers and other job boards and send you to the original posting to apply. We check jobs for scam signs, but we can't
            guarantee every listing, and the employer is responsible for its job and hiring process. Never pay anyone to get a job.
          </p>
          <h2>For employers</h2>
          <p>
            Posting is free. Your job must be a real opening, say honestly who can apply, and must not ask applicants for money at any stage. We may edit tags, hold a job for
            review, or remove it if it breaks these rules.
          </p>
          <h2>Content from other sites</h2>
          <p>Jobs from other boards and careers pages stay the property of their owners. We show them under each source's terms and link back to them.</p>
          <h2>Contact</h2>
          <p>Questions about these terms: {CONTACT}.</p>
        </>
      );
    default:
      return (
        <>
          <p>
            Email <a href={`mailto:${CONTACT}`}>{CONTACT}</a>. We reply within two working days.
          </p>
          <h2>Who you are writing to</h2>
          <p>
            Korrect Jobs is run by {OPERATOR.name}, a business name registered in Nigeria (registration number {OPERATOR.number}).
          </p>
          <p>{OPERATOR.address}</p>
          <h2>Quick answers</h2>
          <ul>
            <li>
              <strong>A job asked you to pay?</strong> <Link to="/report-a-scam">Report it</Link>.
            </li>
            <li>
              <strong>Too many alert emails?</strong> Use the unsubscribe link at the bottom of any alert.
            </li>
            <li>
              <strong>Hiring?</strong> <Link to="/post-a-job">Post a job for free</Link>.
            </li>
          </ul>
        </>
      );
  }
}

export default function Page({ loaderData: d }: Route.ComponentProps) {
  const matches = useMatches();
  const locale = useLocale();
  const id = pageId(matches[matches.length - 1]?.id);
  const p = pageText(PAGES[id] ? id : 'contact', locale);
  return (
    <main id="main" className="wrap page">
      <Breadcrumbs items={[{ name: UI[locale].home, to: '/' }, { name: p.h1 }]} />
      <h1>{p.h1}</h1>
      {locale === 'fr' ? <BodyFr id={id} sources={d.sources} /> : <Body id={id} sources={d.sources} />}
    </main>
  );
}

/** Privacy and terms: the English text binds; the French one helps readers. */
function BindingNote({ path }: { path: string }) {
  return (
    <p className="small">
      Cette traduction vous aide à lire nos règles. En cas de différence, la{' '}
      <a href={path} hrefLang="en" lang="en">
        version anglaise
      </a>{' '}
      fait foi.
    </p>
  );
}

function BodyFr({ id, sources }: { id: string; sources: Route.ComponentProps['loaderData']['sources'] }) {
  switch (id) {
    case 'about':
      return (
        <>
          <p>
            Korrect Jobs est un site d’emploi pour les personnes qui vivent en Afrique. La plupart des sites d’emploi à distance vous laissent deviner si une offre accepte les
            candidats de votre pays. Nous lisons chaque offre, indiquons qui peut postuler, et affichons d’abord les offres auxquelles vous avez vraiment accès.
          </p>
          <h2>Ce que nous faisons</h2>
          <ul>
            <li>Nous collectons des emplois à distance et locaux depuis les pages carrières des employeurs et des sites d’emploi dont les conditions l’autorisent.</li>
            <li>Nous étiquetons chaque offre : ouverte à votre pays, toute l’Afrique, Afrique/EMEA ou monde entier.</li>
            <li>Nous vérifions chaque offre contre les arnaques avant sa mise en ligne, et mettons de côté les offres douteuses pour qu’une personne les examine.</li>
            <li>Nous vous envoyons vers l’annonce d’origine pour postuler. Nous ne prenons jamais de candidatures ni de frais aux candidats.</li>
          </ul>
          <h2>Qui gère le site</h2>
          <p>
            Korrect Jobs est géré depuis Lagos, au Nigeria, par {OPERATOR.name}, un nom commercial enregistré auprès de la Corporate Affairs Commission du Nigeria (numéro{' '}
            {OPERATOR.number}). Il fait partie de la famille de sites Korrect.
          </p>
          <p>
            {OPERATOR.name} appartient à <a href={OPERATOR.owners.person.url}>{OPERATOR.owners.person.name}</a> et à{' '}
            <a href={OPERATOR.owners.company.url}>{OPERATOR.owners.company.name}</a>. Oluwaseyi écrit aussi nos guides carrière.
          </p>
          <p>Notre adresse : {OPERATOR.address}.</p>
          <p>
            <Link to="/how-we-source-jobs">Lire d’où viennent nos offres</Link> ou <Link to="/contact">nous écrire</Link>.
          </p>
        </>
      );
    case 'sourcing':
      return (
        <>
          <p>
            Chaque offre sur Korrect Jobs indique sa provenance, et le bouton Postuler vous mène à l’annonce d’origine. Cette page liste nos sources, la fréquence à laquelle
            nous les consultons et les vérifications de chaque offre.
          </p>
          <h2>Nos sources</h2>
          <table>
            <thead>
              <tr>
                <th scope="col">Source</th>
                <th scope="col">Type</th>
                <th scope="col">Consultée</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((s) => (
                <tr key={s.name}>
                  <td>{s.home ? <a href={s.home}>{s.name}</a> : s.name}</td>
                  <td>{s.type === 'employer' ? 'Publiée sur Korrect Jobs par l’employeur' : s.type === 'ats' ? 'Pages carrières des employeurs' : 'Site d’emploi (flux public gratuit)'}</td>
                  <td>{everyFr(s.every)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Nous n’utilisons que des flux dont les conditions autorisent la reprise, et nous suivons les règles de citation de chaque site. Les offres venant d’un site d’emploi
            citent ce site et renvoient vers lui.
          </p>
          <h2>Comment nous décidons qui peut postuler</h2>
          <p>
            Nous lisons les pays, régions et fuseaux horaires indiqués dans chaque offre. Une offre qui cite des pays reçoit « Ouvert au [pays] » pour ces pays. Une offre ouverte à
            toute l’Afrique reçoit « Toute l’Afrique », une offre ouverte à l’Europe, au Moyen-Orient et à l’Afrique reçoit « Afrique/EMEA », et une offre sans limite de lieu
            reçoit « Monde entier ». Quand le texte n’est pas clair, une personne examine l’offre avant sa mise en ligne.
          </p>
          <h2>Comment nous repérons les arnaques</h2>
          <p>
            Avant la mise en ligne, nous notons chaque offre selon les signes d’arnaque : demandes de frais, salaire bien au-dessus de la normale, informations d’entreprise qui ne
            concordent pas, liens de candidature vers des sites suspects. Les notes élevées sont bloquées ; les cas limites attendent un modérateur. Vous pouvez signaler
            n’importe quelle offre depuis sa page.
          </p>
          <h2>Des offres à jour</h2>
          <p>Nous consultons chaque source selon le rythme ci-dessus. Quand une offre n’est plus publiée à sa source, nous la fermons sur Korrect Jobs lors de cette consultation.</p>
        </>
      );
    case 'scam':
      return (
        <>
          <p>
            <strong>Un vrai employeur ne vous demande jamais de payer.</strong> Aucuns frais de formation, de matériel, de visa ou de « dossier ». Si quelqu’un vous demande de
            l’argent après que vous avez trouvé une offre sur Korrect Jobs, cessez de répondre et prévenez-nous.
          </p>
          <h2>Comment signaler une offre</h2>
          <ol>
            <li>Ouvrez l’offre sur Korrect Jobs.</li>
            <li>Touchez « Signaler cette offre » sous « Un vrai employeur ne vous demande jamais de payer ».</li>
            <li>Choisissez le problème et ajoutez des détails, par exemple le message reçu.</li>
          </ol>
          <p>Un modérateur examine chaque signalement. Si vous ne retrouvez plus l’offre, écrivez à {CONTACT} avec le titre du poste, l’entreprise et ce qui s’est passé.</p>
          <h2>Si vous avez déjà payé</h2>
          <p>
            Contactez tout de suite votre banque ou votre service de mobile money, gardez tous les messages et reçus, et portez plainte auprès de la police. Notre guide{' '}
            <Link to="/guides/spot-a-fake-remote-job">Comment repérer une fausse offre d’emploi à distance</Link> explique les signes d’alerte.
          </p>
        </>
      );
    case 'privacy':
      return (
        <>
          <p className="updated">Dernière mise à jour : {UPDATED_FR}</p>
          <BindingNote path="/privacy" />
          <h2>Ce que nous collectons</h2>
          <ul>
            <li>
              <strong>Alertes emploi :</strong> votre adresse e-mail et la recherche enregistrée, pour vous envoyer les offres correspondantes.
            </li>
            <li>
              <strong>Employeurs :</strong> votre e-mail professionnel, le nom de l’entreprise et l’offre publiée.
            </li>
            <li>
              <strong>Signalements :</strong> ce que vous nous dites d’une offre, et une version brouillée de votre adresse IP pour éviter les abus.
            </li>
            <li>
              <strong>Votre choix de pays :</strong> un cookie qui retient le pays choisi dans « Offres pour ».
            </li>
            <li>
              <strong>Votre choix de langue :</strong> un cookie qui retient si vous avez choisi l’anglais ou le français.
            </li>
            <li>
              <strong>Statistiques de visite et publicité :</strong> Google Analytics compte les visites et les pages ouvertes, et Google AdSense peut afficher des
              publicités. Les deux utilisent des cookies Google ; nous ne leur transmettons jamais votre nom ni votre e-mail.
            </li>
            <li>
              <strong>Offres enregistrées :</strong> gardées dans votre navigateur seulement. Nous ne les voyons jamais.
            </li>
            <li>
              <strong>Recommandations :</strong> vos dernières recherches et les offres que vous avez ouvertes restent sur votre appareil, pas sur nos serveurs. Pour vous
              suggérer des offres, votre navigateur nous envoie au plus deux termes de recherche et deux domaines ; nous ne les gardons pas. Utilisez « Effacer mon historique » sur
              la page d’accueil pour les effacer.
            </li>
          </ul>
          <h2>Publicités et cookies</h2>
          <p>Korrect Jobs affiche des publicités Google AdSense pour rester gratuit pour les chercheurs d’emploi.</p>
          <ul>
            <li>Des fournisseurs tiers, dont Google, utilisent des cookies pour afficher des publicités en fonction de vos visites précédentes sur ce site ou sur d’autres sites.</li>
            <li>Les cookies publicitaires de Google permettent à Google et à ses partenaires de vous montrer des publicités en fonction de vos visites sur Korrect Jobs et sur d’autres sites.</li>
            <li>
              Vous pouvez désactiver les publicités personnalisées dans les <a href="https://adssettings.google.com">Paramètres des annonces de Google</a>. Vous pouvez aussi
              refuser les cookies de certains fournisseurs tiers sur <a href="https://www.aboutads.info/choices">aboutads.info/choices</a>.
            </li>
            <li>Vos offres enregistrées et vos recherches récentes restent sur votre appareil. Les publicités n’y changent rien.</li>
          </ul>
          <h2>Ce que nous ne faisons pas</h2>
          <p>
            Nous ne vendons pas vos données et nous ne recevons pas de candidatures. Quand vous postulez, vous le faites sur le site de l’employeur ou du site d’emploi, sous sa
            propre politique de confidentialité.
          </p>
          <h2>Combien de temps nous les gardons</h2>
          <p>Nous gardons votre alerte jusqu’à votre désinscription. Chaque e-mail d’alerte contient un lien de désinscription en un clic.</p>
          <h2>Vos droits</h2>
          <p>
            Pour consulter, corriger ou supprimer ce que nous détenons sur vous, écrivez à {CONTACT}. La loi nigériane sur la protection des données de 2023 et des lois semblables
            dans d’autres pays africains vous donnent ces droits.
          </p>
        </>
      );
    case 'terms':
      return (
        <>
          <p className="updated">Dernière mise à jour : {UPDATED_FR}</p>
          <BindingNote path="/terms" />
          <h2>Pour les candidats</h2>
          <p>
            Korrect Jobs est gratuit. Nous publions des offres d’employeurs et d’autres sites d’emploi et vous envoyons vers l’annonce d’origine pour postuler. Nous vérifions les
            offres contre les arnaques, mais nous ne pouvons pas garantir chaque annonce, et l’employeur répond de son offre et de son recrutement. Ne payez jamais personne pour
            obtenir un emploi.
          </p>
          <h2>Pour les employeurs</h2>
          <p>
            La publication est gratuite. Votre offre doit correspondre à un vrai poste, dire honnêtement qui peut postuler et ne jamais demander d’argent aux candidats. Nous
            pouvons modifier les étiquettes, mettre une offre en attente de vérification ou la retirer si elle ne respecte pas ces règles.
          </p>
          <h2>Contenu d’autres sites</h2>
          <p>Les offres d’autres sites d’emploi et pages carrières restent la propriété de leurs auteurs. Nous les affichons selon les conditions de chaque source et renvoyons vers elles.</p>
          <h2>Contact</h2>
          <p>Questions sur ces conditions : {CONTACT}.</p>
        </>
      );
    default:
      return (
        <>
          <p>
            Écrivez à <a href={`mailto:${CONTACT}`}>{CONTACT}</a>. Nous répondons sous deux jours ouvrés.
          </p>
          <h2>À qui vous écrivez</h2>
          <p>
            Korrect Jobs est géré par {OPERATOR.name}, un nom commercial enregistré au Nigeria (numéro {OPERATOR.number}).
          </p>
          <p>{OPERATOR.address}</p>
          <h2>Réponses rapides</h2>
          <ul>
            <li>
              <strong>Une offre vous a demandé de payer ?</strong> <Link to="/report-a-scam">Signalez-la</Link>.
            </li>
            <li>
              <strong>Trop d’e-mails d’alerte ?</strong> Utilisez le lien de désinscription en bas de chaque alerte.
            </li>
            <li>
              <strong>Vous recrutez ?</strong> <Link to="/post-a-job">Publiez une offre gratuitement</Link>.
            </li>
          </ul>
        </>
      );
  }
}
