/**
 * English translation of legal-documents.ts, shown for every non-French locale.
 * The French text prevails: change both files together.
 */
import type { LegalDocument } from "@/lib/legal-documents";

const PUBLISHER =
  "Bloume SAS, a French simplified joint-stock company with share capital of €50, registered with the Paris Trade Register under no. 101 954 873, 59 rue de Ponthieu, 75008 Paris, France";

const PREVAILS = "This is a translation: the French version prevails.";

const MEDIATION_PARAGRAPHS = [
  "First send a written complaint to support@bloumechat.com stating your identity, the service concerned, the facts and any useful documents.",
  "If no amicable agreement is reached, or if there is no answer within a reasonable period of one (1) month, a consumer within the meaning of article L.612-2 of the French Consumer Code may refer the matter free of charge to the consumer mediator: La Société Médiation Professionnelle, Alteritae, 5 rue Salvaing, 12000 Rodez, France, www.mediateur-consommation-smp.fr.",
];

export const PRIVACY_POLICY_EN: LegalDocument = {
  title: "Privacy Policy",
  intro: `BloumeID recognises a device from its technical characteristics in order to detect fraud, bots and abuse. This page describes the data processed by the https://id.bloume.fr instance, why, for how long, and how to exercise your rights (GDPR and the French Data Protection Act). This instance is used only by Bloume SAS for its own services. Other installations of the BloumeID open-source software are not covered. ${PREVAILS}`,
  sections: [
    {
      heading: "Data controller",
      paragraphs: [
        `The data controller is ${PUBLISHER}, for the id.bloume.fr website, its demo, its admin console and the Bloume SAS services that use BloumeID. Contact: contact@bloume.fr.`,
      ],
    },
    {
      heading: "Data collected in your browser",
      paragraphs: [
        "On the id.bloume.fr home page (demo started when the page opens) and on the Bloume SAS services that integrate BloumeID, a script reads characteristics of your browser and device:",
      ],
      list: [
        "Graphics and audio rendering: canvas, WebGL, WebGPU and audio fingerprints, graphics card vendor and model.",
        "Hardware and screen: number of cores, approximate memory, touch screen, resolution, colours, display preferences, number of microphones, cameras and speakers (without activating them), supported media formats, keyboard layout.",
        "Software and settings: browser and system (user agent and client hints), detected fonts, time zone, languages, speech synthesis voices, JavaScript engine computations, available storage and quota, Do Not Track and Global Privacy Control signals.",
        "Network: connection type and quality, WebRTC candidate types and presence of a local address (no external server is contacted and the local address is not transmitted).",
        "Signs of automation or concealment: bot, tampered browser, virtual machine, private browsing, Tor Browser.",
      ],
    },
    {
      heading: "Data established by the server",
      list: [
        "IP address, subnet, user agent, request origin and connection fingerprint (JA4).",
        "Network operator (ASN), country, city and approximate coordinates derived from the IP address using a local GeoLite2 database. No GPS location is requested.",
        "VPN, proxy, Tor or data centre indicators, risk level, confidence score, security rule applied, date and duration of the analysis.",
        "Visitor and request identifiers, first and last visit, number of visits. Within one service, two browsers on the same device and subnet may be linked to the same visitor for 30 days.",
        "Optional information attached by the service concerned (for example an account identifier or a tag), and statuses, labels and notes added by an administrator.",
      ],
    },
    {
      heading: "Purposes and legal bases",
      list: [
        "Detecting fraud, bots, multiple accounts and abuse on Bloume SAS services: legitimate interest in protecting them. Where the law requires it, reading information from your device is subject to your consent, collected by the service concerned.",
        "Showing how BloumeID works through the home page demo: legitimate interest. The demo result is not stored in the database.",
        "Securing the service and the console (rate limiting, replay protection, sessions): legitimate interest.",
      ],
    },
    {
      heading: "Automated decisions",
      paragraphs: [
        "BloumeID computes a risk level and, depending on the configured rules, recommends allowing, challenging, flagging or blocking a request. The Bloume SAS service concerned applies the decision. If it affects you, you may ask for human intervention, express your point of view and contest it by writing to contact@bloume.fr.",
      ],
    },
    {
      heading: "Retention periods",
      list: [
        "Analysis events (fingerprint, characteristics, IP address, approximate location): 90 days, then deleted by an automatic purge.",
        "Visitor profiles (identifier, hardware fingerprint, dates, counters, notes) and the history of notifications sent to the service concerned (which contains the IP address): as long as that service remains registered on BloumeID, or until an erasure request.",
        "Anti-abuse counters: 1 minute to 1 hour. Anti-replay tokens: 10 minutes at most.",
        "Administration session: 24 hours.",
        "Database backups, made during updates, may keep this data longer.",
      ],
    },
    {
      heading: "Recipients and processors",
      paragraphs: [
        "Only authorised persons and services of Bloume SAS access the data. It is neither sold, nor rented, nor used for advertising.",
      ],
      list: [
        "Cloudflare, Inc. (United States): delivery and protection of the website. All traffic, including your IP address, goes through its network.",
        "VeryCloud SASU (France) and, for some sites, JSBCloud (ALTISCORE SAS, France): hosting. A move from VeryCloud to JSBCloud is planned for late 2027.",
        "Datalix (Germany): data hosting.",
      ],
    },
    {
      heading: "Transfers outside the European Union",
      paragraphs: [
        "Cloudflare's involvement may result in processing in the United States or other countries. These transfers are covered by the mechanisms provided for by the GDPR (Data Privacy Framework adequacy decision or standard contractual clauses).",
        "Risk network lists and geolocation databases are downloaded by the server from third-party sources, without any visitor data being sent to them.",
      ],
    },
    {
      heading: "Cookies and local storage",
      paragraphs: [
        "BloumeID uses no advertising or audience measurement cookie. The analysis script stores no cookie or data in your browser; it does read the characteristics described above. The id.bloume.fr website only stores:",
      ],
      list: [
        "bloumeid_admin_session (cookie, 24 hours): session of a signed-in administrator.",
        "bloumeid_locale and bloumeid_theme (local storage): chosen language and theme.",
        "bloumeid_density and bloumeid_time_range (local storage): console display settings.",
      ],
    },
    {
      heading: "Your rights",
      paragraphs: [
        "You have the right of access, rectification, erasure, restriction, objection and portability, and the right to give instructions on what happens to your data after your death.",
        "Write to contact@bloume.fr. As BloumeID does not know your name, state the service concerned and, if possible, your visitor identifier, or failing that the IP address and date of the visit.",
        "We answer within one month. You may also lodge a complaint with the CNIL: 3 place de Fontenoy, TSA 80715, 75334 Paris Cedex 07, France, www.cnil.fr.",
      ],
    },
    {
      heading: "Security and changes",
      paragraphs: [
        "Exchanges are encrypted (HTTPS), data sent by the script is protected against replay and the console is restricted to holders of the administration key.",
        "This policy is updated when the service changes. The date at the top of the page identifies the version in force.",
      ],
    },
  ],
};

export const TERMS_OF_USE_EN: LegalDocument = {
  title: "Terms of Use",
  intro: `These terms govern the use of the BloumeID instance available at https://id.bloume.fr, published by ${PUBLISHER}. By using the website, the demo or the API, you accept them. ${PREVAILS}`,
  sections: [
    {
      heading: "Purpose",
      paragraphs: [
        "BloumeID is a service for the technical identification of devices and the detection of bots, fraud and risky connections. It includes a public presentation with a demo, a client script, an API and an admin console. The id.bloume.fr instance only serves the needs of Bloume SAS and is not offered to any third party.",
        "The BloumeID source code is published under the MIT licence. That licence governs reuse of the code; these terms only cover the service hosted by Bloume SAS, not installations hosted by third parties.",
      ],
    },
    {
      heading: "Access",
      paragraphs: [
        "Browsing the website and using the demo are free and require no account. No payment is made on this website.",
        "The console, the API and the keys are reserved for Bloume SAS and the persons it authorises. Any compromise of a key must be reported without delay.",
      ],
    },
    {
      heading: "Prohibited uses",
      list: [
        "Using the API or the keys of this instance without permission from Bloume SAS.",
        "Disrupting the service, circumventing its limits or protections, or attempting to access the console or other people's data.",
        "Sending forged data to distort results or overload the service.",
      ],
    },
    {
      heading: "Scope of results",
      paragraphs: [
        "Identifiers, scores and recommendations are technical estimates. False positives and false negatives are possible. They prove neither a person's identity nor the existence of fraud, and a human review may be requested at contact@bloume.fr.",
      ],
    },
    {
      heading: "Availability and liability",
      paragraphs: [
        "Bloume SAS strives to keep the service available without guaranteeing it, unless otherwise agreed in writing. Interruptions may occur for maintenance or for reasons beyond its control.",
        "Bloume SAS may suspend an access or a key in case of breach of these terms or risk to the security of the service. Nothing in these terms limits the rights the law grants to consumers.",
      ],
    },
    {
      heading: "Reporting a problem",
      paragraphs: [
        "To report abuse, unlawful content or a security flaw, write to contact@bloume.fr with the facts. Do not disclose a flaw before it could be fixed.",
      ],
    },
    {
      heading: "Complaints and consumer mediation",
      paragraphs: MEDIATION_PARAGRAPHS,
    },
    {
      heading: "Personal data, changes and governing law",
      paragraphs: [
        "Data processing is described in the privacy policy. These terms may change; the online version prevails.",
        "French law applies. In case of dispute, an amicable solution is sought first, then the matter is brought before the competent courts.",
      ],
    },
  ],
};

export const LEGAL_NOTICE_EN: LegalDocument = {
  title: "Legal Notice",
  intro: `Information required by French law no. 2004-575 of 21 June 2004 on confidence in the digital economy, for the website https://id.bloume.fr. ${PREVAILS}`,
  sections: [
    {
      heading: "Publisher",
      list: [
        "Bloume SAS, simplified joint-stock company with share capital of €50.",
        "SIREN 101 954 873, Paris Trade Register. EU VAT number: FR 60 101954873.",
        "Registered office: 59 rue de Ponthieu, 75008 Paris, France.",
        "Email: contact@bloume.fr. Phone: +33 6 98 35 09 58.",
        "Publication director: Beaufort Wesley Clotaire.",
      ],
    },
    {
      heading: "Hosting",
      list: [
        "Main host: VeryCloud SASU, Paris Trade Register 943 573 584, 60 rue François 1er, 75008 Paris, France. support@verycloud.fr, https://verycloud.fr.",
        "Host of some sites: JSBCloud (ALTISCORE SAS), Annecy Trade Register 933 804 676, 4A avenue Auguste Renoir, 74960 Annecy, France. +33 9 72 19 05 99, contact@jsbcloud.com.",
        "Data hosting: Datalix, Theodor-Heuss-Str. 1, 97230 Estenfeld, Germany. +49 9367 4088974, info@datalix.de.",
        "Website delivery and protection: Cloudflare, Inc., 101 Townsend Street, San Francisco, CA 94107, United States.",
      ],
      paragraphs: ["A move from VeryCloud to JSBCloud is planned for late 2027."],
    },
    {
      heading: "Complaints and consumer mediation",
      paragraphs: MEDIATION_PARAGRAPHS,
    },
    {
      heading: "Intellectual property",
      paragraphs: [
        "The trademark, logo and content of the website belong to Bloume SAS or their authors. The BloumeID source code is distributed under the MIT licence. GeoLite2 databases are provided by MaxMind (https://www.maxmind.com) under their own terms.",
      ],
    },
    {
      heading: "Personal data",
      paragraphs: [
        "Data processing and the exercise of your rights are described in the privacy policy. Contact: contact@bloume.fr.",
      ],
    },
  ],
};
