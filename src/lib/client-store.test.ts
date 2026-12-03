import { beforeEach, describe, expect, it } from "vitest";
import { defaultInputs } from "./insurance-calc";
import {
  ClientStoreConflictError,
  createBackupJson,
  loadClientBackup,
  loadClientsSnapshot,
  loadDrafts,
  mergeImportedClients,
  parseBackupJson,
  saveClients,
  saveDraft,
  type ClientCard,
  type ClientDraft,
} from "./client-store";

function createStorage() {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key: string) => values.get(key) ?? null,
    key: (index: number) => Array.from(values.keys())[index] ?? null,
    removeItem: (key: string) => values.delete(key),
    setItem: (key: string, value: string) => values.set(key, String(value)),
  };
}

const client: ClientCard = {
  id: "client-1",
  name: "Jana Nováková",
  contact: "jana@example.cz",
  notes: "",
  nextMeeting: "",
  inputs: defaultInputs,
  overrides: {},
  updatedAt: "2026-01-01T10:00:00.000Z",
};

const draft: ClientDraft = {
  id: "tab-1:new-1",
  tabId: "tab-1",
  clientId: null,
  baseUpdatedAt: null,
  name: "Petr Svoboda",
  contact: "",
  notes: "",
  nextMeeting: "",
  inputs: defaultInputs,
  overrides: {},
  updatedAt: "2026-01-01T10:05:00.000Z",
};

beforeEach(() => {
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: createStorage(),
  });
});

describe("client-store", () => {
  it("migrates older client inputs in memory without changing stored data", () => {
    const newInputKeys = new Set([
      "grossIncome",
      "insuranceYears",
      "osvcSicknessBase",
      "parameterYear",
      "methodology",
      "monthlyBudget",
    ]);
    const legacyInputs = Object.fromEntries(
      Object.entries(defaultInputs).filter(([key]) => !newInputKeys.has(key)),
    );
    const raw = JSON.stringify([{ ...client, inputs: legacyInputs }]);
    window.localStorage.setItem("advisor-clients-v1", raw);

    const snapshot = loadClientsSnapshot();

    expect(snapshot.clients[0]?.inputs).toEqual(defaultInputs);
    expect(window.localStorage.getItem("advisor-clients-v1")).toBe(raw);
  });

  it("keeps existing JSON client data and rejects stale writes", () => {
    const first = loadClientsSnapshot();
    const saved = saveClients([client], first.revision);

    expect(() => saveClients([], first.revision)).toThrow(
      ClientStoreConflictError,
    );
    expect(loadClientsSnapshot().clients).toEqual([client]);
    expect(saved.revision).not.toBe(first.revision);
  });

  it("keeps the previous client list as a recoverable backup", () => {
    const first = loadClientsSnapshot();
    const saved = saveClients([client], first.revision);
    saveClients([], saved.revision);

    expect(loadClientBackup()).toEqual([client]);
  });

  it("merges imported clients without overwriting duplicate IDs or contacts", () => {
    const conflictingId = { ...client, name: "Přepsané jméno" };
    const duplicateContact = { ...client, id: "client-2" };
    const newClient = { ...client, id: "client-3", contact: "petr@example.cz" };
    const result = mergeImportedClients(
      [client],
      [conflictingId, duplicateContact, newClient],
    );

    expect(result.clients).toEqual([newClient, client]);
    expect(result.added).toBe(1);
    expect(result.skipped).toBe(2);
  });

  it("exports and validates a JSON backup including unsaved drafts", () => {
    const parsed = parseBackupJson(createBackupJson([client], [draft]));

    expect(parsed).toEqual({ clients: [client], drafts: [draft] });
    expect(() => parseBackupJson('{"clients":[]}')).toThrow(
      "platný formát zálohy",
    );
  });

  it("stores separate drafts so one draft cannot replace another", () => {
    saveDraft(draft);
    saveDraft({
      ...draft,
      id: "tab-2:new-1",
      tabId: "tab-2",
      name: "Eva Dvořáková",
      updatedAt: "2026-01-01T10:06:00.000Z",
    });

    expect(loadDrafts().map((item) => item.name)).toEqual([
      "Eva Dvořáková",
      "Petr Svoboda",
    ]);
  });
});
