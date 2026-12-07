const displayNames = new Intl.DisplayNames(["en"], { type: "language" });

/**
 * Scribe may return ISO 639-1 ("id") or 639-3 ("ind"). Returns the canonical short code
 * ("id", "ar", "en") or null when the code is missing or unknown.
 */
export function normalizeLang(code: string | null | undefined): string | null {
  if (!code) return null;
  try {
    const canonical = Intl.getCanonicalLocales(code.trim())[0]?.toLowerCase();
    if (!canonical) return null;
    return displayNames.of(canonical) === canonical ? null : canonical;
  } catch {
    return null;
  }
}

/** "id" -> "Indonesian". */
export function langName(code: string): string {
  return displayNames.of(code) ?? code;
}

/** The five languages prepared for the demo (docs/05-languages.md). */
export const DEMO_LANGS = ["id", "ar", "en", "tr", "zh"] as const;

/**
 * Guess for a typed turn when the UI didn't pin a language. Uses the script only, so it can
 * tell Arabic, Chinese and Turkish apart but returns null for other Latin-script text
 * (Indonesian, English); the agent then replies in whatever language the user wrote.
 */
export function guessLangFromText(text: string): string | null {
  if (/[؀-ۿ]/.test(text)) return "ar";
  if (/[㐀-鿿]/.test(text)) return "zh";
  if (/[ğĞışŞİ]/.test(text)) return "tr";
  return null;
}
