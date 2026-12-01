import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, Check, ClipboardCopy, Info, Minus, Plus, Printer, RotateCcw, Save, ShieldCheck, Trash2, UserRound, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { NumberField } from "./NumberField";
import {
  calculate, checklist, defaultInputs, disabilityPension, fmt, hasDependents, resilienceScore, sicknessBenefit,
  type ClientInputs, type IncomeType, type Marital, type Priority, type RiskKey, type RiskRow, type Sport,
} from "@/lib/insurance-calc";
import { loadClients, saveClients, type ClientCard } from "@/lib/client-store";
import { cn } from "@/lib/utils";

const incomeTypes: [IncomeType, string][] = [["employee", "Zaměstnanec"], ["osvc_flat", "OSVČ (paušál)"], ["osvc_real", "OSVČ (skut. náklady)"], ["owner", "Majitel firmy"]];
const maritals: [Marital, string][] = [["single", "Svobodný/á"], ["relationship", "Vztah"], ["married", "Manželství"]];
const sportsList: [Sport, string][] = [["none", "Žádné"], ["recreational", "Rekreační sport"], ["active", "Aktivní / registrovaný"], ["extreme", "Rizikové / adrenalinové"]];
const priorities: [Priority, string, string][] = [["max", "Maximální ochrana", "Velká rizika do důchodu"], ["balanced", "Vyvážený poměr", "Cena–výkon"], ["income", "Výpadek příjmu", "Důraz na PN a invaliditu"]];

function Segmented<T extends string>({ options, value, onChange }: { options: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(([v, l]) => (
        <button key={v} type="button" onClick={() => onChange(v)}
          className={cn("rounded-md border px-3 py-1.5 text-sm transition-colors", value === v ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-secondary")}>
          {l}
        </button>
      ))}
    </div>
  );
}

const prioClass: Record<string, string> = {
  "Kritická": "bg-destructive/10 text-destructive border-destructive/20",
  "Důležitá": "bg-primary/10 text-primary border-primary/20",
  "Doplňková": "bg-muted text-muted-foreground",
};

export function AdvisorApp() {
  const [inp, setInp] = useState<ClientInputs>(defaultInputs);
  const [overrides, setOverrides] = useState<Partial<Record<RiskKey, number>>>({});
  const [advisorMode, setAdvisorMode] = useState(true);
  const [clients, setClients] = useState<ClientCard[]>([]);
  const [current, setCurrent] = useState<{ id: string | null; name: string; contact: string; notes: string; nextMeeting: string }>({ id: null, name: "", contact: "", notes: "", nextMeeting: "" });
  const [search, setSearch] = useState("");

  useEffect(() => setClients(loadClients()), []);

  const set = <K extends keyof ClientInputs>(k: K, v: ClientInputs[K]) => setInp((p) => ({ ...p, [k]: v }));
  const rows = useMemo(() => calculate(inp), [inp]);
  const final = (r: RiskRow) => overrides[r.key] ?? r.amount;
  const checks = useMemo(() => checklist(inp), [inp]);
  const score = resilienceScore(inp);
  const pension = disabilityPension(inp.netIncome);
  const sick = sicknessBenefit(inp);

  const chartData = useMemo(() => {
    const d3 = rows.find((r) => r.key === "disability3")!;
    const pn = rows.find((r) => r.key === "pn")!;
    return [
      { name: "Invalidita III. st.", Příjem: inp.netIncome, Stát: Math.round(pension.d3), Pojištění: Math.round(final(d3) > 0 ? inp.netIncome - pension.d3 : 0) },
      { name: "Invalidita II. st.", Příjem: inp.netIncome, Stát: Math.round(pension.d2), Pojištění: Math.round(final(rows.find((r) => r.key === "disability2")!) > 0 ? inp.netIncome - pension.d2 : 0) },
      { name: "Pracovní neschopnost", Příjem: inp.netIncome, Stát: Math.round(sick), Pojištění: Math.round(final(pn) * 30) },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, overrides, inp]);

  const adjust = (r: RiskRow, dir: 1 | -1) => setOverrides((o) => ({ ...o, [r.key]: Math.max(0, final(r) + dir * r.step) }));

  const summaryText = () => {
    const lines = [
      `Dobrý den${current.name ? ` ${current.name}` : ""},`,
      "",
      "na základě naší schůzky posílám přehled doporučeného zajištění:",
      "",
      ...rows.filter((r) => final(r) > 0).map((r) => `• ${r.name}: ${fmt(final(r))} ${r.unit} (${r.sumType.toLowerCase()}, priorita ${r.priority.toLowerCase()}) – ${r.reason}`),
      "",
      `Vaše finanční rezerva pokryje cca ${(inp.reserve / Math.max(1, inp.expenses)).toFixed(1)} měsíce nutných výdajů.`,
      "Při invaliditě III. stupně by stát vyplácel odhadem " + fmt(pension.d3) + " Kč měsíčně – zbytek pokrývá navržené pojištění.",
      "",
      "Konkrétní nabídky pojišťoven vám připravím do příští schůzky.",
      "",
      "S pozdravem",
    ];
    return lines.join("\n");
  };

  const copySummary = async () => {
    await navigator.clipboard.writeText(summaryText());
    toast.success("Shrnutí zkopírováno do schránky");
  };

  const persist = (list: ClientCard[]) => { setClients(list); saveClients(list); };
  const saveClient = () => {
    if (!current.name.trim()) { toast.error("Zadejte jméno klienta"); return; }
    const id = current.id ?? crypto.randomUUID();
    const card: ClientCard = { id, name: current.name.trim(), contact: current.contact, notes: current.notes, nextMeeting: current.nextMeeting, inputs: inp, overrides, updatedAt: new Date().toISOString() };
    persist([card, ...clients.filter((c) => c.id !== id)]);
    setCurrent((c) => ({ ...c, id }));
    toast.success("Karta klienta uložena");
  };
  const openClient = (c: ClientCard) => {
    setInp({ ...defaultInputs, ...c.inputs }); setOverrides(c.overrides);
    setCurrent({ id: c.id, name: c.name, contact: c.contact, notes: c.notes, nextMeeting: c.nextMeeting });
  };
  const newClient = () => { setInp(defaultInputs); setOverrides({}); setCurrent({ id: null, name: "", contact: "", notes: "", nextMeeting: "" }); };

  const filtered = clients.filter((c) => c.name.toLowerCase().includes(search.toLowerCase()));
  const totalOverrides = Object.keys(overrides).length;

  return (
    <div className="min-h-screen bg-background">
      <header className="no-print sticky top-0 z-20 border-b bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-lg bg-success"><ShieldCheck className="size-5 text-success-foreground" /></div>
            <div>
              <div className="text-base font-extrabold leading-tight">Poradce Životko</div>
              <div className="text-xs opacity-75">Návrh životního pojištění na míru</div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg bg-primary-foreground/10 px-3 py-1.5 text-sm">
              <span className={cn(!advisorMode && "font-semibold")}>Schůzka</span>
              <Switch checked={advisorMode} onCheckedChange={setAdvisorMode} aria-label="Režim poradce" />
              <span className={cn(advisorMode && "font-semibold")}>Poradce</span>
            </div>
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="secondary" size="sm"><Users className="size-4" /> Klienti ({clients.length})</Button>
              </SheetTrigger>
              <SheetContent className="w-full overflow-y-auto sm:max-w-md">
                <SheetHeader><SheetTitle>Moje karty klientů</SheetTitle></SheetHeader>
                <div className="space-y-3 px-4 pb-6">
                  <Button className="w-full" variant="outline" onClick={newClient}><Plus className="size-4" /> Nový klient</Button>
                  <Input placeholder="Hledat podle jména…" value={search} onChange={(e) => setSearch(e.target.value)} />
                  {filtered.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Zatím žádné uložené karty.</p>}
                  {filtered.map((c) => {
                    const s = resilienceScore({ ...defaultInputs, ...c.inputs });
                    return (
                      <div key={c.id} className={cn("rounded-lg border p-3", current.id === c.id && "border-success bg-accent/40")}>
                        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                          <button type="button" className="min-w-0 text-left" onClick={() => openClient(c)}>
                            <div className="truncate font-semibold">{c.name}</div>
                            <div className="text-xs text-muted-foreground">{c.inputs.age} let · {fmt(c.inputs.netIncome)} Kč/měs. · odolnost {s}/100</div>
                            {c.nextMeeting && <div className="mt-1 text-xs text-accent-foreground">Další schůzka: {new Date(c.nextMeeting).toLocaleDateString("cs-CZ")}</div>}
                          </button>
                          <Button variant="ghost" size="icon" aria-label={`Smazat ${c.name}`} onClick={() => { persist(clients.filter((x) => x.id !== c.id)); if (current.id === c.id) newClient(); }}>
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                  <p className="pt-2 text-xs text-muted-foreground">Karty se ukládají jen v tomto prohlížeči.</p>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="no-print space-y-5">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-base"><UserRound className="size-4" /> Karta klienta</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5"><Label htmlFor="cname">Jméno</Label><Input id="cname" value={current.name} onChange={(e) => setCurrent({ ...current, name: e.target.value })} placeholder="Jan Novák" /></div>
                <div className="space-y-1.5"><Label htmlFor="ccontact">Kontakt</Label><Input id="ccontact" value={current.contact} onChange={(e) => setCurrent({ ...current, contact: e.target.value })} placeholder="e-mail / telefon" /></div>
              </div>
              <div className="space-y-1.5"><Label htmlFor="cmeet">Další schůzka</Label><Input id="cmeet" type="date" value={current.nextMeeting} onChange={(e) => setCurrent({ ...current, nextMeeting: e.target.value })} /></div>
              <div className="space-y-1.5"><Label htmlFor="cnotes">Poznámky</Label><Textarea id="cnotes" rows={2} value={current.notes} onChange={(e) => setCurrent({ ...current, notes: e.target.value })} placeholder="Zdravotní stav, přání, stávající smlouvy…" /></div>
              <Button onClick={saveClient} className="w-full bg-success text-success-foreground hover:bg-success/90"><Save className="size-4" /> {current.id ? "Uložit změny" : "Uložit kartu"}</Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base"><span className="text-success">A</span> · Základní profil</CardTitle></CardHeader>
            <CardContent className="space-y-5">
              <NumberField label="Věk" value={inp.age} onChange={(v) => set("age", Math.min(65, Math.max(18, v)))} min={18} max={65} step={1} suffix="let" />
              <div className="space-y-2"><Label>Typ příjmu</Label><Segmented options={incomeTypes} value={inp.incomeType} onChange={(v) => set("incomeType", v)} /></div>
              {inp.incomeType !== "employee" && (
                <label className="flex items-center gap-2 text-sm"><Switch checked={inp.osvcSicknessInsurance} onCheckedChange={(v) => set("osvcSicknessInsurance", v)} /> Platí dobrovolné nemocenské pojištění</label>
              )}
              <NumberField label="Čistý měsíční příjem" value={inp.netIncome} onChange={(v) => set("netIncome", v)} min={0} max={200000} step={1000} />
              <NumberField label="Nutné výdaje domácnosti / měs." value={inp.expenses} onChange={(v) => set("expenses", v)} min={0} max={150000} step={1000} />
              <NumberField label="Finanční rezerva" value={inp.reserve} onChange={(v) => set("reserve", v)} min={0} max={2000000} step={10000} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base"><span className="text-success">B</span> · Rodina a závazky</CardTitle></CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2"><Label>Rodinný stav</Label><Segmented options={maritals} value={inp.marital} onChange={(v) => set("marital", v)} /></div>
              <NumberField label="Nezaopatřené děti" value={inp.kids} onChange={(v) => set("kids", Math.min(5, v))} min={0} max={5} step={1} suffix="" />
              {inp.kids > 0 && <NumberField label="Věk nejmladšího dítěte" value={inp.youngestKidAge} onChange={(v) => set("youngestKidAge", Math.min(26, v))} min={0} max={26} step={1} suffix="let" />}
              <NumberField label="Hypotéka a úvěry celkem" value={inp.debt} onChange={(v) => set("debt", v)} min={0} max={15000000} step={50000} />
              {inp.debt > 0 && <>
                <NumberField label="Zbývající doba splácení" value={inp.debtYears} onChange={(v) => set("debtYears", Math.min(40, v))} min={0} max={40} step={1} suffix="let" />
                <NumberField label="Měsíční splátka úvěrů" value={inp.debtPayment} onChange={(v) => set("debtPayment", v)} min={0} max={100000} step={500} />
              </>}
              <div className="space-y-2">
                <Label>Koníčky a sporty</Label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {sportsList.map(([v, l]) => (
                    <label key={v} className="flex items-center gap-2 text-sm">
                      <Checkbox checked={inp.sports.includes(v)} onCheckedChange={(c) => {
                        if (v === "none") set("sports", c ? ["none"] : []);
                        else set("sports", c ? [...inp.sports.filter((s) => s !== "none" && s !== v), v] : inp.sports.filter((s) => s !== v));
                      }} />{l}
                    </label>
                  ))}
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm"><Switch checked={inp.smoker} onCheckedChange={(v) => set("smoker", v)} /> Kuřák</label>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base"><span className="text-success">C</span> · Stávající zajištění a priority</CardTitle></CardHeader>
            <CardContent className="space-y-5">
              <NumberField label="Investice a majetek k likvidaci" value={inp.assets} onChange={(v) => set("assets", v)} min={0} max={5000000} step={10000} />
              <div className="grid gap-2 sm:grid-cols-3">
                {priorities.map(([v, l, d]) => (
                  <button key={v} type="button" onClick={() => set("priority", v)}
                    className={cn("rounded-lg border p-3 text-left transition-colors", inp.priority === v ? "border-success bg-accent" : "hover:bg-secondary")}>
                    <div className="text-sm font-semibold">{l}</div><div className="text-xs text-muted-foreground">{d}</div>
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm"><Switch checked={inp.wantsPainComp} onCheckedChange={(v) => set("wantsPainComp", v)} /> Klient chce „bolestné“ (DOÚ, hospitalizace)</label>
            </CardContent>
          </Card>
        </div>

        <div className="print-full space-y-5 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
          <div className="hidden print:block">
            <h1 className="text-2xl font-bold">Návrh životního pojištění{current.name && ` – ${current.name}`}</h1>
            <p className="text-sm text-muted-foreground">{new Date().toLocaleDateString("cs-CZ")}</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Finanční odolnost" value={`${score}/100`} tone={score >= 60 ? "good" : score >= 35 ? "mid" : "bad"} hint={score >= 60 ? "Dobrá" : score >= 35 ? "Průměrná" : "Zranitelná"} />
            <Stat label="Rezerva vydrží" value={`${(inp.reserve / Math.max(1, inp.expenses)).toFixed(1)} měs.`} tone={inp.reserve >= 3 * inp.expenses ? "good" : "bad"} hint="cíl 3–6 měsíců" />
            <Stat label="Volné cash-flow" value={`${fmt(inp.netIncome - inp.expenses - inp.debtPayment)} Kč`} tone={inp.netIncome - inp.expenses - inp.debtPayment > 0 ? "good" : "bad"} hint="na pojistné a spoření" />
          </div>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
              <CardTitle className="text-base">Doporučené pojistné částky</CardTitle>
              {totalOverrides > 0 && <Button size="sm" variant="ghost" className="no-print" onClick={() => setOverrides({})}><RotateCcw className="size-4" /> Vrátit doporučení</Button>}
            </CardHeader>
            <CardContent className="space-y-2">
              {rows.map((r) => {
                const v = final(r);
                const changed = overrides[r.key] !== undefined && overrides[r.key] !== r.amount;
                return (
                  <div key={r.key} className={cn("rounded-lg border p-3", v === 0 && "opacity-60")}>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold">{r.name}</span>
                          <Badge variant="outline" className={prioClass[r.priority]}>{r.priority}</Badge>
                          <Badge variant="outline" className="font-normal">{r.sumType}</Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">{r.reason}</p>
                        {advisorMode && <p className="no-print mt-1 font-mono text-[11px] text-accent-foreground">ƒ {r.method}</p>}
                        {advisorMode && r.altConstant !== undefined && r.altConstant > 0 && <p className="no-print mt-0.5 text-[11px] text-muted-foreground">Alternativa konstantní částka: {fmt(r.altConstant)} Kč</p>}
                        {changed && <p className="mt-0.5 text-[11px] text-warning-foreground">Upraveno (doporučeno {fmt(r.amount)} {r.unit})</p>}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button variant="outline" size="icon" className="no-print size-7" aria-label={`Snížit ${r.name}`} onClick={() => adjust(r, -1)}><Minus className="size-3" /></Button>
                        <div className="text-right">
                          <Input aria-label={`Částka ${r.name}`} className="no-print h-8 w-28 text-right font-semibold tabular-nums" type="number" value={v}
                            onChange={(e) => setOverrides((o) => ({ ...o, [r.key]: Math.max(0, Number(e.target.value) || 0) }))} />
                          <span className="hidden font-semibold print:inline">{fmt(v)}</span>
                          <div className="text-[10px] text-muted-foreground">{r.unit}</div>
                        </div>
                        <Button variant="outline" size="icon" className="no-print size-7" aria-label={`Zvýšit ${r.name}`} onClick={() => adjust(r, 1)}><Plus className="size-3" /></Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-1"><CardTitle className="text-base">Co se stane s příjmem (Kč/měs.)</CardTitle></CardHeader>
            <CardContent>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ left: 0, right: 8, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} />
                    <Tooltip formatter={(v: number) => `${fmt(v)} Kč`} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Příjem" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Stát" stackId="s" fill="var(--chart-2)" />
                    <Bar dataKey="Pojištění" stackId="s" fill="var(--chart-3)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {!advisorMode && (
                <p className="mt-2 text-sm text-muted-foreground">
                  Při vážné invaliditě by vám stát posílal jen asi <b>{fmt(pension.d3)} Kč</b> měsíčně. Pojištění dorovná rozdíl, abyste udrželi
                  {hasDependents(inp) ? " životní úroveň rodiny" : " svou životní úroveň"}{inp.debt > 0 ? " a splátky hypotéky" : ""}.
                </p>
              )}
            </CardContent>
          </Card>

          {advisorMode && (
            <Card className="no-print">
              <CardHeader className="pb-3"><CardTitle className="text-base">Checklist poradce</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {checks.map((c, idx) => (
                  <div key={idx} className={cn("flex gap-2 rounded-md p-2 text-sm", c.level === "warn" ? "bg-warning/15" : "bg-secondary")}>
                    {c.level === "warn" ? <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning-foreground" /> : <Info className="mt-0.5 size-4 shrink-0 text-primary" />}
                    <span>{c.text}</span>
                  </div>
                ))}
                {current.notes && <div className="rounded-md border border-dashed p-2 text-sm"><b>Poznámky:</b> {current.notes}</div>}
              </CardContent>
            </Card>
          )}

          {!advisorMode && (
            <Card>
              <CardContent className="space-y-2 pt-6 text-sm">
                {["Nejdřív chráníme to, co by vás finančně zničilo – invaliditu a závažné nemoci.", "Drobné úrazy a krátké nemoci zvládne vaše rezerva, nemá smysl je draze pojišťovat.", "Částky klesají s hypotékou a blížícím se důchodem – platíte jen za to, co opravdu potřebujete."].map((t) => (
                  <div key={t} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" />{t}</div>
                ))}
              </CardContent>
            </Card>
          )}

          <div className="no-print grid gap-2 sm:grid-cols-2">
            <Button onClick={copySummary} className="bg-success text-success-foreground hover:bg-success/90"><ClipboardCopy className="size-4" /> Kopírovat shrnutí pro klienta</Button>
            <Button variant="outline" onClick={() => window.print()}><Printer className="size-4" /> Exportovat do PDF / Tisk</Button>
          </div>
          <p className="text-[11px] text-muted-foreground">Orientační výpočet. Státní invalidní důchod a nemocenská jsou zjednodušené odhady; konečné podmínky určuje pojišťovna.</p>
        </div>
      </main>
    </div>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint: string; tone: "good" | "mid" | "bad" }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={cn("text-xl font-extrabold tabular-nums", tone === "good" ? "text-success" : tone === "mid" ? "text-warning-foreground" : "text-destructive")}>{value}</div>
      <div className="text-[11px] text-muted-foreground">{hint}</div>
    </div>
  );
}
