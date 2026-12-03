import {
  fmt,
  sicknessBreakdown,
  disabilityPension,
  type ClientInputs,
  type RiskRow,
} from "./insurance-calc";

export interface MeetingRecord {
  currentStep: number;
  checks: Record<string, boolean>;
  mandatoryPhrasing: string;
  motivation: string;
  existingContracts: string;
  objections: string[];
  rejectedCoverage: string;
  recommendation: string;
  outcome: string;
  nextStep: string;
}

export const defaultMeetingRecord: MeetingRecord = {
  currentStep: 0,
  checks: {},
  mandatoryPhrasing:
    "„Dobrý den, [jméno klienta], tady [vaše jméno] z RIXO.cz. Jednám za společnost RIXO a.s., samostatného pojišťovacího zprostředkovatele zapsaného v registru ČNB. [VLOŽIT z wiki: přesná věta o vašem postavení a registraci] Volám kvůli porovnání rizikového pojištění, které jste si dnes udělal(a) na RIXO.cz. Máte teď pět minut? [VLOŽIT z wiki: formulace o nahrávání hovoru a zpracování osobních údajů]“",
  motivation: "",
  existingContracts: "",
  objections: [],
  rejectedCoverage: "",
  recommendation: "",
  outcome: "",
  nextStep: "",
};

export const callSteps = [
  "Otevření",
  "Potřeby",
  "Zdraví a doby",
  "Krytí",
  "Námitky",
  "Před sjednáním",
  "Poznámka",
] as const;

export const qaCheckIds = [
  "q1",
  "q2",
  "q3",
  "q4",
  "q5",
  "q6",
  "q7",
  "q8",
] as const;

export interface ObjectionScript {
  title: string;
  acknowledgement: string;
  reframe: string;
  question: string;
  qa: string;
}

export const objectionScripts: ObjectionScript[] = [
  {
    title: "Je to drahé",
    acknowledgement: "Rozumím, nikdo nechce platit zbytečně.",
    reframe:
      "Nejprve oddělme krytí, bez kterého by výpadek příjmu ohrozil bydlení a rodinu. Cenu snížíme úpravou doplňků, ne automatickým vynecháním invalidity.",
    question: "Které riziko by vás při výpadku příjmu zasáhlo nejvíc?",
    qa: "Cenu ověřit v RIXO. Neslibovat úsporu předem; každé ubrání zapsat i s důsledkem.",
  },
  {
    title: "Rozmyslím si to",
    acknowledgement: "Rozumím, je to rozhodnutí na roky.",
    reframe:
      "Pojďme si ujasnit, co přesně potřebujete zvážit, a domluvit konkrétní další kontakt. Čekací doby začínají až sjednáním.",
    question:
      "Co přesně chcete ještě zvážit, abych vám k tomu poslal podklady?",
    qa: "Žádný tlak ani falešná naléhavost. Odeslat záznam jednání a potvrdit další krok.",
  },
  {
    title: "Už mám pojistku v bance",
    acknowledgement: "Skvělé, že už něco máte.",
    reframe:
      "Bankovní pojistka často řeší splátku a smrt. Porovnejme, jak kryje invaliditu a pracovní neschopnost.",
    question: "Víte, jaká je tam pojistná částka a pro které události?",
    qa: "Starou smlouvu nerušit před plným přijetím nové. U IŽP/KŽP upozornit na odkupné a možné dodanění odpočtů.",
  },
  {
    title: "Pošlete mi to do mailu",
    acknowledgement: "Rád, pošlu.",
    reframe:
      "Připravím záznam s čísly i vysvětlením, abyste se k němu mohl kdykoliv vrátit.",
    question:
      "Kdy si ho spolu projdeme, aby bylo jasné, co jednotlivé částky řeší?",
    qa: "Záznam jednání a předsmluvní informace předat před sjednáním.",
  },
  {
    title: "Stát se o mě postará",
    acknowledgement: "Máte pravdu, stát něco vyplácí.",
    reframe:
      "Spočítejme si konkrétní rozdíl mezi odhadovanou dávkou a vaším příjmem. Splátky a nutné výdaje mezitím běží dál.",
    question: "Jak byste při takovém příjmu platil hypotéku a běžné výdaje?",
    qa: "Nestrašit a neslibovat výši dávek; výsledek označit jako odhad a ověřit u ČSSZ.",
  },
];

export function isMeetingRecord(value: unknown): value is MeetingRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record["currentStep"] === "number" &&
    !!record["checks"] &&
    typeof record["checks"] === "object" &&
    !Array.isArray(record["checks"]) &&
    Object.values(record["checks"] as Record<string, unknown>).every(
      (item) => typeof item === "boolean",
    ) &&
    typeof record["mandatoryPhrasing"] === "string" &&
    typeof record["motivation"] === "string" &&
    typeof record["existingContracts"] === "string" &&
    Array.isArray(record["objections"]) &&
    record["objections"].every((item) => typeof item === "string") &&
    typeof record["rejectedCoverage"] === "string" &&
    typeof record["recommendation"] === "string" &&
    typeof record["outcome"] === "string" &&
    typeof record["nextStep"] === "string"
  );
}

interface MeetingTextOptions {
  clientName: string;
  inputs: ClientInputs;
  rows: RiskRow[];
  amountFor: (row: RiskRow) => number;
  meeting: MeetingRecord;
}

export function buildMeetingText({
  clientName,
  inputs,
  rows,
  amountFor,
  meeting,
}: MeetingTextOptions) {
  const pension = disabilityPension(inputs);
  const sick = sicknessBreakdown(inputs, 30);
  const qaDone = qaCheckIds.filter((id) => meeting.checks[id]).length;
  return [
    `ZÁZNAM Z JEDNÁNÍ | ${new Date().toLocaleDateString("cs-CZ")} | Klient / ID leadu: ${clientName || "—"}`,
    "",
    "POTŘEBY KLIENTA",
    `Profil: ${inputs.age} let, čistý příjem ${fmt(inputs.netIncome)} Kč/měs., hrubý příjem ${fmt(inputs.grossIncome)} Kč/měs., výdaje ${fmt(inputs.expenses)} Kč/měs., rezerva ${fmt(inputs.reserve)} Kč.`,
    `Úvěry: ${fmt(inputs.debt)} Kč, splátka ${fmt(inputs.debtPayment)} Kč/měs. Rozpočet na pojištění: ${fmt(inputs.monthlyBudget)} Kč/měs.`,
    `Motiv vlastními slovy: ${meeting.motivation || "—"}`,
    `Stávající smlouvy a jejich krytí: ${meeting.existingContracts || "—"}`,
    "",
    "DOPORUČENÍ A ODŮVODNĚNÍ",
    ...rows
      .filter((row) => amountFor(row) > 0)
      .map(
        (row) =>
          `• ${row.name}: ${fmt(amountFor(row))} ${row.unit} (${row.sumType.toLowerCase()}) – ${row.reason}`,
      ),
    `Vlastní doporučení poradce: ${meeting.recommendation || "—"}`,
    `Krytí odmítnuté klientem / poznámka k úpravě: ${meeting.rejectedCoverage || "—"}`,
    "",
    "PŘEDPOKLADY ODHADU",
    `Parametry roku ${inputs.parameterYear}. Invalidní důchod III. stupně cca ${fmt(pension.d3)} Kč/měs.; hrubý příjem ${fmt(inputs.grossIncome)} Kč, ${inputs.insuranceYears} let pojištění a zjednodušená dopočtená doba do 65 let (${pension.totalYears} let celkem).`,
    `Nemocenská 15.–30. den cca ${fmt(sick.monthlyBenefit)} Kč/měs. Skutečnou výši a nárok určuje ČSSZ.`,
    "Cena konkrétní nabídky se ověřuje v RIXO; tato aplikace pojistné sama nepočítá.",
    "",
    `Projednané námitky: ${meeting.objections.join(", ") || "žádné"}`,
    `QA kontrola před sjednáním: ${qaDone}/${qaCheckIds.length} splněno`,
    `Výsledek: ${meeting.outcome || "—"}`,
    `Další krok a termín: ${meeting.nextStep || "—"}`,
  ].join("\n");
}
