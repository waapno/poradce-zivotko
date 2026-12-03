import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardCopy,
  FileText,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  fmt,
  type ClientInputs,
  type RiskKey,
  type RiskRow,
} from "@/lib/insurance-calc";
import {
  callSteps,
  objectionScripts,
  qaCheckIds,
  type MeetingRecord,
} from "@/lib/meeting-record";
import { cn } from "@/lib/utils";

const openingItems = [
  ["o1", "Pozdrav, své jméno a RIXO.cz"],
  [
    "o2",
    "Důvod: porovnání, které si klient udělal; nepoužívat slovo „poptávka“",
  ],
  ["o3", "Zeptat se, zda má čas, a počkat na odpověď"],
  [
    "o4",
    "Postavení: vázaný zástupce, nebo zaměstnanec — ověřit ve smlouvě s RIXO a použít správnou formulaci",
  ],
  ["o6", "Informovat o nahrávání hovoru, pokud RIXO hovory nahrává"],
  [
    "o7",
    "Říct, co klient dostane: informační dokument a záznam z jednání před sjednáním",
  ],
  ["o5", "Role: „Nic nedoporučím, dokud nevím, co potřebujete.“"],
] as const;

const healthItems = [
  ["z0", "Před zdravotními otázkami upozornit na zpracování zdravotních údajů"],
  ["z1", "Vysvětlit, že zdravotní dotazník musí být zcela pravdivý"],
  [
    "z2",
    "Posuzování může trvat delší dobu; neříkat konkrétní termín bez ověření",
  ],
  ["z3", "Vysvětlit rozdíl mezi čekací a karenční dobou"],
  [
    "z4",
    "Čekací doby a jejich běh při navýšení ověřit v podmínkách konkrétní pojišťovny",
  ],
] as const;

const qaItems = [
  [
    "q1",
    "Záznam jednání s potřebami, doporučením a odůvodněním bude odeslán před sjednáním",
  ],
  [
    "q2",
    "Předsmluvní informace: krytí, výluky, pojistné, doba, ukončení a hlášení škody",
  ],
  ["q3", "Vysvětleno, že rizikové pojištění není spoření"],
  ["q4", "Čekací a karenční doby jsou srozumitelně vysvětleny"],
  ["q5", "Pravdivost zdravotního dotazníku potvrdil klient"],
  ["q6", "Stará smlouva se ruší až po plném přijetí nové"],
  [
    "q7",
    "Klient zná zákonnou lhůtu pro odstoupení; její délku ověřit v dokumentaci",
  ],
  ["q8", "Neslíbil jsem úsporu, výši dávek ani jistou výplatu"],
] as const;

const coverageOrder: RiskKey[] = [
  "disability3",
  "disability2",
  "death",
  "deathDebt",
  "pn",
  "tnu",
  "ci",
  "disability1",
  "dou",
  "hosp",
];

interface CallSpiderProps {
  inputs: ClientInputs;
  onInputsChange: (patch: Partial<ClientInputs>) => void;
  clientName: string;
  onClientNameChange: (name: string) => void;
  meeting: MeetingRecord;
  onMeetingChange: (meeting: MeetingRecord) => void;
  rows: RiskRow[];
  amountFor: (row: RiskRow) => number;
  onOpenAnalysis: () => void;
  onCopyRecord: () => void;
  onReset: () => void;
}

export function CallSpider({
  inputs,
  onInputsChange,
  clientName,
  onClientNameChange,
  meeting,
  onMeetingChange,
  rows,
  amountFor,
  onOpenAnalysis,
  onCopyRecord,
  onReset,
}: CallSpiderProps) {
  const step = Math.max(0, Math.min(callSteps.length - 1, meeting.currentStep));
  const patch = (value: Partial<MeetingRecord>) =>
    onMeetingChange({ ...meeting, ...value });
  const setStep = (currentStep: number) => patch({ currentStep });
  const toggle = (id: string, checked: boolean) =>
    patch({ checks: { ...meeting.checks, [id]: checked } });
  const qaDone = qaCheckIds.filter((id) => meeting.checks[id]).length;
  const selectedObjection = objectionScripts.find(
    (item) => item.title === meeting.objections.at(-1),
  );

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-warning-foreground">
        <b>Soukromí:</b> používejte ID leadu místo jména. Nezapisujte rodné
        číslo ani konkrétní zdravotní údaje; zdravotní dotazník patří do
        firemního systému.
      </div>
      <div className="grid gap-5 lg:grid-cols-[190px_minmax(0,1fr)]">
        <nav
          aria-label="Kroky hovoru"
          className="flex gap-1 overflow-x-auto pb-1 lg:sticky lg:top-24 lg:flex-col lg:self-start lg:overflow-visible"
        >
          {callSteps.map((title, index) => (
            <button
              key={title}
              type="button"
              onClick={() => setStep(index)}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                index === step
                  ? "border-primary bg-primary text-primary-foreground"
                  : index < step
                    ? "border-success/30 bg-accent"
                    : "bg-card hover:bg-secondary",
              )}
            >
              <span
                className={cn(
                  "flex size-5 items-center justify-center rounded-full border text-[11px]",
                  index < step &&
                    "border-success bg-success text-success-foreground",
                )}
              >
                {index < step ? <Check className="size-3" /> : index + 1}
              </span>
              {title}
            </button>
          ))}
        </nav>

        <Card>
          <CardHeader className="pb-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-success">
              Krok {step + 1} z {callSteps.length}
            </p>
            <CardTitle className="text-xl">{callSteps[step]}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {step === 0 && (
              <>
                <Checklist
                  items={openingItems}
                  checks={meeting.checks}
                  onToggle={toggle}
                />
                <div className="rounded-lg bg-accent p-4 text-sm italic">
                  „Co vás vedlo k tomu, že jste pojištění začal řešit právě
                  teď?“
                </div>
                <Field
                  label="Povinné formulace z interní wiki RIXO"
                  htmlFor="mandatory-phrasing"
                >
                  <Textarea
                    id="mandatory-phrasing"
                    value={meeting.mandatoryPhrasing}
                    onChange={(event) =>
                      patch({ mandatoryPhrasing: event.target.value })
                    }
                    placeholder="Nahrávání hovoru, ověření totožnosti a další interní povinnosti…"
                    rows={4}
                  />
                </Field>
              </>
            )}

            {step === 1 && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="ID leadu / název karty" htmlFor="call-lead">
                    <Input
                      id="call-lead"
                      value={clientName}
                      onChange={(event) =>
                        onClientNameChange(event.target.value)
                      }
                      placeholder="Lead 2026-0148"
                    />
                  </Field>
                  <CallNumber
                    label="Věk"
                    value={inputs.age}
                    onChange={(age) => onInputsChange({ age })}
                    suffix="let"
                  />
                  <CallNumber
                    label="Čistý příjem měsíčně"
                    value={inputs.netIncome}
                    onChange={(netIncome) => onInputsChange({ netIncome })}
                  />
                  <CallNumber
                    label="Hrubý příjem měsíčně"
                    value={inputs.grossIncome}
                    onChange={(grossIncome) => onInputsChange({ grossIncome })}
                  />
                  <CallNumber
                    label="Zbývající úvěr"
                    value={inputs.debt}
                    onChange={(debt) => onInputsChange({ debt })}
                  />
                  <CallNumber
                    label="Splátka měsíčně"
                    value={inputs.debtPayment}
                    onChange={(debtPayment) => onInputsChange({ debtPayment })}
                  />
                  <CallNumber
                    label="Finanční rezerva"
                    value={inputs.reserve}
                    onChange={(reserve) => onInputsChange({ reserve })}
                  />
                  <CallNumber
                    label="Rozpočet na pojištění"
                    value={inputs.monthlyBudget}
                    onChange={(monthlyBudget) =>
                      onInputsChange({ monthlyBudget })
                    }
                    suffix="Kč/měs."
                  />
                </div>
                <Field
                  label="Motiv klienta, jeho slovy"
                  htmlFor="call-motivation"
                >
                  <Textarea
                    id="call-motivation"
                    value={meeting.motivation}
                    onChange={(event) =>
                      patch({ motivation: event.target.value })
                    }
                    placeholder="Co se stalo a čeho se klient obává?"
                  />
                </Field>
                <Field
                  label="Stávající smlouvy: co kryjí a v jakých částkách"
                  htmlFor="existing-contracts"
                >
                  <Textarea
                    id="existing-contracts"
                    value={meeting.existingContracts}
                    onChange={(event) =>
                      patch({ existingContracts: event.target.value })
                    }
                    placeholder="Bez čísel smluv a citlivých údajů…"
                  />
                </Field>
                <Warning>
                  Starou smlouvu IŽP/KŽP neradit rušit. Předčasné ukončení může
                  znamenat nízké odkupné a dodanění uplatněných odpočtů.
                </Warning>
              </>
            )}

            {step === 2 && (
              <>
                <Checklist
                  items={healthItems}
                  checks={meeting.checks}
                  onToggle={toggle}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Definition term="Čekací doba">
                    Období po sjednání, kdy pojištění ještě nekryje sjednanou
                    událost. Typická délka se liší podle rizika a pojišťovny.
                  </Definition>
                  <Definition term="Karenční doba">
                    Počet dnů pracovní neschopnosti, které klient kryje sám;
                    pojistné plnění začíná až po jejím uplynutí.
                  </Definition>
                </div>
                <Warning>
                  Konkrétní čekací doby a výluky čtěte z pojistných podmínek
                  nebo interní wiki RIXO. Zdravotní podrobnosti sem nepište.
                </Warning>
              </>
            )}

            {step === 3 && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-secondary p-3">
                  <p className="text-sm">
                    Částky se přebírají ze stejného výpočtu jako analýza. Cenu
                    konkrétní nabídky ověřte v RIXO.
                  </p>
                  <Button variant="outline" size="sm" onClick={onOpenAnalysis}>
                    Upravit analýzu
                  </Button>
                </div>
                <div className="space-y-2">
                  {coverageOrder.map((key, index) => {
                    const row = rows.find((item) => item.key === key);
                    if (!row) return null;
                    return (
                      <div
                        key={key}
                        className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-start"
                      >
                        <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                          {index + 1}
                        </span>
                        <div>
                          <div className="font-semibold">{row.name}</div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {row.reason}
                          </p>
                        </div>
                        <div className="font-bold text-primary sm:text-right">
                          {fmt(amountFor(row))}{" "}
                          <span className="text-xs font-normal">
                            {row.unit}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {step === 4 && (
              <>
                <div className="flex flex-wrap gap-2">
                  {objectionScripts.map((item) => {
                    const selected = meeting.objections.includes(item.title);
                    return (
                      <Button
                        key={item.title}
                        variant={selected ? "default" : "outline"}
                        size="sm"
                        onClick={() =>
                          patch({
                            objections: selected
                              ? meeting.objections.filter(
                                  (title) => title !== item.title,
                                )
                              : [...meeting.objections, item.title],
                          })
                        }
                      >
                        „{item.title}“
                      </Button>
                    );
                  })}
                </div>
                {selectedObjection ? (
                  <div className="space-y-3 rounded-lg border p-4">
                    <h3 className="font-bold">„{selectedObjection.title}“</h3>
                    <ScriptLine
                      number={1}
                      title="Uznání"
                      text={selectedObjection.acknowledgement}
                    />
                    <ScriptLine
                      number={2}
                      title="Přerámování"
                      text={selectedObjection.reframe}
                    />
                    <ScriptLine
                      number={3}
                      title="Otázka"
                      text={selectedObjection.question}
                      accent
                    />
                    <Warning>
                      <b>QA a ZDPZ:</b> {selectedObjection.qa}
                    </Warning>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Vyberte námitku a zobrazí se doporučený postup rozhovoru.
                  </p>
                )}
              </>
            )}

            {step === 5 && (
              <>
                <div className="rounded-lg bg-secondary p-3 text-sm">
                  Splněno{" "}
                  <b>
                    {qaDone} z {qaCheckIds.length}
                  </b>
                  . Kontrola slouží jako osobní pomůcka; dodržení pravidel RIXO
                  a předání dokumentů klientovi si ověřte v interním procesu.
                </div>
                <Checklist
                  items={qaItems}
                  checks={meeting.checks}
                  onToggle={toggle}
                />
              </>
            )}

            {step === 6 && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Výsledek" htmlFor="call-outcome">
                    <Input
                      id="call-outcome"
                      value={meeting.outcome}
                      onChange={(event) =>
                        patch({ outcome: event.target.value })
                      }
                      placeholder="Záznam odeslán, čeká / další schůzka…"
                    />
                  </Field>
                  <Field label="Další krok a termín" htmlFor="call-next">
                    <Input
                      id="call-next"
                      value={meeting.nextStep}
                      onChange={(event) =>
                        patch({ nextStep: event.target.value })
                      }
                      placeholder="Zavolat 8. 12. v 17:00"
                    />
                  </Field>
                </div>
                <Field
                  label="Moje doporučení a odůvodnění"
                  htmlFor="call-recommendation"
                >
                  <Textarea
                    id="call-recommendation"
                    value={meeting.recommendation}
                    onChange={(event) =>
                      patch({ recommendation: event.target.value })
                    }
                    rows={3}
                  />
                </Field>
                <Field
                  label="Co klient odmítl nebo jsme z nabídky ubrali"
                  htmlFor="call-rejected"
                >
                  <Textarea
                    id="call-rejected"
                    value={meeting.rejectedCoverage}
                    onChange={(event) =>
                      patch({ rejectedCoverage: event.target.value })
                    }
                    placeholder="Uvést i vysvětlený důsledek…"
                    rows={3}
                  />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <Button
                    className="bg-success text-success-foreground hover:bg-success/90"
                    onClick={onCopyRecord}
                  >
                    <ClipboardCopy className="size-4" /> Kopírovat záznam
                    jednání
                  </Button>
                  <Button variant="outline" onClick={onOpenAnalysis}>
                    <FileText className="size-4" /> Zobrazit analýzu a tisk
                  </Button>
                  <Button variant="ghost" onClick={onReset}>
                    <RotateCcw className="size-4" /> Vyčistit hovor
                  </Button>
                </div>
              </>
            )}

            <div className="flex items-center justify-between border-t pt-4">
              <Button
                variant="outline"
                disabled={step === 0}
                onClick={() => setStep(step - 1)}
              >
                <ArrowLeft className="size-4" /> Zpět
              </Button>
              <Button
                disabled={step === callSteps.length - 1}
                onClick={() => setStep(step + 1)}
              >
                Další krok <ArrowRight className="size-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Checklist({
  items,
  checks,
  onToggle,
}: {
  items: readonly (readonly [string, string])[];
  checks: Record<string, boolean>;
  onToggle: (id: string, checked: boolean) => void;
}) {
  return (
    <div className="divide-y">
      {items.map(([id, text]) => (
        <label
          key={id}
          className="flex cursor-pointer items-start gap-3 py-3 text-sm"
        >
          <Checkbox
            className="mt-0.5"
            checked={!!checks[id]}
            onCheckedChange={(checked) => onToggle(id, checked === true)}
          />
          {text}
        </label>
      ))}
    </div>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}

function CallNumber({
  label,
  value,
  onChange,
  suffix = "Kč",
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
}) {
  const id = `call-${label.toLowerCase().replace(/\W+/g, "-")}`;
  return (
    <Field label={label} htmlFor={id}>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="text"
          inputMode="numeric"
          value={fmt(value)}
          onChange={(event) =>
            onChange(Number(event.target.value.replace(/\D/g, "")) || 0)
          }
          className="text-right tabular-nums"
        />
        <span className="w-16 shrink-0 text-xs text-muted-foreground">
          {suffix}
        </span>
      </div>
    </Field>
  );
}

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-warning-foreground">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

function Definition({
  term,
  children,
}: {
  term: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg bg-secondary p-3 text-sm">
      <b className="mb-1 block">{term}</b>
      <span className="text-muted-foreground">{children}</span>
    </div>
  );
}

function ScriptLine({
  number,
  title,
  text,
  accent = false,
}: {
  number: number;
  title: string;
  text: string;
  accent?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex gap-3 rounded-lg p-3 text-sm",
        accent ? "bg-accent" : "bg-secondary",
      )}
    >
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
        {number}
      </span>
      <div>
        <b>{title}:</b> {text}
      </div>
    </div>
  );
}
