import { describe, expect, it } from "vitest";
import {
  LEGAL_NOTICE,
  PRIVACY_POLICY,
  TERMS_OF_USE,
  type LegalDocument,
} from "../src/lib/legal-documents";
import {
  LEGAL_NOTICE_EN,
  PRIVACY_POLICY_EN,
  TERMS_OF_USE_EN,
} from "../src/lib/legal-documents.en";
import { isBloumeInstance } from "../src/lib/legal-host";

describe("documents légaux réservés à l'instance Bloume SAS", () => {
  it("reconnaît id.bloume.fr, avec ou sans port", () => {
    expect(isBloumeInstance("id.bloume.fr")).toBe(true);
    expect(isBloumeInstance("ID.Bloume.fr:443")).toBe(true);
  });

  it("refuse toute autre installation", () => {
    for (const host of [null, "", "localhost:3000", "bloume.fr", "id.bloume.fr.example.com"]) {
      expect(isBloumeInstance(host)).toBe(false);
    }
  });
});

describe("traduction anglaise des documents légaux", () => {
  const shape = (doc: LegalDocument) =>
    doc.sections.map((s) => [s.paragraphs?.length ?? 0, s.list?.length ?? 0]);

  it("garde les mêmes sections, paragraphes et listes que le français", () => {
    expect(shape(PRIVACY_POLICY_EN)).toEqual(shape(PRIVACY_POLICY));
    expect(shape(TERMS_OF_USE_EN)).toEqual(shape(TERMS_OF_USE));
    expect(shape(LEGAL_NOTICE_EN)).toEqual(shape(LEGAL_NOTICE));
  });
});
