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

export interface ClientDraft {
  id: string;
  tabId: string;
  clientId: string | null;
  baseUpdatedAt: string | null;
  name: string;
  contact: string;
  notes: string;
  nextMeeting: string;
  inputs: ClientInputs;
  overrides: Partial<Record<RiskKey, number>>;
  updatedAt: string;
  sourceId?: string;
}

export interface ClientSnapshot {
  clients: ClientCard[];
  revision: string | null;
}

export interface ClientBackup {
  clients: ClientCard[];
  drafts: ClientDraft[];
}

export class ClientStoreConflictError extends Error {
  constructor() {
    super("Úložiště se mezitím změnilo v jiné kartě nebo okně.");
    this.name = "ClientStoreConflictError";
  }
}

const CLIENTS_KEY = "advisor-clients-v1";
const BACKUP_KEY = "advisor-clients-backup-v1";
const DRAFT_PREFIX = "advisor-draft-v1:";
const TAB_ID_KEY = "advisor-tab-id-v1";
const riskKeys: RiskKey[] = [
  "death",
  "deathDebt",
  "disability3",
  "disability2",
  "disability1",
  "ci",
  "tnu",
  "pn",
  "dou",
  "hosp",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isClientInputs(value: unknown): value is ClientInputs {
  if (!isRecord(value)) return false;
  return (
    typeof value["age"] === "number" &&
    ["employee", "osvc_flat", "osvc_real", "owner"].includes(
      String(value["incomeType"]),
    ) &&
    typeof value["netIncome"] === "number" &&
    typeof value["expenses"] === "number" &&
    typeof value["reserve"] === "number" &&
    ["single", "relationship", "married"].includes(String(value["marital"])) &&
    typeof value["kids"] === "number" &&
    typeof value["youngestKidAge"] === "number" &&
    typeof value["debt"] === "number" &&
    typeof value["debtYears"] === "number" &&
    typeof value["debtPayment"] === "number" &&
    Array.isArray(value["sports"]) &&
    value["sports"].every((sport) =>
      ["none", "recreational", "active", "extreme"].includes(String(sport)),
    ) &&
    typeof value["smoker"] === "boolean" &&
    typeof value["assets"] === "number" &&
    ["max", "balanced", "income"].includes(String(value["priority"])) &&
    typeof value["osvcSicknessInsurance"] === "boolean" &&
    typeof value["wantsPainComp"] === "boolean"
  );
}

function isOverrides(
  value: unknown,
): value is Partial<Record<RiskKey, number>> {
  return (
    isRecord(value) &&
    Object.entries(value).every(
      ([key, amount]) =>
        riskKeys.includes(key as RiskKey) && typeof amount === "number",
    )
  );
}

function isClientCard(value: unknown): value is ClientCard {
  return (
    isRecord(value) &&
    typeof value["id"] === "string" &&
    typeof value["name"] === "string" &&
    typeof value["contact"] === "string" &&
    typeof value["notes"] === "string" &&
    typeof value["nextMeeting"] === "string" &&
    isClientInputs(value["inputs"]) &&
    isOverrides(value["overrides"]) &&
    typeof value["updatedAt"] === "string"
  );
}

function isClientDraft(value: unknown): value is ClientDraft {
  return (
    isRecord(value) &&
    typeof value["id"] === "string" &&
    typeof value["tabId"] === "string" &&
    (value["clientId"] === null || typeof value["clientId"] === "string") &&
    (value["baseUpdatedAt"] === null ||
      typeof value["baseUpdatedAt"] === "string") &&
    typeof value["name"] === "string" &&
    typeof value["contact"] === "string" &&
    typeof value["notes"] === "string" &&
    typeof value["nextMeeting"] === "string" &&
    isClientInputs(value["inputs"]) &&
    isOverrides(value["overrides"]) &&
    typeof value["updatedAt"] === "string" &&
    (value["sourceId"] === undefined || typeof value["sourceId"] === "string")
  );
}

function parseClientList(raw: string): ClientCard[] {
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every(isClientCard)) {
    throw new Error(
      "Uložená data klientů nejsou platná. Původní data zůstala zachována.",
    );
  }
  return parsed;
}

export function loadClientsSnapshot(): ClientSnapshot {
  if (typeof window === "undefined") return { clients: [], revision: null };
  const revision = window.localStorage.getItem(CLIENTS_KEY);
  return {
    clients: revision === null ? [] : parseClientList(revision),
    revision,
  };
}

export function saveClients(
  clients: ClientCard[],
  expectedRevision: string | null,
): ClientSnapshot {
  if (typeof window === "undefined")
    throw new Error("Klientská data lze uložit pouze v prohlížeči.");

  const currentRevision = window.localStorage.getItem(CLIENTS_KEY);
  if (currentRevision !== expectedRevision)
    throw new ClientStoreConflictError();

  const serialized = JSON.stringify(clients);
  if (currentRevision !== null && currentRevision !== serialized) {
    window.localStorage.setItem(
      BACKUP_KEY,
      JSON.stringify({
        savedAt: new Date().toISOString(),
        clients: parseClientList(currentRevision),
      }),
    );
  }
  window.localStorage.setItem(CLIENTS_KEY, serialized);
  return { clients, revision: serialized };
}

export function loadClientBackup(): ClientCard[] | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(BACKUP_KEY);
  if (raw === null) return null;
  const parsed: unknown = JSON.parse(raw);
  if (
    !isRecord(parsed) ||
    typeof parsed["savedAt"] !== "string" ||
    !Array.isArray(parsed["clients"]) ||
    !parsed["clients"].every(isClientCard)
  ) {
    throw new Error(
      "Předchozí záloha není platná. Aktuální klientská data nebyla změněna.",
    );
  }
  return parsed["clients"];
}

export function loadDrafts(): ClientDraft[] {
  if (typeof window === "undefined") return [];
  const drafts: ClientDraft[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (!key || !key.startsWith(DRAFT_PREFIX)) continue;
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem(key) ?? "null",
    );
    if (!isClientDraft(parsed))
      throw new Error(
        "Rozpracovaný návrh není platný. Ostatní data zůstala zachována.",
      );
    drafts.push(parsed);
  }
  return drafts.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function saveDraft(draft: ClientDraft): void {
  if (typeof window === "undefined")
    throw new Error("Návrh lze uložit pouze v prohlížeči.");
  window.localStorage.setItem(
    `${DRAFT_PREFIX}${draft.id}`,
    JSON.stringify(draft),
  );
}

export function deleteDraft(draftId: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(`${DRAFT_PREFIX}${draftId}`);
}

export function isDraftStorageKey(key: string | null): boolean {
  return key !== null && key.startsWith(DRAFT_PREFIX);
}

export function getTabId(): string {
  if (typeof window === "undefined") return "server";
  const existing = window.sessionStorage.getItem(TAB_ID_KEY);
  if (existing) return existing;
  const id = crypto.randomUUID();
  window.sessionStorage.setItem(TAB_ID_KEY, id);
  return id;
}

export function createDraftId(tabId: string, clientId: string | null): string {
  return clientId
    ? `${tabId}:client:${clientId}`
    : `${tabId}:new:${crypto.randomUUID()}`;
}

export function createBackupJson(
  clients: ClientCard[],
  drafts: ClientDraft[],
): string {
  return JSON.stringify(
    {
      app: "poradce-zivotko",
      version: 1,
      exportedAt: new Date().toISOString(),
      clients,
      drafts,
    },
    null,
    2,
  );
}

export function parseBackupJson(json: string): ClientBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error("Soubor neobsahuje platný JSON.");
  }
  if (
    !isRecord(parsed) ||
    parsed["app"] !== "poradce-zivotko" ||
    parsed["version"] !== 1 ||
    !Array.isArray(parsed["clients"]) ||
    !parsed["clients"].every(isClientCard) ||
    !Array.isArray(parsed["drafts"]) ||
    !parsed["drafts"].every(isClientDraft)
  ) {
    throw new Error("Soubor nemá platný formát zálohy Poradce Životko.");
  }
  return { clients: parsed["clients"], drafts: parsed["drafts"] };
}

export function mergeImportedClients(
  existing: ClientCard[],
  imported: ClientCard[],
): { clients: ClientCard[]; added: number; skipped: number } {
  const ids = new Set(existing.map((client) => client.id));
  const identities = new Set(
    existing
      .filter((client) => client.contact.trim())
      .map(
        (client) =>
          `${client.name.trim().toLowerCase()}|${client.contact.trim().toLowerCase()}`,
      ),
  );
  const additions: ClientCard[] = [];
  let skipped = 0;

  for (const client of imported) {
    const identity = `${client.name.trim().toLowerCase()}|${client.contact.trim().toLowerCase()}`;
    if (
      ids.has(client.id) ||
      (client.contact.trim() && identities.has(identity))
    ) {
      skipped++;
      continue;
    }
    ids.add(client.id);
    if (client.contact.trim()) identities.add(identity);
    additions.push(client);
  }

  return {
    clients: [...additions, ...existing],
    added: additions.length,
    skipped,
  };
}

export function copyImportedDrafts(
  existing: ClientDraft[],
  imported: ClientDraft[],
  tabId: string,
): ClientDraft[] {
  const knownSources = new Set(
    existing.map((draft) => draft.sourceId ?? `${draft.tabId}:${draft.id}`),
  );
  const additions: ClientDraft[] = [];

  for (const draft of imported) {
    const sourceId = draft.sourceId ?? `${draft.tabId}:${draft.id}`;
    if (knownSources.has(sourceId)) continue;
    knownSources.add(sourceId);
    additions.push({
      ...draft,
      id: createDraftId(tabId, null),
      tabId,
      clientId: null,
      baseUpdatedAt: null,
      sourceId,
      updatedAt: new Date().toISOString(),
    });
  }

  return additions;
}
