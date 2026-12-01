import type { ClientInputs, RiskKey } from "./insurance-calc";

export interface ClientCard {
  id: string;
  name: string;
  contact: string;
  notes: string;
  nextMeeting: string;
  inputs: ClientInputs;
  overrides: Partial<Record<RiskKey, number>>;
  updatedAt: string;
}

const KEY = "advisor-clients-v1";

export function loadClients(): ClientCard[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as ClientCard[];
  } catch {
    return [];
  }
}

export function saveClients(list: ClientCard[]) {
  window.localStorage.setItem(KEY, JSON.stringify(list));
}
