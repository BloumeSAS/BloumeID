"use client";

import { useI18n } from "@/i18n/provider";
import { LEGAL_UPDATED_AT, type LegalDocument } from "@/lib/legal-documents";

export function LegalArticle({ fr, en }: { fr: LegalDocument; en: LegalDocument }) {
  const { dict, locale } = useI18n();
  // Seuls le français (référence) et l'anglais sont rédigés.
  const contentLang = locale === "fr" ? "fr" : "en";
  const document = contentLang === "fr" ? fr : en;
  const updatedAt = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(LEGAL_UPDATED_AT)
  );

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 break-words px-4 py-10 sm:px-6">
      <h1 lang={contentLang} className="text-3xl font-bold tracking-tight">
        {document.title}
      </h1>
      <p className="mt-2 text-xs text-muted-foreground">
        {dict.legal.updated} <time dateTime={LEGAL_UPDATED_AT}>{updatedAt}</time>
      </p>
      <div lang={contentLang}>
        <p className="mt-6 text-sm leading-relaxed text-muted-foreground">{document.intro}</p>

        {document.sections.map((section) => (
          <section key={section.heading} className="mt-8 space-y-3">
            <h2 className="text-lg font-semibold">{section.heading}</h2>
            {section.paragraphs?.map((paragraph) => (
              <p key={paragraph} className="text-sm leading-relaxed text-muted-foreground">
                {paragraph}
              </p>
            ))}
            {section.list ? (
              <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
                {section.list.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </div>
    </main>
  );
}
