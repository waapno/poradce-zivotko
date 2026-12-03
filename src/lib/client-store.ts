import {
  defaultInputs,
  type ClientInputs,
  type RiskKey,
} from "./insurance-calc";
import { isMeetingRecord, type MeetingRecord } from "./meeting-record";

export interface ClientCard {
  id: string;
  name: string;
  contact: string;
  notes: string;
  nextMeeting: string;
  inputs: ClientInputs;
  overrides: Partial<Record<RiskKey, number>>;
  meeting?: MeetingRecord;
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
  meeting?: MeetingRecord;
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

function normalizeClientInputs(value: unknown): ClientInputs | null {
  if (!isRecord(value)) return null;
  const inputs = { ...defaultInputs, ...value };
  const valid =
    typeof inputs.age === "number" &&
    ["employee", "osvc_flat", "osvc_real", "owner"].includes(
      inputs.incomeType,
    ) &&
    typeof inputs.netIncome === "number" &&
    typeof inputs.grossIncome === "number" &&
    typeof inputs.insuranceYears === "number" &&
    typeof inputs.expenses === "number" &&
    typeof inputs.reserve === "number" &&
    ["single", "relationship", "married"].includes(inputs.marital) &&
    typeof inputs.kids === "number" &&
    typeof inputs.youngestKidAge === "number" &&
    typeof inputs.debt === "number" &&
    typeof inputs.debtYears === "number" &&
    typeof inputs.debtPayment === "number" &&
    Array.isArray(inputs.sports) &&
    inputs.sports.every((sport) =>
      ["none", "recreational", "active", "extreme"].includes(sport),
    ) &&
    typeof inputs.smoker === "boolean" &&
    typeof inputs.assets === "number" &&
    ["max", "balanced", "income"].includes(inputs.priority) &&
    typeof inputs.osvcSicknessInsurance === "boolean" &&
    typeof inputs.osvcSicknessBase === "number" &&
    typeof inputs.wantsPainComp === "boolean" &&
    [2026, 2027].includes(inputs.parameterYear) &&
    ["standard", "rixo"].includes(inputs.methodology) &&
    typeof inputs.monthlyBudget === "number";
  return valid ? inputs : null;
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

function parseClientCard(value: unknown): ClientCard | null {
  if (!isRecord(value)) return null;
  const inputs = normalizeClientInputs(value["inputs"]);
  if (
    typeof value["id"] !== "string" ||
    typeof value["name"] !== "string" ||
    typeof value["contact"] !== "string" ||
    typeof value["notes"] !== "string" ||
    typeof value["nextMeeting"] !== "string" ||
    !inputs ||
    !isOverrides(value["overrides"]) ||
    typeof value["updatedAt"] !== "string" ||
    (value["meeting"] !== undefined && !isMeetingRecord(value["meeting"]))
  )
    return null;
  return {
    id: value["id"],
    name: value["name"],
    contact: value["contact"],
    notes: value["notes"],
    nextMeeting: value["nextMeeting"],
    inputs,
    overrides: value["overrides"],
    updatedAt: value["updatedAt"],
    ...(value["meeting"] === undefined
      ? {}
      : { meeting: value["meeting"] as MeetingRecord }),
  };
}

function parseClientDraft(value: unknown): ClientDraft | null {
  if (!isRecord(value)) return null;
  const inputs = normalizeClientInputs(value["inputs"]);
  if (
    typeof value["id"] !== "string" ||
    typeof value["tabId"] !== "string" ||
    (value["clientId"] !== null && typeof value["clientId"] !== "string") ||
    (value["baseUpdatedAt"] !== null &&
      typeof value["baseUpdatedAt"] !== "string") ||
    typeof value["name"] !== "string" ||
    typeof value["contact"] !== "string" ||
    typeof value["notes"] !== "string" ||
    typeof value["nextMeeting"] !== "string" ||
    !inputs ||
    !isOverrides(value["overrides"]) ||
    typeof value["updatedAt"] !== "string" ||
    (value["sourceId"] !== undefined &&
      typeof value["sourceId"] !== "string") ||
    (value["meeting"] !== undefined && !isMeetingRecord(value["meeting"]))
  )
    return null;
  return {
    id: value["id"],
    tabId: value["tabId"],
    clientId: value["clientId"] as string | null,
    baseUpdatedAt: value["baseUpdatedAt"] as string | null,
    name: value["name"],
    contact: value["contact"],
    notes: value["notes"],
    nextMeeting: value["nextMeeting"],
    inputs,
    overrides: value["overrides"],
    updatedAt: value["updatedAt"],
    ...(value["sourceId"] === undefined
      ? {}
      : { sourceId: value["sourceId"] as string }),
    ...(value["meeting"] === undefined
      ? {}
      : { meeting: value["meeting"] as MeetingRecord }),
  };
}

function parseClientList(raw: string): ClientCard[] {
  const parsed: unknown = JSON.parse(raw);
  const clients = Array.isArray(parsed) ? parsed.map(parseClientCard) : [];
  if (!Array.isArray(parsed) || clients.some((client) => client === null)) {
    throw new Error(
      "Uložená data klientů nejsou platná. Původní data zůstala zachována.",
    );
  }
  return clients as ClientCard[];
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
  const clients =
    isRecord(parsed) && Array.isArray(parsed["clients"])
      ? parsed["clients"].map(parseClientCard)
      : [];
  if (
    !isRecord(parsed) ||
    typeof parsed["savedAt"] !== "string" ||
    !Array.isArray(parsed["clients"]) ||
    clients.some((client) => client === null)
  ) {
    throw new Error(
      "Předchozí záloha není platná. Aktuální klientská data nebyla změněna.",
    );
  }
  return clients as ClientCard[];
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
    const draft = parseClientDraft(parsed);
    if (!draft)
      throw new Error(
        "Rozpracovaný návrh není platný. Ostatní data zůstala zachována.",
      );
    drafts.push(draft);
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
  const clients =
    isRecord(parsed) && Array.isArray(parsed["clients"])
      ? parsed["clients"].map(parseClientCard)
      : [];
  const drafts =
    isRecord(parsed) && Array.isArray(parsed["drafts"])
      ? parsed["drafts"].map(parseClientDraft)
      : [];
  if (
    !isRecord(parsed) ||
    parsed["app"] !== "poradce-zivotko" ||
    parsed["version"] !== 1 ||
    !Array.isArray(parsed["clients"]) ||
    clients.some((client) => client === null) ||
    !Array.isArray(parsed["drafts"]) ||
    drafts.some((draft) => draft === null)
  ) {
    throw new Error("Soubor nemá platný formát zálohy Poradce Životko.");
  }
  return { clients: clients as ClientCard[], drafts: drafts as ClientDraft[] };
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
