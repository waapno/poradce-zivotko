export type IncomeType = "employee" | "osvc_flat" | "osvc_real" | "owner";
export type Marital = "single" | "relationship" | "married";
export type Sport = "none" | "recreational" | "active" | "extreme";
export type Priority = "max" | "balanced" | "income";

export interface ClientInputs {
  age: number;
  incomeType: IncomeType;
  netIncome: number;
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
  wantsPainComp: boolean;
}

export const defaultInputs: ClientInputs = {
  age: 35,
  incomeType: "employee",
  netIncome: 45000,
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
  wantsPainComp: false,
};

export type RiskKey = "death" | "deathDebt" | "disability3" | "disability2" | "disability1" | "ci" | "tnu" | "pn" | "dou" | "hosp";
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

const round = (v: number, step: number) => Math.max(0, Math.round(v / step) * step);
export const fmt = (v: number) => new Intl.NumberFormat("cs-CZ").format(Math.round(v));

export function isOsvc(t: IncomeType) {
  return t === "osvc_flat" || t === "osvc_real" || t === "owner";
}

export function hasDependents(i: ClientInputs) {
  return i.kids > 0 || i.marital !== "single";
}

export function disabilityPension(net: number) {
  return { d3: net * 0.475, d2: net * 0.3, d1: net * 0.2 };
}

/** Nemocenská zaměstnance: ~60 % hrubé mzdy (hrubá odhadnuta z čisté), strop cca 45 000 Kč/měs. */
export function sicknessBenefit(i: ClientInputs) {
  if (i.incomeType === "employee") return Math.min((i.netIncome / 0.77) * 0.6, 45000);
  if (i.osvcSicknessInsurance) return Math.min(i.netIncome * 0.5, 20000);
  return 0;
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

  // Smrt
  const deathMonths = i.priority === "max" ? 36 : i.priority === "balanced" ? 30 : 24;
  const deathConst = dep ? round(deathMonths * i.netIncome - i.reserve, 50000) : 150000;
  rows.push({
    key: "death", name: "Smrt (zajištění rodiny)", amount: deathConst, unit: "Kč", sumType: "Konstantní",
    priority: dep ? "Kritická" : "Doplňková", step: 50000,
    reason: dep ? `Pokryje ${deathMonths} měsíců příjmu pro rodinu, sníženo o rezervu.` : "Bez závislých osob – stačí krytí nákladů na pohřeb.",
    method: dep ? `${deathMonths} × ${fmt(i.netIncome)} − rezerva ${fmt(i.reserve)}` : "Pevně 100–200 tis. Kč (pohřeb)",
  });
  if (i.debt > 0) {
    rows.push({
      key: "deathDebt", name: "Smrt (krytí úvěru)", amount: round(i.debt, 10000), unit: "Kč", sumType: "Klesající",
      priority: "Kritická", step: 50000,
      reason: `Splatí zbývající úvěr ${fmt(i.debt)} Kč, částka klesá s jistinou.`,
      method: `Výše úvěrů, klesá ${i.debtYears} let`,
    });
  }

  // Invalidita
  const p = disabilityPension(i.netIncome);
  const H = disabilityHorizon(i);
  const dis = (pension: number) => round((i.netIncome - pension) * 12 * H - own, 50000);
  const d3 = dis(p.d3);
  const d2 = round(d3 * 0.5, 50000); // praxe: II. st. jako 50 % z III. st.
  const d1 = round(dis(p.d1) * 0.3, 50000);
  rows.push({
    key: "disability3", name: "Invalidita III. stupně", amount: d3, unit: "Kč", sumType: "Klesající", altConstant: round(d3 * 0.6, 50000),
    priority: "Kritická", step: 100000,
    reason: `Stát vyplatí cca ${fmt(p.d3)} Kč/měs., chybí ${fmt(i.netIncome - p.d3)} Kč/měs. po dobu ${H} let.`,
    method: `(${fmt(i.netIncome)} − 47,5 %) × 12 × ${H} let − rezervy a majetek ${fmt(own)}`,
  });
  rows.push({
    key: "disability2", name: "Invalidita II. stupně", amount: d2, unit: "Kč", sumType: "Klesající", altConstant: round(d2 * 0.6, 50000),
    priority: "Kritická", step: 100000,
    reason: `Při částečné práci chybí cca ${fmt(i.netIncome - p.d2)} Kč/měs. (důchod ~30 %). Sjednává se jako 50 % z III. st.`,
    method: `50 % z částky III. st. (výpadek ${fmt(i.netIncome - p.d2)} Kč/měs.)`,
  });
  rows.push({
    key: "disability1", name: "Invalidita I. stupně", amount: d1, unit: "Kč", sumType: "Klesající",
    priority: "Důležitá", step: 50000,
    reason: "Klient obvykle může pracovat se sníženým výkonem – kryjeme cca 30 % výpadku.",
    method: `30 % z (${fmt(i.netIncome)} − 20 %) × 12 × ${H} − ${fmt(own)}`,
  });

  // ZO
  const ciMonths = i.priority === "max" ? 24 : i.priority === "balanced" ? 18 : 12;
  rows.push({
    key: "ci", name: "Závažná onemocnění", amount: Math.max(500000, round(ciMonths * i.netIncome, 50000)), unit: "Kč", sumType: "Konstantní",
    priority: "Důležitá", step: 50000,
    reason: "Nadstandardní léčba a výpadek příjmu během léčby (rakovina, infarkt, mrtvice).",
    method: `max(500 000; ${ciMonths} × ${fmt(i.netIncome)})`,
  });

  // TNU
  const tnu = i.netIncome > 50000 ? (i.priority === "max" ? 2000000 : 1500000) : 1000000;
  rows.push({
    key: "tnu", name: "Trvalé následky úrazu", amount: tnu, unit: "Kč", sumType: "Konstantní",
    priority: "Důležitá", step: 100000,
    reason: "Progresivní plnění (např. až 10×) od 0,5 % nebo 10 % poškození – úpravy bydlení, rehabilitace.",
    method: i.netIncome > 50000 ? "Příjem nad 50 tis. → 1,5–2 mil. Kč" : "Základ 1 mil. Kč",
  });

  // PN
  const sick = sicknessBenefit(i);
  let pnDaily: number, pnFrom: number, pnReason: string, pnMethod: string;
  if (i.incomeType === "employee") {
    pnDaily = round((i.netIncome - sick) / 30, 10);
    pnFrom = i.reserve >= 2 * i.expenses ? 60 : 29;
    pnReason = `Nemocenská cca ${fmt(sick)} Kč/měs., chybí ${fmt(i.netIncome - sick)} Kč/měs. Plnění od ${pnFrom}. dne${pnFrom === 60 ? " (rezerva na 2 měsíce → levnější)" : ""}.`;
    pnMethod = `(čistý příjem − nemocenská ~60 % hrubé) / 30`;
  } else {
    pnDaily = round((i.expenses - sick) / 30, 10);
    pnFrom = i.reserve >= 2 * i.expenses ? 29 : 15;
    pnReason = `${i.osvcSicknessInsurance ? "Nízká nemocenská OSVČ" : "OSVČ bez nemocenského pojištění"} – denní dávka kryje nutné výdaje. Od ${pnFrom}. dne.`;
    pnMethod = `(nutné výdaje ${fmt(i.expenses)} − nemocenská) / 30`;
  }
  rows.push({
    key: "pn", name: `Pracovní neschopnost (od ${pnFrom}. dne)`, amount: pnDaily, unit: "Kč/den", sumType: "Konstantní",
    priority: isOsvc(i.incomeType) && i.priority === "income" ? "Kritická" : "Důležitá", step: 50,
    reason: pnReason, method: pnMethod,
  });

  const lowReserve = i.reserve < i.expenses;
  const optional = i.wantsPainComp || lowReserve;
  rows.push({
    key: "dou", name: "Denní odškodné za úraz", amount: optional ? 400 : 0, unit: "Kč/den", sumType: "Konstantní",
    priority: "Doplňková", step: 50,
    reason: optional ? (i.wantsPainComp ? "Klient si přeje „bolestné“." : "Nízká krátkodobá rezerva.") : "Nedoporučeno – klient má rezervu, raději posílit velká rizika.",
    method: "Volitelné, dle přání klienta",
  });
  rows.push({
    key: "hosp", name: "Hospitalizace", amount: optional ? 500 : 0, unit: "Kč/den", sumType: "Konstantní",
    priority: "Doplňková", step: 100,
    reason: optional ? "Doplňkový příjem při pobytu v nemocnici." : "Nedoporučeno – nízký přínos vůči ceně.",
    method: "Volitelné, dle přání klienta",
  });
  return rows;
}

export interface CheckItem { level: "warn" | "info"; text: string }

export function checklist(i: ClientInputs): CheckItem[] {
  const c: CheckItem[] = [];
  if (i.incomeType === "osvc_flat") c.push({ level: "warn", text: "OSVČ na paušálu – ověřit akceptaci příjmu bez daňového přiznání (např. Kooperativa, Generali, NN)." });
  if (i.incomeType === "osvc_real") c.push({ level: "info", text: "OSVČ (skutečné náklady) – doložit daňové přiznání, pojišťovny počítají se základem daně." });
  if (i.incomeType === "owner") c.push({ level: "info", text: "Majitel firmy – zvážit pojištění klíčové osoby / úhradu pojistného firmou." });
  if (isOsvc(i.incomeType) && !i.osvcSicknessInsurance) c.push({ level: "warn", text: "OSVČ neplatí nemocenské – PN z pojištění je jediný zdroj příjmu při nemoci." });
  if (i.smoker) c.push({ level: "warn", text: "Kuřák – zkontrolovat přirážky za kouření (rozdíl mezi pojišťovnami až 50 %)." });
  if (i.sports.includes("active")) c.push({ level: "info", text: "Registrovaný sport – ověřit oceňovací tabulky sportů a výluky." });
  if (i.sports.includes("extreme")) c.push({ level: "warn", text: "Rizikový/adrenalinový sport – ověřit připojištění sportů, hrozí výluka nebo vysoká přirážka." });
  if (i.debt > 0) c.push({ level: "info", text: "Hypotéka – ověřit požadavky banky na vinkulaci pojistky a slevu na úroku." });
  if (i.reserve < 3 * i.expenses) c.push({ level: "warn", text: `Rezerva pokrývá jen ${(i.reserve / Math.max(1, i.expenses)).toFixed(1)} měsíce výdajů – doporučit budovat rezervu 3–6 měsíců.` });
  if (i.age >= 50) c.push({ level: "info", text: "Věk 50+ – počítat s lékařskou prohlídkou a vyšší cenou, zvážit kratší pojistnou dobu." });
  if (i.debtPayment > i.netIncome * 0.45) c.push({ level: "warn", text: "Splátky přes 45 % příjmu – vysoká zranitelnost při výpadku příjmu." });
  if (i.netIncome - i.expenses - i.debtPayment < 0) c.push({ level: "warn", text: "Výdaje a splátky převyšují příjem – ověřit rozpočet před návrhem pojistného." });
  if (i.kids > 0) c.push({ level: "info", text: "Děti – zvážit samostatné pojištění dětí (TNU, ZO) a zproštění od placení." });
  c.push({ level: "info", text: "Zdravotní dotazník – ověřit diagnózy, léky a hospitalizace za posledních 5–10 let." });
  return c;
}

/** Finanční odolnost 0–100: rezerva, zadlužení, závislé osoby. */
export function resilienceScore(i: ClientInputs) {
  const months = i.reserve / Math.max(1, i.expenses);
  let s = Math.min(40, months * 8);
  s += Math.max(0, 30 - (i.debtPayment / Math.max(1, i.netIncome)) * 60);
  s += Math.min(20, (i.assets / Math.max(1, i.netIncome * 12)) * 20);
  s += hasDependents(i) ? 0 : 10;
  return Math.round(Math.max(0, Math.min(100, s)));
}
