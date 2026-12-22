/**
 * Documents légaux de l'instance https://id.bloume.fr, réservée à Bloume SAS. Ils ne sont
 * affichés que sur ce domaine (voir legal-host.ts) : BloumeID est open source. Le français est la version de référence, legal-documents.en.ts en est la traduction.
 *
 * La politique de confidentialité décrit le comportement réel du code : la mettre à jour
 * avec tout changement de collecte, de durée de conservation, de cookie ou d'hébergeur.
 */

export interface LegalSection {
  heading: string;
  paragraphs?: string[];
  list?: string[];
}

export interface LegalDocument {
  title: string;
  intro: string;
  sections: LegalSection[];
}

export const LEGAL_UPDATED_AT = "2026-12-22";

const PUBLISHER =
  "Bloume SAS, société par actions simplifiée au capital de 50 €, RCS Paris 101 954 873, 59 rue de Ponthieu, 75008 Paris";

const MEDIATION_PARAGRAPHS = [
  "Adressez d'abord une réclamation écrite à support@bloumechat.com en indiquant votre identité, le service concerné, les faits et les pièces utiles.",
  "À défaut d'accord amiable ou en l'absence de réponse dans un délai raisonnable d'un (1) mois, le client consommateur au sens de l'article L.612-2 du Code de la consommation peut saisir gratuitement le médiateur de la consommation : La Société Médiation Professionnelle, Alteritae, 5 rue Salvaing, 12000 Rodez, www.mediateur-consommation-smp.fr.",
];

export const PRIVACY_POLICY: LegalDocument = {
  title: "Politique de confidentialité",
  intro:
    "BloumeID reconnaît un appareil à partir de ses caractéristiques techniques afin de détecter la fraude, les robots et les abus. Cette page décrit les données traitées par l'instance https://id.bloume.fr, pourquoi, combien de temps, et comment exercer vos droits (RGPD et loi Informatique et Libertés). Cette instance est utilisée uniquement par Bloume SAS pour ses propres services. Les autres installations du logiciel BloumeID, open source, ne sont pas couvertes.",
  sections: [
    {
      heading: "Qui est responsable",
      paragraphs: [
        `Le responsable du traitement est ${PUBLISHER}, pour le site id.bloume.fr, sa démonstration, sa console d'administration et les services de Bloume SAS qui utilisent BloumeID. Contact : contact@bloume.fr.`,
      ],
    },
    {
      heading: "Données collectées dans votre navigateur",
      paragraphs: [
        "Sur la page d'accueil de id.bloume.fr (démonstration lancée à l'ouverture de la page) et sur les services de Bloume SAS qui intègrent BloumeID, un script lit des caractéristiques de votre navigateur et de votre appareil :",
      ],
      list: [
        "Rendu graphique et audio : empreintes canvas, WebGL, WebGPU et audio, fabricant et modèle de la carte graphique.",
        "Matériel et écran : nombre de cœurs, mémoire approximative, écran tactile, résolution, couleurs, préférences d'affichage, nombre de micros, caméras et haut-parleurs (sans les activer), formats multimédias pris en charge, disposition du clavier.",
        "Logiciel et réglages : navigateur et système (user-agent et indications client), polices détectées, fuseau horaire, langues, voix de synthèse, calculs propres au moteur JavaScript, stockage disponible et quota, signaux Do Not Track et Global Privacy Control.",
        "Réseau : type et qualité de connexion, types de candidats WebRTC et présence d'une adresse locale (aucun serveur externe n'est contacté et l'adresse locale n'est pas transmise).",
        "Indices d'automatisation ou de masquage : robot, navigateur modifié, machine virtuelle, navigation privée, navigateur Tor.",
      ],
    },
    {
      heading: "Données établies par le serveur",
      list: [
        "Adresse IP, sous-réseau, user-agent, origine de la requête et empreinte de la connexion (JA4).",
        "Opérateur réseau (ASN), pays, ville et coordonnées approximatives déduits de l'adresse IP à partir d'une base locale GeoLite2. Aucune géolocalisation GPS n'est demandée.",
        "Indicateurs VPN, proxy, Tor ou centre de données, niveau de risque, degré de confiance, règle de sécurité appliquée, date et durée de l'analyse.",
        "Identifiants de visiteur et de requête, première et dernière visite, nombre de visites. Sur un même service, deux navigateurs du même appareil et du même sous-réseau peuvent être rattachés au même visiteur pendant 30 jours.",
        "Informations facultatives jointes par le service concerné (par exemple un identifiant de compte ou une étiquette), ainsi que les statuts, étiquettes et notes ajoutés par un administrateur.",
      ],
    },
    {
      heading: "Finalités et bases légales",
      list: [
        "Détecter la fraude, les robots, les comptes multiples et les abus sur les services de Bloume SAS : intérêt légitime à les protéger. Lorsque la loi l'exige, la lecture des informations de votre appareil est soumise à votre consentement, recueilli par le service concerné.",
        "Présenter le fonctionnement de BloumeID par la démonstration de la page d'accueil : intérêt légitime. Le résultat de la démonstration n'est pas enregistré en base.",
        "Sécuriser le service et la console (limitation du débit, protection contre le rejeu, sessions) : intérêt légitime.",
      ],
    },
    {
      heading: "Décisions automatisées",
      paragraphs: [
        "BloumeID calcule un niveau de risque et, selon les règles configurées, recommande d'autoriser, de vérifier, de signaler ou de bloquer une requête. C'est le service de Bloume SAS concerné qui applique la décision. Si elle vous affecte, vous pouvez demander une intervention humaine, exprimer votre point de vue et la contester en écrivant à contact@bloume.fr.",
      ],
    },
    {
      heading: "Durées de conservation",
      list: [
        "Événements d'analyse (empreinte, caractéristiques, adresse IP, localisation approximative) : 90 jours, puis suppression par une purge automatique.",
        "Profils de visiteurs (identifiant, empreinte matérielle, dates, compteurs, notes) et historique des notifications envoyées au service concerné (qui contient l'adresse IP) : tant que ce service reste enregistré sur BloumeID, ou jusqu'à une demande d'effacement.",
        "Compteurs anti-abus : de 1 minute à 1 heure. Jetons anti-rejeu : 10 minutes au plus.",
        "Session d'administration : 24 heures.",
        "Des copies de sauvegarde de la base, réalisées lors des mises à jour, peuvent conserver ces données plus longtemps.",
      ],
    },
    {
      heading: "Destinataires et sous-traitants",
      paragraphs: [
        "Seules les personnes habilitées et les services de Bloume SAS accèdent aux données. Elles ne sont ni vendues, ni louées, ni utilisées à des fins publicitaires.",
      ],
      list: [
        "Cloudflare, Inc. (États-Unis) : diffusion et protection du site. L'ensemble du trafic, dont votre adresse IP, transite par son réseau.",
        "VeryCloud SASU (France) et, pour certains sites, JSBCloud (ALTISCORE SAS, France) : hébergement. Un transfert de l'hébergement de VeryCloud vers JSBCloud est prévu fin 2027.",
        "Datalix (Allemagne) : hébergement des données.",
      ],
    },
    {
      heading: "Transferts hors Union européenne",
      paragraphs: [
        "L'intervention de Cloudflare peut entraîner un traitement aux États-Unis ou dans d'autres pays. Ces transferts sont encadrés par les mécanismes prévus par le RGPD (décision d'adéquation « Data Privacy Framework » ou clauses contractuelles types).",
        "Les listes de réseaux à risque et les bases de géolocalisation sont téléchargées par le serveur depuis des sources tierces, sans qu'aucune donnée de visiteur leur soit envoyée.",
      ],
    },
    {
      heading: "Cookies et stockage local",
      paragraphs: [
        "BloumeID n'utilise aucun cookie publicitaire ni de mesure d'audience. Le script d'analyse ne dépose ni cookie ni donnée dans le stockage de votre navigateur ; il lit en revanche les caractéristiques décrites ci-dessus. Le site id.bloume.fr enregistre seulement :",
      ],
      list: [
        "bloumeid_admin_session (cookie, 24 heures) : session d'un administrateur connecté.",
        "bloumeid_locale et bloumeid_theme (stockage local) : langue et thème choisis.",
        "bloumeid_density et bloumeid_time_range (stockage local) : réglages d'affichage de la console.",
      ],
    },
    {
      heading: "Vos droits",
      paragraphs: [
        "Vous disposez d'un droit d'accès, de rectification, d'effacement, de limitation, d'opposition et de portabilité, ainsi que du droit de définir des directives sur le sort de vos données après votre décès.",
        "Écrivez à contact@bloume.fr. Comme BloumeID ne connaît pas votre nom, indiquez le service concerné et, si possible, votre identifiant de visiteur, ou à défaut l'adresse IP et la date de la visite.",
        "Nous répondons sous un mois. Vous pouvez aussi saisir la CNIL : 3 place de Fontenoy, TSA 80715, 75334 Paris Cedex 07, www.cnil.fr.",
      ],
    },
    {
      heading: "Sécurité et évolution",
      paragraphs: [
        "Les échanges sont chiffrés (HTTPS), les envois du script sont protégés contre le rejeu et la console est réservée aux détenteurs de la clé d'administration.",
        "Cette politique est mise à jour quand le service change. La date en tête de page indique la version en vigueur.",
      ],
    },
  ],
};

export const TERMS_OF_USE: LegalDocument = {
  title: "Conditions générales d'utilisation",
  intro: `Les présentes conditions encadrent l'utilisation de l'instance BloumeID accessible sur https://id.bloume.fr, éditée par ${PUBLISHER}. En utilisant le site, la démonstration ou l'API, vous les acceptez.`,
  sections: [
    {
      heading: "Objet",
      paragraphs: [
        "BloumeID est un service d'identification technique des appareils et de détection des robots, de la fraude et des connexions à risque. Il comprend une présentation publique avec une démonstration, un script client, une API et une console d'administration. L'instance id.bloume.fr sert uniquement aux besoins de Bloume SAS et n'est proposée à aucun tiers.",
        "Le code source de BloumeID est publié sous licence MIT. Cette licence régit la réutilisation du code ; les présentes conditions ne portent que sur le service hébergé par Bloume SAS, pas sur les installations hébergées par des tiers.",
      ],
    },
    {
      heading: "Accès",
      paragraphs: [
        "La consultation du site et la démonstration sont gratuites et sans compte. Aucun paiement n'est effectué sur ce site.",
        "La console, l'API et les clés sont réservées à Bloume SAS et aux personnes qu'elle habilite. Toute compromission d'une clé doit être signalée sans délai.",
      ],
    },
    {
      heading: "Usages interdits",
      list: [
        "Utiliser l'API ou les clés de cette instance sans autorisation de Bloume SAS.",
        "Perturber le service, contourner ses limitations ou protections, ou tenter d'accéder à la console ou aux données d'autrui.",
        "Envoyer des données falsifiées pour fausser les résultats ou saturer le service.",
      ],
    },
    {
      heading: "Portée des résultats",
      paragraphs: [
        "Les identifiants, scores et recommandations sont des estimations techniques. Des faux positifs et des faux négatifs sont possibles. Ils ne prouvent ni l'identité d'une personne ni l'existence d'une fraude, et un réexamen humain peut être demandé à contact@bloume.fr.",
      ],
    },
    {
      heading: "Disponibilité et responsabilité",
      paragraphs: [
        "Bloume SAS s'efforce d'assurer la disponibilité du service sans la garantir, sauf engagement écrit distinct. Des interruptions peuvent survenir pour maintenance ou pour des raisons indépendantes de sa volonté.",
        "Bloume SAS peut suspendre un accès ou une clé en cas de manquement aux présentes conditions ou de risque pour la sécurité du service. Rien dans ces conditions ne limite les droits que la loi accorde aux consommateurs.",
      ],
    },
    {
      heading: "Signaler un problème",
      paragraphs: [
        "Pour signaler un abus, un contenu illicite ou une faille de sécurité, écrivez à contact@bloume.fr en précisant les faits. Ne publiez pas une faille avant qu'elle ait pu être corrigée.",
      ],
    },
    {
      heading: "Réclamations et médiation de la consommation",
      paragraphs: MEDIATION_PARAGRAPHS,
    },
    {
      heading: "Données personnelles, évolution et droit applicable",
      paragraphs: [
        "Le traitement des données est décrit dans la politique de confidentialité. Ces conditions peuvent évoluer ; la version en ligne fait foi.",
        "Le droit français s'applique. En cas de litige, une solution amiable est recherchée en priorité, puis les tribunaux compétents sont saisis.",
      ],
    },
  ],
};

export const LEGAL_NOTICE: LegalDocument = {
  title: "Mentions légales",
  intro:
    "Informations prévues par la loi n° 2004-575 du 21 juin 2004 pour la confiance dans l'économie numérique, pour le site https://id.bloume.fr.",
  sections: [
    {
      heading: "Éditeur",
      list: [
        "Bloume SAS, société par actions simplifiée au capital de 50 €.",
        "SIREN 101 954 873, RCS Paris. TVA intracommunautaire : FR 60 101954873.",
        "Siège social : 59 rue de Ponthieu, 75008 Paris, France.",
        "E-mail : contact@bloume.fr. Téléphone : 06 98 35 09 58.",
        "Directeur de la publication : Beaufort Wesley Clotaire.",
      ],
    },
    {
      heading: "Hébergement",
      list: [
        "Hébergeur principal : VeryCloud SASU, RCS Paris 943 573 584, 60 rue François 1er, 75008 Paris, France. support@verycloud.fr, https://verycloud.fr.",
        "Hébergeur de certains sites : JSBCloud (ALTISCORE SAS), RCS Annecy 933 804 676, 4A avenue Auguste Renoir, 74960 Annecy, France. 09 72 19 05 99, contact@jsbcloud.com.",
        "Hébergement des données : Datalix, Theodor-Heuss-Str. 1, 97230 Estenfeld, Allemagne. +49 9367 4088974, info@datalix.de.",
        "Diffusion et protection du site : Cloudflare, Inc., 101 Townsend Street, San Francisco, CA 94107, États-Unis.",
      ],
      paragraphs: ["Un transfert de l'hébergement de VeryCloud vers JSBCloud est prévu fin 2027."],
    },
    {
      heading: "Réclamations et médiation de la consommation",
      paragraphs: MEDIATION_PARAGRAPHS,
    },
    {
      heading: "Propriété intellectuelle",
      paragraphs: [
        "La marque, le logo et les contenus du site appartiennent à Bloume SAS ou à leurs auteurs. Le code source de BloumeID est diffusé sous licence MIT. Les bases GeoLite2 sont fournies par MaxMind (https://www.maxmind.com) selon leurs propres conditions.",
      ],
    },
    {
      heading: "Données personnelles",
      paragraphs: [
        "Le traitement des données et l'exercice de vos droits sont décrits dans la politique de confidentialité. Contact : contact@bloume.fr.",
      ],
    },
  ],
};
