import type { HomeSection } from "../types/worker";

/** The sections whose pending work this version does in the app (`jornada.md` §5). */
const IN_APP = ["onboarding", "attendance", "vacations"] as const;

export interface PendingItem {
  key: string;
  label: string;
  description: string;
  pending: number;
  opens: { in: "app" } | { in: "web"; url: string };
}

function count(section: HomeSection): number {
  const { pending } = section;
  return typeof pending === "number" && Number.isInteger(pending) && pending > 0 ? pending : 0;
}

function opens(section: HomeSection): PendingItem["opens"] | null {
  if (IN_APP.some((key) => key === section.key)) return { in: "app" };
  return typeof section.externalUrl === "string" ? { in: "web", url: section.externalUrl } : null;
}

function rank(item: PendingItem): number {
  const index = IN_APP.findIndex((key) => key === item.key);
  return index === -1 ? IN_APP.length : index;
}

/** What waits for the person: the app's own first, in a fixed order, then what opens in the browser. */
export function pendingItems(sections: readonly HomeSection[]): PendingItem[] {
  const items: PendingItem[] = [];
  for (const section of sections) {
    const pending = count(section);
    const target = opens(section);
    if (pending === 0 || target === null) continue;
    items.push({ key: section.key, label: section.label, description: section.description, pending, opens: target });
  }
  return items.sort((a, b) => rank(a) - rank(b));
}

export function pendingTotal(sections: readonly HomeSection[]): number {
  return pendingItems(sections).reduce((total, item) => total + item.pending, 0);
}
