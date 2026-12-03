export type IncomeType = "employee" | "osvc_flat" | "osvc_real" | "owner";
export type Marital = "single" | "relationship" | "married";
export type Sport = "none" | "recreational" | "active" | "extreme";
export type Priority = "max" | "balanced" | "income";
export type ParameterYear = 2026 | 2027;
export type Methodology = "standard" | "rixo";

export interface ClientInputs {
  age: number;
  incomeType: IncomeType;
  netIncome: number;
  grossIncome: number;
  insuranceYears: number;
  expenses: number;
  reserve: number;
  marital: Marital;
  kids: number;
  youngestKidAge: number;
  debt: number;
  debtYears: number;
  debtPayment: number;
  sports: Sport[];
  smoker: boolean;
  assets: number;
  priority: Priority;
  osvcSicknessInsurance: boolean;
  osvcSicknessBase: number;
  wantsPainComp: boolean;
  parameterYear: ParameterYear;
  methodology: Methodology;
  monthlyBudget: number;
}

export const defaultInputs: ClientInputs = {
  age: 35,
  incomeType: "employee",
  netIncome: 45000,
  grossIncome: 58000,
  insuranceYears: 12,
  expenses: 30000,
  reserve: 80000,
  marital: "married",
  kids: 1,
  youngestKidAge: 4,
  debt: 3500000,
  debtYears: 25,
  debtPayment: 16000,
  sports: ["recreational"],
  smoker: false,
  assets: 100000,
  priority: "balanced",
  osvcSicknessInsurance: false,
  osvcSicknessBase: 10000,
  wantsPainComp: false,
  parameterYear: 2026,
  methodology: "standard",
  monthlyBudget: 1500,
};

export type RiskKey =
  | "death"
  | "deathDebt"
  | "disability3"
  | "disability2"
  | "disability1"
  | "ci"
  | "tnu"
  | "pn"
  | "dou"
  | "hosp";
export type RiskPriority = "Kritická" | "Důležitá" | "Doplňková";

export interface RiskRow {
  key: RiskKey;
  name: string;
  amount: number;
  unit: "Kč" | "Kč/den";
  sumType: "Konstantní" | "Klesající";
  priority: RiskPriority;
  reason: string;
  method: string;
  step: number;
  altConstant?: number;
}

export interface YearParameters {
  year: ParameterYear;
  pensionBase: number;
  pensionFirstLimit: number;
  pensionSecondLimit: number;
  pensionFirstRate: number;
  pensionYearRate: number;
  sicknessLimits: [number, number, number];
}

export const yearParameters: Record<ParameterYear, YearParameters> = {
  2026: {
    year: 2026,
    pensionBase: 4900,
    pensionFirstLimit: 21546,
    pensionSecondLimit: 195868,
    pensionFirstRate: 0.99,
    pensionYearRate: 0.01495,
    sicknessLimits: [1633, 2449, 4897],
  },
  2027: {
    year: 2027,
    pensionBase: 5170,
    pensionFirstLimit: 22732,
    pensionSecondLimit: 206652,
    pensionFirstRate: 0.98,
    pensionYearRate: 0.0149,
    sicknessLimits: [1723, 2584, 5167],
  },
};

const round = (v: number, step: number) =>
  Math.max(0, Math.round(v / step) * step);
const roundUp = (v: number, step: number) =>
  Math.max(0, Math.ceil(v / step) * step);
export const fmt = (v: number) =>
  new Intl.NumberFormat("cs-CZ").format(Math.round(v));

export function isOsvc(t: IncomeType) {
  return t === "osvc_flat" || t === "osvc_real" || t === "owner";
}

export function hasDependents(i: ClientInputs) {
  return i.kids > 0 || i.marital !== "single";
}

/** Orientační invalidní důchod: redukovaný hrubý základ a doba včetně dopočtené do 65 let. */
export function disabilityPension(i: ClientInputs) {
  const p = yearParameters[i.parameterYear];
  const gross = Math.max(0, i.grossIncome);
  const calculationBase =
    Math.min(gross, p.pensionFirstLimit) * p.pensionFirstRate +
    Math.max(0, Math.min(gross, p.pensionSecondLimit) - p.pensionFirstLimit) *
      0.26;
  const totalYears = Math.max(0, i.insuranceYears) + Math.max(0, 65 - i.age);
  const percentage3 = Math.max(
    p.pensionBase,
    calculationBase * totalYears * p.pensionYearRate,
  );
  return {
    d3: Math.round(p.pensionBase + percentage3),
    d2: Math.round(
      p.pensionBase + Math.max(p.pensionBase / 2, percentage3 / 2),
    ),
    d1: Math.round(
      p.pensionBase + Math.max(p.pensionBase / 3, percentage3 / 3),
    ),
    calculationBase: Math.round(calculationBase),
    totalYears,
  };
}

export interface SicknessBreakdown {
  dailyBase: number;
  reducedDailyBase: number;
  dailyBenefit: number;
  monthlyBenefit: number;
  rate: number;
}

/** Nemocenská od 15. dne: redukce DVZ 90/60/30 % a sazba 60/66/72 % podle délky PN. */
export function sicknessBreakdown(
  i: ClientInputs,
  day = 30,
): SicknessBreakdown {
  const insured =
    i.incomeType === "employee" ||
    (isOsvc(i.incomeType) && i.osvcSicknessInsurance);
  const monthlyBase =
    i.incomeType === "employee" ? i.grossIncome : i.osvcSicknessBase;
  const dailyBase = insured ? (Math.max(0, monthlyBase) * 12) / 365 : 0;
  const [first, second, third] = yearParameters[i.parameterYear].sicknessLimits;
  const reducedDailyBase =
    Math.min(dailyBase, first) * 0.9 +
    Math.max(0, Math.min(dailyBase, second) - first) * 0.6 +
    Math.max(0, Math.min(dailyBase, third) - second) * 0.3;
  const rate = day < 15 ? 0 : day <= 30 ? 0.6 : day <= 60 ? 0.66 : 0.72;
  const dailyBenefit = Math.round(reducedDailyBase * rate);
  return {
    dailyBase: Math.round(dailyBase * 100) / 100,
    reducedDailyBase: Math.round(reducedDailyBase * 100) / 100,
    dailyBenefit,
    monthlyBenefit: dailyBenefit * 30,
    rate,
  };
}

export function sicknessBenefit(i: ClientInputs, day = 30) {
  return sicknessBreakdown(i, day).monthlyBenefit;
}

export function disabilityHorizon(i: ClientInputs) {
  const toRetire = Math.max(0, 65 - i.age);
  if (i.priority === "max") return toRetire;
  const childYears = i.kids > 0 ? Math.max(0, 26 - i.youngestKidAge) : 0;
  return Math.min(toRetire, Math.max(i.debtYears, childYears, 10));
}

export function calculate(i: ClientInputs): RiskRow[] {
  const dep = hasDependents(i);
  const own = i.reserve + i.assets;
  const rows: RiskRow[] = [];
  const p = disabilityPension(i);

  // Smrt
  const deathMonths =
    i.priority === "max" ? 36 : i.priority === "balanced" ? 30 : 24;
  const rixoDeath = roundUp(24 * i.netIncome, 50000);
  const standardDeath = round(deathMonths * i.netIncome - i.reserve, 50000);
  const deathConst = dep
    ? i.methodology === "rixo"
      ? rixoDeath
      : standardDeath
    : 150000;
  rows.push({
    key: "death",
    name: "Smrt (zajištění rodiny)",
    amount: deathConst,
    unit: "Kč",
    sumType: "Konstantní",
    priority: dep ? "Kritická" : "Doplňková",
    step: 50000,
    reason: dep
      ? i.methodology === "rixo"
        ? "RIXO metodika: rodina kryje minimálně 2 roční příjmy; úvěr je v samostatné klesající částce."
        : `Pokryje ${deathMonths} měsíců příjmu pro rodinu, sníženo o rezervu.`
      : "Bez závislých osob – stačí krytí nákladů na pohřeb.",
    method: dep
      ? i.methodology === "rixo"
        ? `24 × ${fmt(i.netIncome)} + samostatně úvěr`
        : `${deathMonths} × ${fmt(i.netIncome)} − rezerva ${fmt(i.reserve)}`
      : "Pevně 100–200 tis. Kč (pohřeb)",
  });
  if (i.debt > 0) {
    rows.push({
      key: "deathDebt",
      name: "Smrt (krytí úvěru)",
      amount: round(i.debt, 10000),
      unit: "Kč",
      sumType: "Klesající",
      priority: "Kritická",
      step: 50000,
      reason: `Splatí zbývající úvěr ${fmt(i.debt)} Kč, částka klesá s jistinou.`,
      method: `Výše úvěrů, klesá ${i.debtYears} let`,
    });
  }

  // Invalidita
  const H = disabilityHorizon(i);
  const dis = (pension: number) =>
    round((i.netIncome - pension) * 12 * H - own, 50000);
  const d3 = dis(p.d3);
  const d2 = round(d3 * 0.5, 50000); // praxe: II. st. jako 50 % z III. st.
  const d1 = round(dis(p.d1) * 0.3, 50000);
  const pensionMethod = `hrubý příjem ${fmt(i.grossIncome)}, ${i.insuranceYears} let + dopočtená doba do 65 = ${p.totalYears} let, parametry ${i.parameterYear}`;
  rows.push({
    key: "disability3",
    name: "Invalidita III. stupně",
    amount: d3,
    unit: "Kč",
    sumType: "Klesající",
    altConstant: round(d3 * 0.6, 50000),
    priority: "Kritická",
    step: 100000,
    reason: `Odhad státního důchodu ${fmt(p.d3)} Kč/měs.; chybí ${fmt(Math.max(0, i.netIncome - p.d3))} Kč/měs. po dobu ${H} let.`,
    method: `(${fmt(i.netIncome)} − ${fmt(p.d3)}) × 12 × ${H} let − rezervy a majetek ${fmt(own)}; ${pensionMethod}`,
  });
  rows.push({
    key: "disability2",
    name: "Invalidita II. stupně",
    amount: d2,
    unit: "Kč",
    sumType: "Klesající",
    altConstant: round(d2 * 0.6, 50000),
    priority: "Kritická",
    step: 100000,
    reason: `Odhad státního důchodu ${fmt(p.d2)} Kč/měs. Pojistná částka se sjednává jako 50 % z III. stupně.`,
    method: `50 % z částky III. st.; ${pensionMethod}`,
  });
  rows.push({
    key: "disability1",
    name: "Invalidita I. stupně",
    amount: d1,
    unit: "Kč",
    sumType: "Klesající",
    priority: "Důležitá",
    step: 50000,
    reason: `Odhad státního důchodu ${fmt(p.d1)} Kč/měs. Klient obvykle může pracovat se sníženým výkonem.`,
    method: `30 % z (${fmt(i.netIncome)} − ${fmt(p.d1)}) × 12 × ${H} − ${fmt(own)}`,
  });

  // ZO
  const ciMonths =
    i.priority === "max" ? 24 : i.priority === "balanced" ? 18 : 12;
  rows.push({
    key: "ci",
    name: "Závažná onemocnění",
    amount: Math.max(500000, round(ciMonths * i.netIncome, 50000)),
    unit: "Kč",
    sumType: "Konstantní",
    priority: "Důležitá",
    step: 50000,
    reason:
      "Nadstandardní léčba a výpadek příjmu během léčby (rakovina, infarkt, mrtvice).",
    method: `max(500 000; ${ciMonths} × ${fmt(i.netIncome)})`,
  });

  // TNU
  const tnu =
    i.netIncome > 50000 ? (i.priority === "max" ? 2000000 : 1500000) : 1000000;
  rows.push({
    key: "tnu",
    name: "Trvalé následky úrazu",
    amount: tnu,
    unit: "Kč",
    sumType: "Konstantní",
    priority: "Důležitá",
    step: 100000,
    reason:
      "Progresivní plnění (např. až 10×) od 0,5 % nebo 10 % poškození – úpravy bydlení, rehabilitace.",
    method:
      i.netIncome > 50000
        ? "Příjem nad 50 tis. → 1,5–2 mil. Kč"
        : "Základ 1 mil. Kč",
  });

  // PN
  const sick = sicknessBreakdown(i, 30);
  let pnDaily: number, pnFrom: number, pnReason: string, pnMethod: string;
  if (i.incomeType === "employee") {
    pnDaily = round((i.netIncome - sick.monthlyBenefit) / 30, 10);
    pnFrom = i.reserve >= 2 * i.expenses ? 60 : 29;
    pnReason = `Nemocenská od 15. dne cca ${fmt(sick.monthlyBenefit)} Kč/měs. (15.–30. den), chybí ${fmt(Math.max(0, i.netIncome - sick.monthlyBenefit))} Kč/měs. Plnění od ${pnFrom}. dne.`;
    pnMethod = `(čistý příjem − ${fmt(sick.monthlyBenefit)}) / 30; DVZ ${fmt(sick.dailyBase)}, redukovaný ${fmt(sick.reducedDailyBase)}, dávka ${fmt(sick.dailyBenefit)}/den`;
  } else {
    pnDaily = round((i.expenses - sick.monthlyBenefit) / 30, 10);
    pnFrom = i.reserve >= 2 * i.expenses ? 29 : 15;
    pnReason = `${i.osvcSicknessInsurance ? `Nemocenská OSVČ cca ${fmt(sick.monthlyBenefit)} Kč/měs.` : "OSVČ bez dobrovolného nemocenského pojištění – státní nemocenská 0 Kč"}. Denní dávka kryje nutné výdaje, od ${pnFrom}. dne.`;
    pnMethod = `(nutné výdaje ${fmt(i.expenses)} − nemocenská ${fmt(sick.monthlyBenefit)}) / 30`;
  }
  rows.push({
    key: "pn",
    name: `Pracovní neschopnost (od ${pnFrom}. dne)`,
    amount: pnDaily,
    unit: "Kč/den",
    sumType: "Konstantní",
    priority:
      isOsvc(i.incomeType) && i.priority === "income" ? "Kritická" : "Důležitá",
    step: 50,
    reason: pnReason,
    method: pnMethod,
  });

  const lowReserve = i.reserve < i.expenses;
  const optional = i.wantsPainComp || lowReserve;
  rows.push({
    key: "dou",
    name: "Denní odškodné za úraz",
    amount: optional ? 400 : 0,
    unit: "Kč/den",
    sumType: "Konstantní",
    priority: "Doplňková",
    step: 50,
    reason: optional
      ? i.wantsPainComp
        ? "Klient si přeje „bolestné“."
        : "Nízká krátkodobá rezerva."
      : "Nedoporučeno – klient má rezervu, raději posílit velká rizika.",
    method: "Volitelné, dle přání klienta",
  });
  rows.push({
    key: "hosp",
    name: "Hospitalizace",
    amount: optional ? 500 : 0,
    unit: "Kč/den",
    sumType: "Konstantní",
    priority: "Doplňková",
    step: 100,
    reason: optional
      ? "Doplňkový příjem při pobytu v nemocnici."
      : "Nedoporučeno – nízký přínos vůči ceně.",
    method: "Volitelné, dle přání klienta",
  });

  return rows;
}

/** Pořadí úspor při cenové námitce; nikdy nepočítá cenu konkrétní nabídky. */
export function budgetCuts(rows: RiskRow[]): string[] {
  const active = (key: RiskKey) =>
    (rows.find((row) => row.key === key)?.amount ?? 0) > 0;
  const cuts: string[] = [];
  if (active("dou") || active("hosp"))
    cuts.push(
      "1. Nejdřív vyřadit DOÚ a hospitalizaci; krátkodobé výdaje pokryje rezerva.",
    );
  if (active("disability1"))
    cuts.push(
      `${cuts.length + 1}. Snížit nebo vyřadit invaliditu I. stupně po vysvětlení menšího krytí.`,
    );
  if (active("ci"))
    cuts.push(
      `${cuts.length + 1}. Upravit částku závažných onemocnění, nikoliv bez záznamu o důsledcích.`,
    );
  if (active("tnu"))
    cuts.push(
      `${cuts.length + 1}. Upravit trvalé následky úrazu podle sportu, povolání a skutečné ceny.`,
    );
  cuts.push(
    `${cuts.length + 1}. Zvážit pozdější karenční dobu PN, pokud na ni klient má rezervu.`,
  );
  cuts.push(
    `${cuts.length + 1}. Invaliditu II./III. stupně a krytí úvěru neškrtat automaticky; každou změnu zdůvodnit a zapsat.`,
  );
  return cuts;
}

export interface CheckItem {
  level: "warn" | "info";
  text: string;
}

export function checklist(i: ClientInputs): CheckItem[] {
  const c: CheckItem[] = [];
  if (i.incomeType === "osvc_flat")
    c.push({
      level: "warn",
      text: "OSVČ na paušálu – ověřit akceptaci příjmu bez daňového přiznání (např. Kooperativa, Generali, NN).",
    });
  if (i.incomeType === "osvc_real")
    c.push({
      level: "info",
      text: "OSVČ (skutečné náklady) – doložit daňové přiznání, pojišťovny počítají se základem daně.",
    });
  if (i.incomeType === "owner")
    c.push({
      level: "info",
      text: "Majitel firmy – zvážit pojištění klíčové osoby / úhradu pojistného firmou.",
    });
  if (isOsvc(i.incomeType) && !i.osvcSicknessInsurance)
    c.push({
      level: "warn",
      text: "OSVČ neplatí dobrovolné nemocenské – státní nemocenská je v odhadu nulová.",
    });
  if (i.smoker)
    c.push({
      level: "warn",
      text: "Kuřák – zkontrolovat přirážky za kouření (rozdíl mezi pojišťovnami až 50 %).",
    });
  if (i.sports.includes("active"))
    c.push({
      level: "info",
      text: "Registrovaný sport – ověřit oceňovací tabulky sportů a výluky.",
    });
  if (i.sports.includes("extreme"))
    c.push({
      level: "warn",
      text: "Rizikový/adrenalinový sport – ověřit připojištění sportů, hrozí výluka nebo vysoká přirážka.",
    });
  if (i.debt > 0)
    c.push({
      level: "info",
      text: "Hypotéka – ověřit požadavky banky na vinkulaci pojistky a slevu na úroku.",
    });
  if (i.reserve < 3 * i.expenses)
    c.push({
      level: "warn",
      text: `Rezerva pokrývá jen ${(i.reserve / Math.max(1, i.expenses)).toFixed(1)} měsíce výdajů – doporučit budovat rezervu 3–6 měsíců.`,
    });
  if (i.age >= 50)
    c.push({
      level: "info",
      text: "Věk 50+ – počítat s lékařskou prohlídkou a vyšší cenou, zvážit kratší pojistnou dobu.",
    });
  if (i.debtPayment > i.netIncome * 0.45)
    c.push({
      level: "warn",
      text: "Splátky přes 45 % příjmu – vysoká zranitelnost při výpadku příjmu.",
    });
  if (i.netIncome - i.expenses - i.debtPayment < 0)
    c.push({
      level: "warn",
      text: "Výdaje a splátky převyšují příjem – ověřit rozpočet před návrhem pojistného.",
    });
  if (
    i.monthlyBudget > 0 &&
    i.netIncome - i.expenses - i.debtPayment < i.monthlyBudget
  )
    c.push({
      level: "warn",
      text: "Zadaný rozpočet na pojištění převyšuje volné cash-flow – projít pořadí úspor a skutečné nabídky RIXO.",
    });
  if (i.kids > 0)
    c.push({
      level: "info",
      text: "Děti – zvážit samostatné pojištění dětí (TNU, ZO) a zproštění od placení.",
    });
  c.push({
    level: "info",
    text: `Odhad dávek používá parametry ${i.parameterYear}; skutečnou výši a nárok vždy potvrzuje ČSSZ.`,
  });
  c.push({
    level: "info",
    text: "Zdravotní dotazník – ověřit diagnózy, léky a hospitalizace za posledních 5–10 let; podrobnosti do této aplikace nezapisovat.",
  });
  return c;
}

export interface ResilienceBreakdown {
  reserve: number;
  debt: number;
  assets: number;
  household: number;
  total: number;
}

/** Finanční odolnost 0–100: pomocný interní ukazatel, ne skóre RIXO ani ČSSZ. */
export function resilienceBreakdown(i: ClientInputs): ResilienceBreakdown {
  const months = i.reserve / Math.max(1, i.expenses);
  const reserve = Math.min(40, months * 8);
  const debt = Math.max(
    0,
    30 - (i.debtPayment / Math.max(1, i.netIncome)) * 60,
  );
  const assets = Math.min(20, (i.assets / Math.max(1, i.netIncome * 12)) * 20);
  const household = hasDependents(i) ? 0 : 10;
  return {
    reserve: Math.round(reserve),
    debt: Math.round(debt),
    assets: Math.round(assets),
    household,
    total: Math.round(
      Math.max(0, Math.min(100, reserve + debt + assets + household)),
    ),
  };
}

export function resilienceScore(i: ClientInputs) {
  return resilienceBreakdown(i).total;
}
