import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { PRIVACY_POLICY } from "@/lib/legal-documents";
import { PRIVACY_POLICY_EN } from "@/lib/legal-documents.en";

export const metadata: Metadata = {
  title: `${PRIVACY_POLICY.title} — BloumeID`,
  description: PRIVACY_POLICY.intro,
};

export default function PrivacyPage() {
  return <LegalPage document={PRIVACY_POLICY} translation={PRIVACY_POLICY_EN} />;
}
