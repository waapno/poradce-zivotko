import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  Calculator,
  Check,
  ClipboardCopy,
  Download,
  Info,
  MessagesSquare,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  UserRound,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { NumberField } from "./NumberField";
import { CallSpider } from "./CallSpider";
import {
  budgetCuts,
  calculate,
  checklist,
  defaultInputs,
  disabilityPension,
  fmt,
  hasDependents,
  resilienceBreakdown,
  resilienceScore,
  sicknessBenefit,
  yearParameters,
  type ClientInputs,
  type IncomeType,
  type Marital,
  type Methodology,
  type ParameterYear,
  type Priority,
  type RiskKey,
  type RiskRow,
  type Sport,
} from "@/lib/insurance-calc";
import {
  ClientStoreConflictError,
  copyImportedDrafts,
  createBackupJson,
  createDraftId,
  deleteDraft,
  getTabId,
  isDraftStorageKey,
  loadClientBackup,
  loadClientsSnapshot,
  loadDrafts,
  mergeImportedClients,
  parseBackupJson,
  saveClients,
  saveDraft,
  type ClientCard,
  type ClientDraft,
} from "@/lib/client-store";
import {
  buildMeetingText,
  defaultMeetingRecord,
  type MeetingRecord,
} from "@/lib/meeting-record";
import { cn } from "@/lib/utils";

const incomeTypes: [IncomeType, string][] = [
  ["employee", "Zaměstnanec"],
  ["osvc_flat", "OSVČ (paušál)"],
  ["osvc_real", "OSVČ (skut. náklady)"],
  ["owner", "Majitel firmy"],
];
const maritals: [Marital, string][] = [
  ["single", "Svobodný/á"],
  ["relationship", "Vztah"],
  ["married", "Manželství"],
];
const sportsList: [Sport, string][] = [
  ["none", "Žádné"],
  ["recreational", "Rekreační sport"],
  ["active", "Aktivní / registrovaný"],
  ["extreme", "Rizikové / adrenalinové"],
];
const priorities: [Priority, string, string][] = [
  ["max", "Maximální ochrana", "Velká rizika do důchodu"],
  ["balanced", "Vyvážený poměr", "Cena–výkon"],
  ["income", "Výpadek příjmu", "Důraz na PN a invaliditu"],
];

function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: [T, string][];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(([v, l]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={cn(
            "rounded-md border px-3 py-1.5 text-sm transition-colors",
            value === v
              ? "border-primary bg-primary text-primary-foreground"
              : "bg-card hover:bg-secondary",
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

const prioClass: Record<string, string> = {
  Kritická: "bg-destructive/10 text-destructive border-destructive/20",
  Důležitá: "bg-primary/10 text-primary border-primary/20",
  Doplňková: "bg-muted text-muted-foreground",
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Neznámá chyba.";
}

export function AdvisorApp() {
  const [inp, setInp] = useState<ClientInputs>(defaultInputs);
  const [overrides, setOverrides] = useState<Partial<Record<RiskKey, number>>>(
    {},
  );
  const [advisorMode, setAdvisorMode] = useState(true);
  const [workspace, setWorkspace] = useState<"analysis" | "call">("analysis");
  const [meeting, setMeeting] = useState<MeetingRecord>(defaultMeetingRecord);
  const [clients, setClients] = useState<ClientCard[]>([]);
  const [hasBackup, setHasBackup] = useState(false);
  const [tabId, setTabId] = useState("");
  const [draftId, setDraftId] = useState("");
  const [baseUpdatedAt, setBaseUpdatedAt] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<ClientDraft[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [clientsReady, setClientsReady] = useState(false);
  const [draftsReady, setDraftsReady] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "error">("saved");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [saveConflict, setSaveConflict] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState<{
    id: string | null;
    name: string;
    contact: string;
    notes: string;
    nextMeeting: string;
  }>({ id: null, name: "", contact: "", notes: "", nextMeeting: "" });
  const [search, setSearch] = useState("");

  useEffect(() => {
    let activeTabId: string;
    try {
      activeTabId = getTabId();
      setTabId(activeTabId);
    } catch (error) {
      toast.error(`Nelze připravit místní úložiště: ${errorMessage(error)}`);
      setHydrated(true);
      return;
    }

    try {
      const snapshot = loadClientsSnapshot();
      setClients(snapshot.clients);
      setClientsReady(true);
    } catch (error) {
      toast.error(`Karty klientů se nepodařilo načíst: ${errorMessage(error)}`);
    }

    try {
      setHasBackup(loadClientBackup() !== null);
    } catch (error) {
      toast.error(`Předchozí zálohu nelze načíst: ${errorMessage(error)}`);
    }

    try {
      const storedDrafts = loadDrafts();
      setDrafts(storedDrafts);
      const draft = storedDrafts.find((item) => item.tabId === activeTabId);
      if (draft) {
        setCurrent({
          id: draft.clientId,
          name: draft.name,
          contact: draft.contact,
          notes: draft.notes,
          nextMeeting: draft.nextMeeting,
        });
        setInp(draft.inputs);
        setOverrides(draft.overrides);
        setMeeting(draft.meeting ?? defaultMeetingRecord);
        setBaseUpdatedAt(draft.baseUpdatedAt);
        setDraftId(draft.id);
      } else {
        setDraftId(createDraftId(activeTabId, null));
      }
      setDraftsReady(true);
    } catch (error) {
      toast.error(
        `Rozpracované změny se nepodařilo načíst: ${errorMessage(error)}`,
      );
    }

    setHydrated(true);
  }, []);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === "advisor-clients-v1" || event.key === null) {
        try {
          const snapshot = loadClientsSnapshot();
          setClients(snapshot.clients);
          setClientsReady(true);
        } catch (error) {
          toast.error(
            `Změnu karet z jiného okna nelze načíst: ${errorMessage(error)}`,
          );
        }
      }
      if (event.key === "advisor-clients-backup-v1" || event.key === null) {
        try {
          setHasBackup(loadClientBackup() !== null);
        } catch (error) {
          toast.error(`Předchozí zálohu nelze načíst: ${errorMessage(error)}`);
        }
      }
      if (isDraftStorageKey(event.key) || event.key === null) {
        try {
          setDrafts(loadDrafts());
          setDraftsReady(true);
        } catch (error) {
          toast.error(
            `Změnu návrhů z jiného okna nelze načíst: ${errorMessage(error)}`,
          );
        }
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const set = <K extends keyof ClientInputs>(k: K, v: ClientInputs[K]) =>
    setInp((p) => ({ ...p, [k]: v }));
  const rows = useMemo(() => calculate(inp), [inp]);
  const final = (r: RiskRow) => overrides[r.key] ?? r.amount;
  const checks = useMemo(() => checklist(inp), [inp]);
  const score = resilienceScore(inp);
  const pension = disabilityPension(inp);
  const sick = sicknessBenefit(inp);
  const scoreDetails = resilienceBreakdown(inp);
  const cuts = budgetCuts(rows);
  const params = yearParameters[inp.parameterYear];
  const savedCurrent = clients.find((client) => client.id === current.id);
  const hasDraftChanges = current.id
    ? !savedCurrent ||
      JSON.stringify([
        current.name,
        current.contact,
        current.notes,
        current.nextMeeting,
        inp,
        overrides,
        meeting,
      ]) !==
        JSON.stringify([
          savedCurrent.name,
          savedCurrent.contact,
          savedCurrent.notes,
          savedCurrent.nextMeeting,
          savedCurrent.inputs,
          savedCurrent.overrides,
          savedCurrent.meeting ?? defaultMeetingRecord,
        ])
    : Boolean(
        current.name.trim() ||
        current.contact.trim() ||
        current.notes.trim() ||
        current.nextMeeting,
      ) ||
      JSON.stringify(inp) !== JSON.stringify(defaultInputs) ||
      Object.keys(overrides).length > 0 ||
      JSON.stringify(meeting) !== JSON.stringify(defaultMeetingRecord);

  useEffect(() => {
    if (!hydrated || !draftsReady || !tabId || !draftId) return;

    try {
      if (hasDraftChanges) {
        const draft: ClientDraft = {
          id: draftId,
          tabId,
          clientId: current.id,
          baseUpdatedAt,
          name: current.name,
          contact: current.contact,
          notes: current.notes,
          nextMeeting: current.nextMeeting,
          inputs: inp,
          overrides,
          meeting,
          updatedAt: new Date().toISOString(),
        };
        saveDraft(draft);
        setDrafts((existing) => [
          draft,
          ...existing.filter((item) => item.id !== draft.id),
        ]);
        setLastSavedAt(new Date());
        setSaveState("saved");
      } else {
        deleteDraft(draftId);
        setDrafts((existing) => existing.filter((item) => item.id !== draftId));
        setSaveState("saved");
      }
    } catch (error) {
      setSaveState("error");
      toast.error(`Automatické ukládání selhalo: ${errorMessage(error)}`);
    }
  }, [
    hydrated,
    draftsReady,
    tabId,
    draftId,
    current,
    baseUpdatedAt,
    inp,
    overrides,
    meeting,
    hasDraftChanges,
  ]);

  const chartData = useMemo(() => {
    const d3 = rows.find((r) => r.key === "disability3")!;
    const pn = rows.find((r) => r.key === "pn")!;
    return [
      {
        name: "Invalidita III. st.",
        Příjem: inp.netIncome,
        Stát: Math.round(pension.d3),
        Pojištění: Math.round(final(d3) > 0 ? inp.netIncome - pension.d3 : 0),
      },
      {
        name: "Invalidita II. st.",
        Příjem: inp.netIncome,
        Stát: Math.round(pension.d2),
        Pojištění: Math.round(
          final(rows.find((r) => r.key === "disability2")!) > 0
            ? inp.netIncome - pension.d2
            : 0,
        ),
      },
      {
        name: "Pracovní neschopnost",
        Příjem: inp.netIncome,
        Stát: Math.round(sick),
        Pojištění: Math.round(final(pn) * 30),
      },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, overrides, inp]);

  const adjust = (r: RiskRow, dir: 1 | -1) =>
    setOverrides((o) => ({
      ...o,
      [r.key]: Math.max(0, final(r) + dir * r.step),
    }));

  const summaryText = () =>
    buildMeetingText({
      clientName: current.name,
      inputs: inp,
      rows,
      amountFor: final,
      meeting,
    });

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText());
      toast.success("Záznam jednání zkopírován do schránky");
    } catch {
      toast.error("Kopírování se nezdařilo. Zkuste to znovu v aktivním okně.");
    }
  };

  const refreshClients = () => {
    const snapshot = loadClientsSnapshot();
    setClients(snapshot.clients);
    setClientsReady(true);
    return snapshot;
  };

  const refreshBackupStatus = () => {
    try {
      setHasBackup(loadClientBackup() !== null);
    } catch (error) {
      toast.error(`Předchozí zálohu nelze načíst: ${errorMessage(error)}`);
    }
  };

  const saveClient = (asNew = false) => {
    if (!current.name.trim()) {
      toast.error("Zadejte název karty nebo ID leadu");
      return;
    }
    if (!clientsReady || !draftsReady) {
      toast.error(
        "Místní data se nepodařilo bezpečně načíst, ukládání je zablokováno.",
      );
      return;
    }

    let snapshot;
    try {
      snapshot = loadClientsSnapshot();
    } catch (error) {
      toast.error(`Karty klientů se nepodařilo načíst: ${errorMessage(error)}`);
      return;
    }

    if (current.id && !asNew) {
      const latest = snapshot.clients.find(
        (client) => client.id === current.id,
      );
      if (!latest || latest.updatedAt !== baseUpdatedAt) {
        setClients(snapshot.clients);
        setSaveConflict(true);
        toast.error(
          "Karta se od otevření změnila nebo byla smazána. Vaše změny zůstávají uložené jako návrh.",
        );
        return;
      }
    }

    const id = current.id && !asNew ? current.id : crypto.randomUUID();
    const card: ClientCard = {
      id,
      name: current.name.trim(),
      contact: current.contact,
      notes: current.notes,
      nextMeeting: current.nextMeeting,
      inputs: inp,
      overrides,
      meeting,
      updatedAt: new Date().toISOString(),
    };
    let saved;
    try {
      saved = saveClients(
        [card, ...snapshot.clients.filter((client) => client.id !== id)],
        snapshot.revision,
      );
    } catch (error) {
      if (error instanceof ClientStoreConflictError) {
        try {
          refreshClients();
        } catch (refreshError) {
          toast.error(
            `Nelze načíst aktuální karty: ${errorMessage(refreshError)}`,
          );
        }
        setSaveConflict(true);
        toast.error(
          "Karta se právě změnila v jiném okně. Vaše změny zůstávají uložené jako návrh.",
        );
        return;
      }
      toast.error(`Kartu se nepodařilo uložit: ${errorMessage(error)}`);
      return;
    }

    setClients(saved.clients);
    refreshBackupStatus();
    setCurrent((value) => ({ ...value, id }));
    setBaseUpdatedAt(card.updatedAt);
    setDraftId(createDraftId(tabId, id));
    setSaveConflict(false);
    try {
      deleteDraft(draftId);
      setDrafts((existing) => existing.filter((draft) => draft.id !== draftId));
    } catch (error) {
      toast.error(
        `Karta je uložena, ale návrh se nepodařilo odstranit: ${errorMessage(error)}`,
      );
    }
    toast.success(
      asNew ? "Změny uloženy jako nová karta" : "Karta klienta uložena",
    );
  };

  const removeClient = (client: ClientCard) => {
    if (!window.confirm(`Opravdu smazat kartu „${client.name}“?`)) return;
    try {
      const snapshot = loadClientsSnapshot();
      const latest = snapshot.clients.find((item) => item.id === client.id);
      if (!latest) {
        setClients(snapshot.clients);
        toast.info("Karta už byla smazána v jiném okně.");
        return;
      }
      if (latest.updatedAt !== client.updatedAt) {
        setClients(snapshot.clients);
        toast.error("Karta se změnila v jiném okně, proto nebyla smazána.");
        return;
      }
      const saved = saveClients(
        snapshot.clients.filter((item) => item.id !== client.id),
        snapshot.revision,
      );
      setClients(saved.clients);
      refreshBackupStatus();
      if (current.id === client.id) newClient();
      toast.success("Karta klienta smazána");
    } catch (error) {
      toast.error(`Kartu se nepodařilo smazat: ${errorMessage(error)}`);
    }
  };

  const restoreBackup = () => {
    if (
      !window.confirm(
        "Obnovit předchozí verzi všech karet? Současná verze se zároveň uloží jako záloha.",
      )
    )
      return;
    try {
      const backup = loadClientBackup();
      if (!backup) {
        toast.info("Předchozí záloha není k dispozici.");
        setHasBackup(false);
        return;
      }
      const snapshot = loadClientsSnapshot();
      const restored = saveClients(backup, snapshot.revision);
      setClients(restored.clients);
      refreshBackupStatus();
      toast.success("Předchozí verze karet byla obnovena");
    } catch (error) {
      toast.error(`Zálohu se nepodařilo obnovit: ${errorMessage(error)}`);
    }
  };

  const openClient = (client: ClientCard) => {
    const draft = drafts.find(
      (item) => item.clientId === client.id && item.tabId === tabId,
    );
    setLastSavedAt(draft ? new Date(draft.updatedAt) : null);
    setInp(draft?.inputs ?? { ...defaultInputs, ...client.inputs });
    setOverrides(draft?.overrides ?? client.overrides);
    setMeeting(draft?.meeting ?? client.meeting ?? defaultMeetingRecord);
    setCurrent({
      id: client.id,
      name: draft?.name ?? client.name,
      contact: draft?.contact ?? client.contact,
      notes: draft?.notes ?? client.notes,
      nextMeeting: draft?.nextMeeting ?? client.nextMeeting,
    });
    setBaseUpdatedAt(draft?.baseUpdatedAt ?? client.updatedAt);
    setDraftId(draft?.id ?? createDraftId(tabId, client.id));
    setSaveConflict(false);
  };

  const openDraft = (draft: ClientDraft) => {
    setInp(draft.inputs);
    setOverrides(draft.overrides);
    setMeeting(draft.meeting ?? defaultMeetingRecord);
    setCurrent({
      id: draft.clientId,
      name: draft.name,
      contact: draft.contact,
      notes: draft.notes,
      nextMeeting: draft.nextMeeting,
    });
    setBaseUpdatedAt(draft.baseUpdatedAt);
    setDraftId(
      draft.tabId === tabId ? draft.id : `${tabId}:copy:${crypto.randomUUID()}`,
    );
    setLastSavedAt(new Date(draft.updatedAt));
    setSaveConflict(false);
  };

  const newClient = () => {
    if (!tabId) {
      toast.error("Místní úložiště není připravené.");
      return;
    }
    setInp(defaultInputs);
    setOverrides({});
    setMeeting(defaultMeetingRecord);
    setCurrent({ id: null, name: "", contact: "", notes: "", nextMeeting: "" });
    setBaseUpdatedAt(null);
    setDraftId(createDraftId(tabId, null));
    setLastSavedAt(null);
    setSaveConflict(false);
  };

  const resetCall = () => {
    if (
      !window.confirm(
        "Vyčistit kroky, poznámky a námitky hovoru? Povinné formulace RIXO zůstanou zachované.",
      )
    )
      return;
    setMeeting({
      ...defaultMeetingRecord,
      checks: {},
      objections: [],
      mandatoryPhrasing: meeting.mandatoryPhrasing,
    });
  };

  const removeDraft = (draft: ClientDraft) => {
    if (!window.confirm("Smazat tento automaticky uložený návrh?")) return;
    try {
      deleteDraft(draft.id);
      setDrafts((existing) => existing.filter((item) => item.id !== draft.id));
      if (draft.id === draftId) newClient();
      toast.success("Návrh smazán");
    } catch (error) {
      toast.error(`Návrh se nepodařilo smazat: ${errorMessage(error)}`);
    }
  };

  const exportJson = () => {
    try {
      if (!clientsReady || !draftsReady)
        throw new Error("Místní data ještě nejsou bezpečně načtena.");
      const json = createBackupJson(clients, loadDrafts());
      const url = URL.createObjectURL(
        new Blob([json], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `poradce-zivotko-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("JSON záloha stažena");
    } catch (error) {
      toast.error(`Zálohu se nepodařilo vytvořit: ${errorMessage(error)}`);
    }
  };

  const importJson = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (!clientsReady || !draftsReady || !tabId)
        throw new Error("Místní úložiště ještě není připravené.");
      if (file.size > 10 * 1024 * 1024)
        throw new Error("Soubor je větší než povolených 10 MB.");
      const backup = parseBackupJson(await file.text());
      const snapshot = loadClientsSnapshot();
      const merged = mergeImportedClients(snapshot.clients, backup.clients);
      let importedCount = 0;
      if (merged.added > 0) {
        const saved = saveClients(merged.clients, snapshot.revision);
        setClients(saved.clients);
        refreshBackupStatus();
        importedCount = merged.added;
      }

      const existingDrafts = loadDrafts();
      const draftCopies = copyImportedDrafts(
        existingDrafts,
        backup.drafts,
        tabId,
      );
      for (const draft of draftCopies) saveDraft(draft);
      setDrafts(loadDrafts());
      toast.success(
        `Import dokončen: ${importedCount} klientů, ${draftCopies.length} návrhů; ${merged.skipped} existujících klientů přeskočeno.`,
      );
    } catch (error) {
      toast.error(`JSON import se nepodařil: ${errorMessage(error)}`);
    } finally {
      event.target.value = "";
    }
  };

  const filtered = clients.filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase()),
  );
  const totalOverrides = Object.keys(overrides).length;

  return (
    <div className="min-h-screen bg-background">
      <header className="no-print sticky top-0 z-20 border-b bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-lg bg-success">
              <ShieldCheck className="size-5 text-success-foreground" />
            </div>
            <div>
              <div className="text-base font-extrabold leading-tight">
                Poradce Životko
              </div>
              <div className="text-xs opacity-75">
                Návrh životního pojištění na míru
              </div>
            </div>
          </div>
          <nav
            className="flex rounded-lg bg-primary-foreground/10 p-1"
            aria-label="Pracovní plocha"
          >
            <Button
              variant={workspace === "analysis" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setWorkspace("analysis")}
            >
              <Calculator className="size-4" /> Analýza
            </Button>
            <Button
              variant={workspace === "call" ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setWorkspace("call")}
            >
              <MessagesSquare className="size-4" /> Pavouk hovoru
            </Button>
          </nav>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg bg-primary-foreground/10 px-3 py-1.5 text-sm">
              <span className={cn(!advisorMode && "font-semibold")}>
                Schůzka
              </span>
              <Switch
                checked={advisorMode}
                onCheckedChange={setAdvisorMode}
                aria-label="Režim poradce"
              />
              <span className={cn(advisorMode && "font-semibold")}>
                Poradce
              </span>
            </div>
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="secondary" size="sm">
                  <Users className="size-4" /> Klienti ({clients.length})
                </Button>
              </SheetTrigger>
              <SheetContent className="w-full overflow-y-auto sm:max-w-md">
                <SheetHeader>
                  <SheetTitle>Moje karty klientů</SheetTitle>
                </SheetHeader>
                <div className="space-y-3 px-4 pb-6">
                  <Button
                    className="w-full"
                    variant="outline"
                    onClick={newClient}
                  >
                    <Plus className="size-4" /> Nový klient
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" onClick={exportJson}>
                      <Download className="size-4" /> Export JSON
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => importInputRef.current?.click()}
                    >
                      <Upload className="size-4" /> Import JSON
                    </Button>
                  </div>
                  {hasBackup && (
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={restoreBackup}
                    >
                      <RotateCcw className="size-4" /> Obnovit předchozí verzi
                    </Button>
                  )}
                  <input
                    ref={importInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="sr-only"
                    onChange={importJson}
                  />
                  {drafts.length > 0 && (
                    <div className="space-y-2 border-y py-3">
                      <p className="text-sm font-semibold">
                        Automaticky uložené návrhy ({drafts.length})
                      </p>
                      {drafts.map((draft) => (
                        <div
                          key={draft.id}
                          className="flex items-center gap-2 rounded-lg border p-2"
                        >
                          <button
                            type="button"
                            className="min-w-0 flex-1 text-left"
                            onClick={() => openDraft(draft)}
                          >
                            <div className="truncate text-sm font-medium">
                              {draft.name || "Nový klient"}
                              {draft.id === draftId ? " · právě otevřeno" : ""}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {draft.clientId
                                ? "Rozpracovaná změna karty"
                                : "Nový návrh"}{" "}
                              ·{" "}
                              {new Date(draft.updatedAt).toLocaleString(
                                "cs-CZ",
                              )}
                            </div>
                          </button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Smazat návrh ${draft.name || "nový klient"}`}
                            onClick={() => removeDraft(draft)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                  <Input
                    placeholder="Hledat podle jména…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  {filtered.length === 0 && (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                      Zatím žádné uložené karty.
                    </p>
                  )}
                  {filtered.map((c) => {
                    const s = resilienceScore({
                      ...defaultInputs,
                      ...c.inputs,
                    });
                    return (
                      <div
                        key={c.id}
                        className={cn(
                          "rounded-lg border p-3",
                          current.id === c.id && "border-success bg-accent/40",
                        )}
                      >
                        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                          <button
                            type="button"
                            className="min-w-0 text-left"
                            onClick={() => openClient(c)}
                          >
                            <div className="truncate font-semibold">
                              {c.name}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {c.inputs.age} let · {fmt(c.inputs.netIncome)}{" "}
                              Kč/měs. · odolnost {s}/100
                            </div>
                            {c.nextMeeting && (
                              <div className="mt-1 text-xs text-accent-foreground">
                                Další schůzka:{" "}
                                {new Date(c.nextMeeting).toLocaleDateString(
                                  "cs-CZ",
                                )}
                              </div>
                            )}
                          </button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Smazat ${c.name}`}
                            onClick={() => removeClient(c)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                  <p className="pt-2 text-xs text-muted-foreground">
                    Karty i návrhy se ukládají jako JSON pouze v tomto
                    prohlížeči. Export vytvoří přenositelnou JSON zálohu.
                  </p>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      <main
        className={cn(
          "mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]",
          workspace !== "analysis" && "hidden",
        )}
      >
        <div className="no-print space-y-5">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <UserRound className="size-4" /> Karta klienta
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cname">Název karty / ID leadu</Label>
                  <Input
                    id="cname"
                    value={current.name}
                    onChange={(e) =>
                      setCurrent({ ...current, name: e.target.value })
                    }
                    placeholder="Lead 2026-0148"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ccontact">Kontakt</Label>
                  <Input
                    id="ccontact"
                    value={current.contact}
                    onChange={(e) =>
                      setCurrent({ ...current, contact: e.target.value })
                    }
                    placeholder="e-mail / telefon"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cmeet">Další schůzka</Label>
                <Input
                  id="cmeet"
                  type="date"
                  value={current.nextMeeting}
                  onChange={(e) =>
                    setCurrent({ ...current, nextMeeting: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cnotes">Poznámky</Label>
                <Textarea
                  id="cnotes"
                  rows={2}
                  value={current.notes}
                  onChange={(e) =>
                    setCurrent({ ...current, notes: e.target.value })
                  }
                  placeholder="Přání a pracovní poznámky; bez zdravotních údajů…"
                />
              </div>
              <Button
                onClick={() => saveClient()}
                className="w-full bg-success text-success-foreground hover:bg-success/90"
              >
                <Save className="size-4" />{" "}
                {current.id ? "Uložit změny" : "Uložit kartu"}
              </Button>
              <p
                className="text-center text-xs text-muted-foreground"
                aria-live="polite"
              >
                {saveState === "error"
                  ? "Automatické ukládání selhalo"
                  : lastSavedAt
                    ? `Návrh uložen ${lastSavedAt.toLocaleTimeString("cs-CZ")}`
                    : "Změny návrhu se ukládají automaticky"}
              </p>
              <p className="text-center text-xs text-muted-foreground">
                Rozpracované změny se ukládají odděleně; tlačítkem výše je
                potvrdíte do karty klienta.
              </p>
              {saveConflict && (
                <div className="space-y-2 rounded-md border border-warning bg-warning/10 p-3 text-sm">
                  <p>
                    Kartu mezitím změnilo jiné okno. Vaše rozepsané změny jsou
                    zachované jako návrh.
                  </p>
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => saveClient(true)}
                  >
                    Uložit změny jako novou kartu
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                <span className="text-success">A</span> · Základní profil
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <NumberField
                label="Věk"
                value={inp.age}
                onChange={(v) => set("age", Math.min(65, Math.max(18, v)))}
                min={18}
                max={65}
                step={1}
                suffix="let"
              />
              <div className="space-y-2">
                <Label>Typ příjmu</Label>
                <Segmented
                  options={incomeTypes}
                  value={inp.incomeType}
                  onChange={(v) => set("incomeType", v)}
                />
              </div>
              {inp.incomeType !== "employee" && (
                <label className="flex items-center gap-2 text-sm">
                  <Switch
                    checked={inp.osvcSicknessInsurance}
                    onCheckedChange={(v) => set("osvcSicknessInsurance", v)}
                  />{" "}
                  Platí dobrovolné nemocenské pojištění
                </label>
              )}
              <NumberField
                label="Čistý měsíční příjem"
                value={inp.netIncome}
                onChange={(v) => set("netIncome", v)}
                min={0}
                max={200000}
                step={1000}
              />
              <NumberField
                label="Hrubý měsíční příjem"
                value={inp.grossIncome}
                onChange={(v) => set("grossIncome", v)}
                min={0}
                max={300000}
                step={1000}
              />
              <NumberField
                label="Odpracované roky pojištění"
                value={inp.insuranceYears}
                onChange={(v) => set("insuranceYears", Math.min(50, v))}
                min={0}
                max={50}
                step={1}
                suffix="let"
              />
              {inp.incomeType !== "employee" && inp.osvcSicknessInsurance && (
                <NumberField
                  label="Vyměřovací základ nemocenského OSVČ"
                  value={inp.osvcSicknessBase}
                  onChange={(v) => set("osvcSicknessBase", v)}
                  min={0}
                  max={100000}
                  step={500}
                />
              )}
              <NumberField
                label="Nutné výdaje domácnosti / měs."
                value={inp.expenses}
                onChange={(v) => set("expenses", v)}
                min={0}
                max={150000}
                step={1000}
              />
              <NumberField
                label="Finanční rezerva"
                value={inp.reserve}
                onChange={(v) => set("reserve", v)}
                min={0}
                max={2000000}
                step={10000}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                <span className="text-success">B</span> · Rodina a závazky
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <Label>Rodinný stav</Label>
                <Segmented
                  options={maritals}
                  value={inp.marital}
                  onChange={(v) => set("marital", v)}
                />
              </div>
              <NumberField
                label="Nezaopatřené děti"
                value={inp.kids}
                onChange={(v) => set("kids", Math.min(5, v))}
                min={0}
                max={5}
                step={1}
                suffix=""
              />
              {inp.kids > 0 && (
                <NumberField
                  label="Věk nejmladšího dítěte"
                  value={inp.youngestKidAge}
                  onChange={(v) => set("youngestKidAge", Math.min(26, v))}
                  min={0}
                  max={26}
                  step={1}
                  suffix="let"
                />
              )}
              <NumberField
                label="Hypotéka a úvěry celkem"
                value={inp.debt}
                onChange={(v) => set("debt", v)}
                min={0}
                max={15000000}
                step={50000}
              />
              {inp.debt > 0 && (
                <>
                  <NumberField
                    label="Zbývající doba splácení"
                    value={inp.debtYears}
                    onChange={(v) => set("debtYears", Math.min(40, v))}
                    min={0}
                    max={40}
                    step={1}
                    suffix="let"
                  />
                  <NumberField
                    label="Měsíční splátka úvěrů"
                    value={inp.debtPayment}
                    onChange={(v) => set("debtPayment", v)}
                    min={0}
                    max={100000}
                    step={500}
                  />
                </>
              )}
              <div className="space-y-2">
                <Label>Koníčky a sporty</Label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {sportsList.map(([v, l]) => (
                    <label key={v} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={inp.sports.includes(v)}
                        onCheckedChange={(c) => {
                          if (v === "none") set("sports", c ? ["none"] : []);
                          else
                            set(
                              "sports",
                              c
                                ? [
                                    ...inp.sports.filter(
                                      (s) => s !== "none" && s !== v,
                                    ),
                                    v,
                                  ]
                                : inp.sports.filter((s) => s !== v),
                            );
                        }}
                      />
                      {l}
                    </label>
                  ))}
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={inp.smoker}
                  onCheckedChange={(v) => set("smoker", v)}
                />{" "}
                Kuřák
              </label>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                <span className="text-success">C</span> · Stávající zajištění a
                priority
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <NumberField
                label="Investice a majetek k likvidaci"
                value={inp.assets}
                onChange={(v) => set("assets", v)}
                min={0}
                max={5000000}
                step={10000}
              />
              <div className="grid gap-2 sm:grid-cols-3">
                {priorities.map(([v, l, d]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => set("priority", v)}
                    className={cn(
                      "rounded-lg border p-3 text-left transition-colors",
                      inp.priority === v
                        ? "border-success bg-accent"
                        : "hover:bg-secondary",
                    )}
                  >
                    <div className="text-sm font-semibold">{l}</div>
                    <div className="text-xs text-muted-foreground">{d}</div>
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={inp.wantsPainComp}
                  onCheckedChange={(v) => set("wantsPainComp", v)}
                />{" "}
                Klient chce „bolestné“ (DOÚ, hospitalizace)
              </label>
              <NumberField
                label="Rozpočet klienta na pojištění"
                value={inp.monthlyBudget}
                onChange={(v) => set("monthlyBudget", v)}
                min={0}
                max={10000}
                step={100}
              />
              <div className="space-y-2">
                <Label>Metodika smrti</Label>
                <Segmented<Methodology>
                  options={[
                    ["standard", "Vlastní (měsíce příjmu)"],
                    ["rixo", "RIXO (2× roční příjem + úvěr)"],
                  ]}
                  value={inp.methodology}
                  onChange={(v) => set("methodology", v)}
                />
              </div>
              <div className="space-y-2">
                <Label>Parametry státních dávek</Label>
                <Segmented<"2026" | "2027">
                  options={[
                    ["2026", "Rok 2026"],
                    ["2027", "Rok 2027"],
                  ]}
                  value={String(inp.parameterYear) as "2026" | "2027"}
                  onChange={(v) =>
                    set("parameterYear", Number(v) as ParameterYear)
                  }
                />
                <p className="text-xs text-muted-foreground">
                  Základní výměra {fmt(params.pensionBase)} Kč, 1. redukční
                  hranice {fmt(params.pensionFirstLimit)} Kč (
                  {Math.round(params.pensionFirstRate * 100)} %), hranice
                  nemocenské {params.sicknessLimits.map(fmt).join(" / ")} Kč.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="print-full space-y-5 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
          <div className="hidden print:block">
            <h1 className="text-2xl font-bold">
              Návrh životního pojištění{current.name && ` – ${current.name}`}
            </h1>
            <p className="text-sm text-muted-foreground">
              {new Date().toLocaleDateString("cs-CZ")}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Stat
              label="Finanční odolnost"
              value={`${score}/100`}
              tone={score >= 60 ? "good" : score >= 35 ? "mid" : "bad"}
              hint={
                score >= 60 ? "Dobrá" : score >= 35 ? "Průměrná" : "Zranitelná"
              }
            />
            <Stat
              label="Rezerva vydrží"
              value={`${(inp.reserve / Math.max(1, inp.expenses)).toFixed(1)} měs.`}
              tone={inp.reserve >= 3 * inp.expenses ? "good" : "bad"}
              hint="cíl 3–6 měsíců"
            />
            <Stat
              label="Volné cash-flow"
              value={`${fmt(inp.netIncome - inp.expenses - inp.debtPayment)} Kč`}
              tone={
                inp.netIncome - inp.expenses - inp.debtPayment > 0
                  ? "good"
                  : "bad"
              }
              hint="na pojistné a spoření"
            />
          </div>

          {advisorMode && (
            <p className="no-print -mt-2 text-[11px] text-muted-foreground">
              Odolnost = rezerva {scoreDetails.reserve}/40 + splátky{" "}
              {scoreDetails.debt}/30 + majetek {scoreDetails.assets}/20 +
              domácnost {scoreDetails.household}/10. Interní pomocný ukazatel,
              ne hodnocení RIXO.
            </p>
          )}

          {advisorMode && (
            <Card className="no-print">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  Je to drahé? Co ubrat první
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-sm">
                {cuts.map((c) => (
                  <p key={c}>{c}</p>
                ))}
                <p className="pt-1 text-xs text-muted-foreground">
                  Rozpočet klienta: {fmt(inp.monthlyBudget)} Kč/měs. Ceny berte
                  z RIXO.
                </p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
              <CardTitle className="text-base">
                Doporučené pojistné částky
              </CardTitle>
              {totalOverrides > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="no-print"
                  onClick={() => setOverrides({})}
                >
                  <RotateCcw className="size-4" /> Vrátit doporučení
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-2">
              {rows.map((r) => {
                const v = final(r);
                const changed =
                  overrides[r.key] !== undefined &&
                  overrides[r.key] !== r.amount;
                return (
                  <div
                    key={r.key}
                    className={cn(
                      "rounded-lg border p-3",
                      v === 0 && "opacity-60",
                    )}
                  >
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold">{r.name}</span>
                          <Badge
                            variant="outline"
                            className={prioClass[r.priority]}
                          >
                            {r.priority}
                          </Badge>
                          <Badge variant="outline" className="font-normal">
                            {r.sumType}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {r.reason}
                        </p>
                        {advisorMode && (
                          <p className="no-print mt-1 font-mono text-[11px] text-accent-foreground">
                            ƒ {r.method}
                          </p>
                        )}
                        {advisorMode &&
                          r.altConstant !== undefined &&
                          r.altConstant > 0 && (
                            <p className="no-print mt-0.5 text-[11px] text-muted-foreground">
                              Alternativa konstantní částka:{" "}
                              {fmt(r.altConstant)} Kč
                            </p>
                          )}
                        {changed && (
                          <p className="mt-0.5 text-[11px] text-warning-foreground">
                            Upraveno (doporučeno {fmt(r.amount)} {r.unit})
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="outline"
                          size="icon"
                          className="no-print size-7"
                          aria-label={`Snížit ${r.name}`}
                          onClick={() => adjust(r, -1)}
                        >
                          <Minus className="size-3" />
                        </Button>
                        <div className="text-right">
                          <Input
                            aria-label={`Částka ${r.name}`}
                            className="no-print h-8 w-32 text-right font-semibold tabular-nums"
                            type="text"
                            inputMode="numeric"
                            value={fmt(v)}
                            onChange={(e) => {
                              const parsed =
                                Number(e.target.value.replace(/\D/g, "")) || 0;
                              setOverrides((o) => ({
                                ...o,
                                [r.key]: Math.max(0, parsed),
                              }));
                            }}
                          />
                          <span className="hidden font-semibold print:inline">
                            {fmt(v)}
                          </span>
                          <div className="text-[10px] text-muted-foreground">
                            {r.unit}
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          size="icon"
                          className="no-print size-7"
                          aria-label={`Zvýšit ${r.name}`}
                          onClick={() => adjust(r, 1)}
                        >
                          <Plus className="size-3" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-1">
              <CardTitle className="text-base">
                Co se stane s příjmem (Kč/měs.)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    margin={{ left: 0, right: 8, top: 8 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--border)"
                      vertical={false}
                    />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v: number) =>
                        v >= 1000000
                          ? `${(v / 1000000).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} mil.`
                          : v >= 1000
                            ? `${(v / 1000).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} tis.`
                            : fmt(v)
                      }
                    />
                    <Tooltip formatter={(v: number) => `${fmt(v)} Kč`} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar
                      dataKey="Příjem"
                      fill="var(--chart-1)"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar dataKey="Stát" stackId="s" fill="var(--chart-2)" />
                    <Bar
                      dataKey="Pojištění"
                      stackId="s"
                      fill="var(--chart-3)"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {!advisorMode && (
                <p className="mt-2 text-sm text-muted-foreground">
                  Při vážné invaliditě by vám stát posílal jen asi{" "}
                  <b>{fmt(pension.d3)} Kč</b> měsíčně. Pojištění dorovná rozdíl,
                  abyste udrželi
                  {hasDependents(inp)
                    ? " životní úroveň rodiny"
                    : " svou životní úroveň"}
                  {inp.debt > 0 ? " a splátky hypotéky" : ""}.
                </p>
              )}
            </CardContent>
          </Card>

          {advisorMode && (
            <Card className="no-print">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Checklist poradce</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {checks.map((c, idx) => (
                  <div
                    key={idx}
                    className={cn(
                      "flex gap-2 rounded-md p-2 text-sm",
                      c.level === "warn" ? "bg-warning/15" : "bg-secondary",
                    )}
                  >
                    {c.level === "warn" ? (
                      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning-foreground" />
                    ) : (
                      <Info className="mt-0.5 size-4 shrink-0 text-primary" />
                    )}
                    <span>{c.text}</span>
                  </div>
                ))}
                {current.notes && (
                  <div className="rounded-md border border-dashed p-2 text-sm">
                    <b>Poznámky:</b> {current.notes}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {!advisorMode && (
            <Card>
              <CardContent className="space-y-2 pt-6 text-sm">
                {[
                  "Nejdřív chráníme to, co by vás finančně zničilo – invaliditu a závažné nemoci.",
                  "Drobné úrazy a krátké nemoci zvládne vaše rezerva, nemá smysl je draze pojišťovat.",
                  "Částky klesají s hypotékou a blížícím se důchodem – platíte jen za to, co opravdu potřebujete.",
                ].map((t) => (
                  <div key={t} className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-success" />
                    {t}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <div className="no-print grid gap-2 sm:grid-cols-2">
            <Button
              onClick={copySummary}
              className="bg-success text-success-foreground hover:bg-success/90"
            >
              <ClipboardCopy className="size-4" /> Kopírovat záznam jednání
            </Button>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="size-4" /> Exportovat do PDF / Tisk
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Orientační výpočet. Státní invalidní důchod a nemocenská jsou
            zjednodušené odhady; konečné podmínky určuje pojišťovna.
          </p>
        </div>
      </main>
      {workspace === "call" && (
        <main className="no-print mx-auto max-w-7xl px-4 py-6">
          <CallSpider
            inputs={inp}
            onInputsChange={(patch) =>
              setInp((currentInputs) => ({ ...currentInputs, ...patch }))
            }
            clientName={current.name}
            onClientNameChange={(name) =>
              setCurrent((value) => ({ ...value, name }))
            }
            meeting={meeting}
            onMeetingChange={setMeeting}
            rows={rows}
            amountFor={final}
            onOpenAnalysis={() => setWorkspace("analysis")}
            onCopyRecord={copySummary}
            onReset={resetCall}
          />
        </main>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone: "good" | "mid" | "bad";
}) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div
        className={cn(
          "text-xl font-extrabold tabular-nums",
          tone === "good"
            ? "text-success"
            : tone === "mid"
              ? "text-warning-foreground"
              : "text-destructive",
        )}
      >
        {value}
      </div>
      <div className="text-[11px] text-muted-foreground">{hint}</div>
    </div>
  );
}
