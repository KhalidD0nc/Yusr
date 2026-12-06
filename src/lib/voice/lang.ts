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
