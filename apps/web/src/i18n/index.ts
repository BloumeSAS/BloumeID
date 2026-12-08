import en from "./dictionaries/en.json";
import fr from "./dictionaries/fr.json";
import es from "./dictionaries/es.json";
import de from "./dictionaries/de.json";
import pt from "./dictionaries/pt.json";
import it from "./dictionaries/it.json";
import nl from "./dictionaries/nl.json";
import ja from "./dictionaries/ja.json";

export type Locale = "en" | "fr" | "es" | "de" | "pt" | "it" | "nl" | "ja";
export type Dictionary = typeof en;

export interface LocaleMeta {
  code: Locale;
  iso: string;
  nativeName: string;
}

export const SUPPORTED_LOCALES: readonly LocaleMeta[] = [
  { code: "fr", iso: "FR", nativeName: "Français" },
  { code: "en", iso: "EN", nativeName: "English" },
  { code: "es", iso: "ES", nativeName: "Español" },
  { code: "de", iso: "DE", nativeName: "Deutsch" },
  { code: "pt", iso: "PT", nativeName: "Português" },
  { code: "it", iso: "IT", nativeName: "Italiano" },
  { code: "nl", iso: "NL", nativeName: "Nederlands" },
  { code: "ja", iso: "JA", nativeName: "日本語" },
] as const;

const dictionaries: Record<Locale, Dictionary> = {
  en,
  fr,
  es,
  de,
  pt,
  it,
  nl,
  ja,
};

export function isSupportedLocale(value: string | null | undefined): value is Locale {
  return typeof value === "string" && value.length > 0 && Object.hasOwn(dictionaries, value);
}

export function detectBrowserLocale(languageHeader: string | null | undefined): Locale {
  if (!languageHeader) return "fr";
  const bounded = languageHeader.slice(0, 512).trim();
  if (!bounded) return "fr";

  const weighted: Array<{ primary: string; q: number; index: number }> = [];
  const segments = bounded.split(",", 32);
  for (let i = 0; i < segments.length; i++) {
    const part = segments[i] ?? "";
    const [rawTag, ...params] = part.split(";");
    const tag = rawTag?.trim().toLowerCase() ?? "";
    const primary = tag.split(/[-_]/)[0] ?? "";
    if (!primary) continue;

    let q = 1;
    for (const p of params) {
      const m = p.trim().match(/^q\s*=\s*(1(?:\.0{1,3})?|0(?:\.\d{1,3})?)$/i);
      if (m?.[1]) {
        q = Number(m[1]);
        break;
      }
    }
    if (q <= 0) continue;
    weighted.push({ primary, q, index: i });
  }

  weighted.sort((a, b) => b.q - a.q || a.index - b.index);
  for (const item of weighted) {
    if (isSupportedLocale(item.primary)) {
      return item.primary;
    }
  }
  return "en";
}

export function getDictionary(locale: Locale = "fr"): Dictionary {
  return dictionaries[locale] ?? dictionaries.fr;
}

export { en, fr, es, de, pt, it, nl, ja };
