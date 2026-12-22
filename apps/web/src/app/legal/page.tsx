import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { LEGAL_NOTICE } from "@/lib/legal-documents";
import { LEGAL_NOTICE_EN } from "@/lib/legal-documents.en";

export const metadata: Metadata = {
  title: `${LEGAL_NOTICE.title} — BloumeID`,
  description: LEGAL_NOTICE.intro,
};

export default function LegalNoticePage() {
  return <LegalPage document={LEGAL_NOTICE} translation={LEGAL_NOTICE_EN} />;
}
