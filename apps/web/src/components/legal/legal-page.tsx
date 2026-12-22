import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LegalArticle } from "@/components/legal/legal-article";
import { LegalLinks } from "@/components/legal/legal-links";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { BrandLogo } from "@/components/ui/brand-logo";
import type { LegalDocument } from "@/lib/legal-documents";
import { isBloumeInstance } from "@/lib/legal-host";

export async function LegalPage({
  document,
  translation,
}: {
  document: LegalDocument;
  translation: LegalDocument;
}) {
  const requestHeaders = await headers();
  if (!isBloumeInstance(requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host"))) {
    notFound();
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-border/60">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link href="/">
            <BrandLogo variant="full" size="sm" />
          </Link>
          <LocaleSwitcher />
        </div>
      </header>

      <LegalArticle fr={document} en={translation} />

      <footer className="border-t border-border/60 px-4 py-8 text-xs text-muted-foreground">
        <LegalLinks />
      </footer>
    </div>
  );
}
