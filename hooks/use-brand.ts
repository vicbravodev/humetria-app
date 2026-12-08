import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

import { companyColors, type CompanyColors } from "../lib/brand";
import { isRecord } from "../lib/guards";
import type { HomeCompany, Logo } from "../types/worker";

const KEY = "brand";

interface BrandState {
  /** The company the app is dressed in; null before the first answer of the server, or without a session. */
  company: HomeCompany | null;
  colors: CompanyColors | null;
  remember: (company: HomeCompany) => Promise<void>;
  forget: () => Promise<void>;
}

function logoOf(value: unknown): Logo | null {
  if (!isRecord(value)) return null;
  const { url, width, height } = value;
  return typeof url === "string" && typeof width === "number" && typeof height === "number" ? { url, width, height } : null;
}

function savedCompany(value: unknown): HomeCompany | null {
  if (!isRecord(value)) return null;
  const { name, initials } = value;
  if (typeof name !== "string" || typeof initials !== "string") return null;
  return { name, initials, logo: logoOf(value["logo"]), logoDark: logoOf(value["logoDark"]), colors: companyColors(value["colors"]) };
}

/** The company's look, kept in the phone (not a secret: the same as the panel shows) so the next opening is already dressed. */
export const useBrand = create<BrandState>((set) => ({
  company: null,
  colors: null,
  remember: async (company) => {
    set({ company, colors: company.colors });
    await AsyncStorage.setItem(KEY, JSON.stringify(company));
  },
  forget: async () => {
    set({ company: null, colors: null });
    await AsyncStorage.removeItem(KEY);
  },
}));

/** When the app opens, before the first screen: the last company's look, or Humetría's. */
export async function restoreBrand(): Promise<void> {
  const raw = await AsyncStorage.getItem(KEY).catch(() => null);
  if (raw === null) return;
  try {
    const company = savedCompany(JSON.parse(raw));
    if (company !== null) useBrand.setState({ company, colors: company.colors });
  } catch {
    // A saved look it cannot read leaves Humetría's.
  }
}
