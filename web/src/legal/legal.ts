// The built-in terms of use and privacy policy (lot 7), shown when the operator gives no
// pages of their own (TERMS_URL, PRIVACY_URL). They are written for a free server run by one
// person or a small group, and are a starting point, not legal advice: docs/deploy.md asks
// the operator to read them and adapt them. Changing them means changing BUILT_IN_TERMS in
// api/src/config/config.ts, so everyone is asked to accept them again.
//
// They are data, not t() sentences: each language is written whole, so a paragraph reads as
// one text. `{operator}`, `{contact}`, `{site}`, `{quota}` and `{purge}` are filled in from
// the server's settings.

import type { Lang } from '../lib/i18n.ts';

export type LegalSection = { heading: string; paragraphs: string[] };
export type LegalText = { title: string; sections: LegalSection[] };
export type LegalVars = { operator: string; contact: string; site: string; quota: string; purge: string };

const TERMS: Record<Lang, LegalText> = {
  en: {
    title: 'Terms of use',
    sections: [
      { heading: 'Who runs this service', paragraphs: [
        'paperclip at {site} is run by {operator}, whom you can reach at {contact}. paperclip is free software, and this server is free to use: there is no paid plan.',
        'By creating an account or using this server, you accept these terms and its privacy policy.',
      ] },
      { heading: 'Your account', paragraphs: [
        'Keep your password to yourself: what is done with your account is your responsibility. You must be at least 16 years old, or the age at which the law where you live lets you accept these terms on your own.',
      ] },
      { heading: 'What you put in paperclip stays yours', paragraphs: [
        'You keep every right to your projects, sources, documents, pictures and texts. You allow the operator only what running the service needs: storing them, showing them to the people you share them with, and showing a piece you publish to its readers.',
        'You can download everything your account holds at any time (Settings, Export everything), and delete it.',
      ] },
      { heading: 'What you may not do', paragraphs: [
        'Store, share or publish anything that is against the law; that harasses, threatens or incites hatred; that reveals someone’s private information without their consent; or that copies someone else’s work without permission.',
        'Use the server to send advertising or messages people did not ask for, to spread harmful links, or to get around its limits; or try to break into it, slow it down or overload it.',
      ] },
      { heading: 'Limits', paragraphs: [
        'Each account may store {quota}. Files have a maximum size, and some actions are limited in number per hour. The operator may change these limits, because the server is shared.',
      ] },
      { heading: 'Reports and removal', paragraphs: [
        'Anyone can report a published page. The operator may remove a page, or suspend an account, that breaks these terms or the law. If that happens to you, you can write to {contact} to ask why or to contest it.',
      ] },
      { heading: 'AI', paragraphs: [
        'paperclip works with AI services through your own key or account. What you send them is covered by their terms, not by these.',
      ] },
      { heading: 'No warranty', paragraphs: [
        'The service is provided as it is, with no warranty, by someone who does not charge for it. Keep your own copies of what matters to you. As far as the law allows, the operator is not liable for lost data or for interruptions of the service.',
      ] },
      { heading: 'Ending', paragraphs: [
        'You can delete your account at any time (Settings, Delete your account). The operator may close the service; they will try to warn you in time to download your data.',
      ] },
      { heading: 'Changes', paragraphs: [
        'When these terms change, you will be asked to accept them again before you go on using paperclip.',
      ] },
    ],
  },
  fr: {
    title: 'Conditions d’utilisation',
    sections: [
      { heading: 'Qui fait fonctionner ce service', paragraphs: [
        'paperclip, à l’adresse {site}, est exploité par {operator}, que vous pouvez joindre à {contact}. paperclip est un logiciel libre, et ce serveur est gratuit : il n’y a pas d’offre payante.',
        'En créant un compte ou en utilisant ce serveur, vous acceptez ces conditions et sa politique de confidentialité.',
      ] },
      { heading: 'Votre compte', paragraphs: [
        'Gardez votre mot de passe pour vous : ce qui est fait avec votre compte relève de votre responsabilité. Vous devez avoir au moins 15 ans, ou l’âge auquel la loi de votre pays vous permet d’accepter seul ces conditions.',
      ] },
      { heading: 'Ce que vous mettez dans paperclip reste à vous', paragraphs: [
        'Vous gardez tous vos droits sur vos projets, sources, documents, images et textes. Vous autorisez seulement l’exploitant à ce qu’exige le service : les conserver, les montrer aux personnes avec qui vous les partagez, et montrer à ses lecteurs un texte que vous publiez.',
        'Vous pouvez télécharger à tout moment tout ce que contient votre compte (Réglages, Tout exporter), et le supprimer.',
      ] },
      { heading: 'Ce qui est interdit', paragraphs: [
        'Conserver, partager ou publier ce qui est contraire à la loi ; ce qui harcèle, menace ou incite à la haine ; ce qui révèle les informations privées d’une personne sans son accord ; ce qui copie l’œuvre d’autrui sans autorisation.',
        'Se servir du serveur pour envoyer de la publicité ou des messages non sollicités, diffuser des liens malveillants ou contourner ses limites ; tenter de s’y introduire, de le ralentir ou de le surcharger.',
      ] },
      { heading: 'Limites', paragraphs: [
        'Chaque compte peut conserver {quota}. Les fichiers ont une taille maximale, et certaines actions sont limitées en nombre par heure. L’exploitant peut modifier ces limites, parce que le serveur est partagé.',
      ] },
      { heading: 'Signalements et retraits', paragraphs: [
        'Tout le monde peut signaler une page publiée. L’exploitant peut retirer une page, ou suspendre un compte, qui enfreint ces conditions ou la loi. Si cela vous arrive, vous pouvez écrire à {contact} pour en demander la raison ou la contester.',
      ] },
      { heading: 'IA', paragraphs: [
        'paperclip fonctionne avec des services d’IA par votre propre clé ou votre propre compte. Ce que vous leur envoyez relève de leurs conditions, pas de celles-ci.',
      ] },
      { heading: 'Aucune garantie', paragraphs: [
        'Le service est fourni tel quel, sans garantie, par quelqu’un qui ne le fait pas payer. Gardez vos propres copies de ce qui compte pour vous. Dans la mesure où la loi le permet, l’exploitant n’est pas responsable des données perdues ni des interruptions du service.',
      ] },
      { heading: 'Fin', paragraphs: [
        'Vous pouvez supprimer votre compte à tout moment (Réglages, Supprimer votre compte). L’exploitant peut fermer le service ; il s’efforcera de vous prévenir à temps pour que vous téléchargiez vos données.',
      ] },
      { heading: 'Modifications', paragraphs: [
        'Quand ces conditions changent, il vous est demandé de les accepter de nouveau avant de continuer à utiliser paperclip.',
      ] },
    ],
  },
};

const PRIVACY: Record<Lang, LegalText> = {
  en: {
    title: 'Privacy policy',
    sections: [
      { heading: 'Who is responsible', paragraphs: [
        '{operator} runs this server ({site}) and is responsible for the personal data it holds. Write to {contact} about anything in this policy.',
      ] },
      { heading: 'What is kept', paragraphs: [
        'Your account: your email address, your name, and your password in a form that cannot be read back (never the password itself). If you sign in with GitHub or Google, the id of that account.',
        'What you put in paperclip: projects, sources, documents, pictures, comments, writing and published pieces, and who you share them with or are friends with.',
        'Your AI connections: the keys you save are stored encrypted, and are sent only to the AI service they belong to, when you use it.',
        'For security: your sessions, with the address and browser they were opened from, and the server’s logs (addresses, errors), kept for a short time.',
      ] },
      { heading: 'Why', paragraphs: [
        'To provide the service you signed up for, and to keep it safe and free of abuse. Nothing is used for advertising, profiling or sold, and there are no trackers: the only cookie keeps you signed in.',
      ] },
      { heading: 'Who sees it', paragraphs: [
        'The people you share a project with, your friends (the sources you did not hide from them), and the readers of what you publish. The operator, when running the server or handling a report needs it.',
        'Emails (sign-in links, invitations) go through an email provider. What you send to an AI goes to the AI service you connected.',
      ] },
      { heading: 'How long', paragraphs: [
        'As long as your account exists. A project you delete is removed for good after {purge} days. Deleting your account removes everything it holds. Backups keep a copy for a limited time, until they are replaced.',
      ] },
      { heading: 'Your rights', paragraphs: [
        'You can see, download and correct your data in Settings (Export everything gives all of it, in a file other software can read), and delete your account there. For anything else, including objecting to a use of your data, write to {contact}.',
        'You can also complain to your data protection authority.',
      ] },
    ],
  },
  fr: {
    title: 'Politique de confidentialité',
    sections: [
      { heading: 'Qui est responsable', paragraphs: [
        '{operator} exploite ce serveur ({site}) et est responsable des données personnelles qu’il contient. Écrivez à {contact} pour toute question sur cette politique.',
      ] },
      { heading: 'Ce qui est conservé', paragraphs: [
        'Votre compte : votre adresse e-mail, votre nom, et votre mot de passe sous une forme qui ne permet pas de le relire (jamais le mot de passe lui-même). Si vous vous connectez avec GitHub ou Google, l’identifiant de ce compte.',
        'Ce que vous mettez dans paperclip : projets, sources, documents, images, commentaires, textes et pages publiées, ainsi que les personnes avec qui vous les partagez ou dont vous êtes ami.',
        'Vos connexions à une IA : les clés que vous enregistrez sont chiffrées, et ne sont envoyées qu’au service d’IA auquel elles appartiennent, quand vous l’utilisez.',
        'Pour la sécurité : vos sessions, avec l’adresse et le navigateur d’où elles ont été ouvertes, et les journaux du serveur (adresses, erreurs), conservés peu de temps.',
      ] },
      { heading: 'Pourquoi', paragraphs: [
        'Pour fournir le service auquel vous vous êtes inscrit, et le garder sûr et sans abus. Rien n’est utilisé pour de la publicité ou du profilage, ni vendu, et il n’y a aucun traceur : le seul cookie vous garde connecté.',
      ] },
      { heading: 'Qui y a accès', paragraphs: [
        'Les personnes avec qui vous partagez un projet, vos amis (les sources que vous ne leur avez pas cachées), et les lecteurs de ce que vous publiez. L’exploitant, quand le fonctionnement du serveur ou le traitement d’un signalement l’exige.',
        'Les e-mails (liens de connexion, invitations) passent par un prestataire d’envoi. Ce que vous envoyez à une IA va au service d’IA que vous avez connecté.',
      ] },
      { heading: 'Combien de temps', paragraphs: [
        'Tant que votre compte existe. Un projet que vous supprimez est effacé définitivement au bout de {purge} jours. Supprimer votre compte efface tout ce qu’il contient. Les sauvegardes en gardent une copie pour un temps limité, jusqu’à ce qu’elles soient remplacées.',
      ] },
      { heading: 'Vos droits', paragraphs: [
        'Vous pouvez consulter, télécharger et corriger vos données dans les Réglages (Tout exporter les donne toutes, dans un fichier lisible par d’autres logiciels), et y supprimer votre compte. Pour toute autre demande, y compris pour vous opposer à un usage de vos données, écrivez à {contact}.',
        'Vous pouvez aussi adresser une réclamation à l’autorité de protection des données de votre pays (en France, la CNIL).',
      ] },
    ],
  },
};

const fill = (s: string, vars: LegalVars) => s.replace(/\{(operator|contact|site|quota|purge)\}/g, (_, k: keyof LegalVars) => vars[k]);

/** The terms or the privacy policy in this language, with the server's details filled in. */
export function legalText(which: 'terms' | 'privacy', lang: Lang, vars: LegalVars): LegalText {
  const text = (which === 'terms' ? TERMS : PRIVACY)[lang];
  return {
    title: text.title,
    sections: text.sections.map((s) => ({ heading: s.heading, paragraphs: s.paragraphs.map((p) => fill(p, vars)) })),
  };
}
