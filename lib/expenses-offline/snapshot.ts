import type { HomeCompany, HomeSection, Person } from "../../types/worker";
import { isExpenses, type Expenses } from "../expenses";
import { isRecord } from "../guards";
import { companyOf, isSection } from "../home";
import type { KeyValueStore } from "../offline/offline-store";

/*
 * The last copy of «Mis gastos» (GET /) and of what Cuenta needs of the start, so that with no signal the person can still
 * open «Mis gastos» and keep an expense (plan-app §4). One per company, of one key: another key reads none.
 */

/** What Cuenta draws from the start: its company, the person and the sections («Mis gastos» among them). */
export interface HomeCopy {
  company: HomeCompany;
  person: Person;
  sections: HomeSection[];
}

const INDEX = "snapshot/index";
const HOME = "snapshot/home";

function ownedBy(value: unknown, owner: string): unknown {
  return isRecord(value) && value["owner"] === owner ? value["value"] : undefined;
}

function homeOf(value: unknown): HomeCopy | null {
  if (!isRecord(value)) return null;
  const { company, person, sections } = value;
  if (!isRecord(company) || typeof company["name"] !== "string" || !isRecord(person) || typeof person["firstName"] !== "string") return null;
  if (typeof person["fullName"] !== "string" || !Array.isArray(sections) || !sections.every(isSection)) return null;
  return { company: companyOf(company, company["name"]), person: { firstName: person["firstName"], fullName: person["fullName"] }, sections };
}

export function expenseSnapshots(kv: KeyValueStore) {
  return {
    saveIndex: (owner: string, index: Expenses) => kv.transact([[INDEX, { owner, value: index }]], []),
    async readIndex(owner: string): Promise<Expenses | null> {
      const value = ownedBy(await kv.get(INDEX), owner);
      return isExpenses(value) ? value : null;
    },
    saveHome: (owner: string, home: HomeCopy) =>
      kv.transact([[HOME, { owner, value: { company: home.company, person: home.person, sections: home.sections } }]], []),
    async readHome(owner: string): Promise<HomeCopy | null> {
      return homeOf(ownedBy(await kv.get(HOME), owner));
    },
    /** «Quitar este teléfono». */
    forget: () => kv.transact([], [INDEX, HOME]),
  };
}

export type ExpenseSnapshots = ReturnType<typeof expenseSnapshots>;
