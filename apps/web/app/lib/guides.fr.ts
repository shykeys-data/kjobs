/**
 * French guides. Each one records the date of the English version it was translated from
 * (translatedFrom). When the English guide's `updated` date moves past it, the back office
 * lists the French guide as out of date, and the French page keeps showing until someone updates it.
 */
import type { Guide } from './guides';

export const GUIDES_FR: Guide[] = [
  {
    slug: 'spot-a-fake-remote-job',
    title: 'Comment repérer une fausse offre d’emploi à distance',
    description: 'Les signes qu’une offre d’emploi à distance est une arnaque, ce que font les vrais employeurs, et que faire si on vous demande de payer.',
    published: '2026-12-22',
    updated: '2026-12-22',
    translatedFrom: '2026-12-16',
    author: 'Oshunwusi Oluwaseyi',
    sections: [
      {
        heading: 'La réponse courte',
        paragraphs: [
          'Un vrai employeur ne vous demande jamais de payer pour postuler, suivre une formation, recevoir du matériel ou commencer à travailler. Si une offre demande de l’argent à une étape quelconque, traitez-la comme une arnaque et cessez de répondre.',
        ],
      },
      {
        heading: 'Les signes d’une fausse offre à distance',
        paragraphs: ['La plupart des fausses offres en montrent deux ou trois à la fois :'],
        list: [
          'On vous demande des frais de formation, d’ordinateur, de kit de démarrage, de visa ou de « dossier ».',
          'On vous offre le poste après une courte discussion sur WhatsApp ou Telegram, sans vrai entretien.',
          'Le salaire dépasse de loin celui d’offres semblables, pour très peu de travail.',
          'Le recruteur écrit depuis une adresse e-mail gratuite tout en se disant employé d’une grande entreprise.',
          'On vous demande vos identifiants bancaires, votre carte ou une copie de votre pièce d’identité avant tout contrat.',
          'On vous presse de décider aujourd’hui, ou on vous dit que l’offre ira à quelqu’un d’autre dans quelques heures.',
          'On vous envoie un chèque ou de l’argent et on vous demande d’en renvoyer une partie, à l’expéditeur ou à quelqu’un d’autre.',
        ],
      },
      {
        heading: 'Ce que font les vrais employeurs',
        paragraphs: [
          'Un vrai recrutement passe par une candidature sur la page carrières de l’entreprise ou sur un site d’emploi connu, au moins un entretien par vidéo ou par téléphone, et une offre écrite avant toute autre chose. Si le poste demande du matériel, l’employeur vous l’envoie ou le paie.',
          'Pour vérifier une entreprise, allez sur son site directement (pas par un lien reçu dans un message), retrouvez l’offre sur sa propre page carrières et cherchez sur LinkedIn la personne qui vous a contacté.',
        ],
      },
      {
        heading: 'Comment Korrect Jobs vérifie les offres',
        paragraphs: [
          'Chaque offre sur Korrect Jobs renvoie à la page où elle a d’abord été publiée : vous postulez donc sur le site de l’employeur. Avant la mise en ligne, nous notons chaque offre selon les signes d’arnaque, comme les demandes de frais ou des informations d’entreprise qui ne concordent pas, et nous mettons de côté les offres douteuses pour qu’une personne les examine.',
          'Aucune vérification n’attrape tout. Si une offre sur Korrect Jobs vous demande de payer, utilisez « Signaler cette offre » sur sa page et un modérateur l’examinera.',
        ],
      },
      {
        heading: 'Si vous avez déjà payé',
        paragraphs: [
          'Arrêtez d’envoyer de l’argent, gardez tous les messages et reçus, et contactez tout de suite votre banque ou votre service de mobile money pour savoir si le paiement peut être bloqué. Signalez l’arnaque à la police de votre pays et à la plateforme où vous avez rencontré le recruteur.',
        ],
      },
    ],
  },
  {
    slug: 'who-can-apply-tags',
    title: 'Ce que veulent dire « Ouvert à », « Toute l’Afrique », « Afrique/EMEA » et « Monde entier » sur une offre',
    description: 'Comment Korrect Jobs détermine quels pays africains peuvent postuler à un emploi à distance, et ce que chaque étiquette signifie pour vous.',
    published: '2026-12-22',
    updated: '2026-12-22',
    translatedFrom: '2026-12-16',
    author: 'Oshunwusi Oluwaseyi',
    sections: [
      {
        heading: 'La réponse courte',
        paragraphs: [
          'Chaque offre sur Korrect Jobs porte une étiquette qui dit qui peut postuler. L’étiquette vient du texte de l’offre : les pays, régions ou fuseaux horaires que l’employeur indique.',
        ],
      },
      {
        heading: 'Ce que signifie chaque étiquette',
        paragraphs: [],
        list: [
          '« Ouvert au [votre pays] » : l’employeur cite votre pays dans la liste des lieux où il recrute.',
          '« Non ouvert au [votre pays] » : l’employeur cite des pays précis et le vôtre n’en fait pas partie.',
          '« Toute l’Afrique » : toute personne qui vit dans un pays africain peut postuler.',
          '« Afrique/EMEA » : l’offre est ouverte en Europe, au Moyen-Orient et en Afrique. Certains employeurs EMEA préfèrent quand même certains pays : lisez la description.',
          '« Monde entier » : l’employeur accepte les candidats de partout.',
        ],
      },
      {
        heading: 'Pourquoi votre pays s’affiche en premier',
        paragraphs: [
          'Korrect Jobs utilise votre localisation, ou le pays choisi dans « Offres pour » en haut de la page, pour afficher d’abord les offres auxquelles vous pouvez postuler. Changer de pays ne change que l’ordre et les étiquettes. Les pages d’offres et de pays gardent la même adresse pour tout le monde.',
        ],
      },
      {
        heading: 'Quand une étiquette semble fausse',
        paragraphs: [
          'Les employeurs changent parfois leurs règles après publication. Si une étiquette vous semble fausse, utilisez « Signaler cette offre » et choisissez « Étiquette “qui peut postuler” erronée ». Un modérateur vérifie l’annonce d’origine et corrige l’étiquette.',
        ],
      },
    ],
  },
];
