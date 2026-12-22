import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { TERMS_OF_USE } from "@/lib/legal-documents";
import { TERMS_OF_USE_EN } from "@/lib/legal-documents.en";

export const metadata: Metadata = {
  title: `${TERMS_OF_USE.title} — BloumeID`,
  description: TERMS_OF_USE.intro,
};

export default function TermsPage() {
  return <LegalPage document={TERMS_OF_USE} translation={TERMS_OF_USE_EN} />;
}
