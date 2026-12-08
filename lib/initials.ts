const SMALL_WORDS = new Set(["de", "del", "la", "las", "los", "y", "e"]);

/** The first letters of the first two words that count: «Ximena Chávez» is XC and «Alba del Bajío» is AB. */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((word) => word.length > 0 && !SMALL_WORDS.has(word.toLowerCase()))
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}
