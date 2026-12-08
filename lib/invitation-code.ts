const CODE_LENGTH = 8;

/** A link or a bare token pasted in the field: it is not typed letter by letter. */
function isLink(input: string): boolean {
  return /[/.:]/.test(input);
}

/** The eight boxes of the code as the person types it: capitals, without dashes or spaces. A pasted link leaves them empty. */
export function codeSlots(input: string): string[] {
  const letters = isLink(input) ? [] : Array.from(input.toUpperCase().replace(/[^A-Z0-9]/g, "")).slice(0, CODE_LENGTH);
  return Array.from({ length: CODE_LENGTH }, (_, index) => letters[index] ?? "");
}

/** «Continuar» waits for the eight letters of a code, or takes a pasted link at once. */
export function isCompleteInvitation(input: string): boolean {
  const value = input.trim();
  if (value === "") return false;
  return isLink(value) || codeSlots(value).every((slot) => slot !== "");
}
