export interface AgreementSection {
  heading: string | null;
  text: string;
}

// «Cómo se registra. Usted registra…»: a short first sentence names the section.
const HEADED = /^([^.]{1,40})\.\s+(.+)$/su;

/** The agreement's text as the canvas shows it: one card section per paragraph, with its heading when it opens with one. */
export function agreementSections(body: string): AgreementSection[] {
  return body
    .split(/\n\s*\n/u)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph !== "")
    .map((paragraph) => {
      const match = HEADED.exec(paragraph);
      const heading = match?.[1];
      const text = match?.[2];
      return heading !== undefined && text !== undefined ? { heading, text } : { heading: null, text: paragraph };
    });
}
