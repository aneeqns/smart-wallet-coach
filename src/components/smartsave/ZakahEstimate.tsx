import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { money2 } from "@/lib/smartsave/selectors";
import { amountsValid, assumptionsValid, emptyZakahInputs, estimateZakah, type ZakahInputs } from "@/lib/smartsave/zakah-estimate";

const AMOUNTS = [
  ["cash", "Cash (USD)", "Cash you own. Do not include your SmartSave virtual balance."],
  ["savings", "Savings (USD)", "Monetary savings you own; do not count cash already entered above."],
  ["other", "Other qualifying monetary assets (USD)", "Only include assets you have established are qualifying. Avoid double counting."],
  ["liabilities", "Deductible liabilities (USD)", "Only liabilities treated as deductible under the guidance you follow, not automatically your entire debt."],
] as const;
const STANDARDS: Record<string, string> = { gold: "Gold standard", silver: "Silver standard", scholar: "Scholar-advised threshold" };
const HAWL: Record<string, string> = { yes: "Yes, under the guidance I follow", no: "No", unsure: "Not sure" };
const COMPLEX: Record<string, string> = { no: "No, monetary assets only and treatment is clear", yes: "Yes", unsure: "Not sure" };

export function ZakahEstimate() {
  const [step, setStep] = useState(0);
  const [input, setInput] = useState<ZakahInputs>({ ...emptyZakahInputs });
  const [error, setError] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const change = (key: keyof ZakahInputs, value: string) => {
    setInput(prev => ({ ...prev, [key]: value })); setReviewed(false); setError("");
  };
  const go = (next: number) => { setStep(next); setError(""); heading.current?.focus(); };
  const result = estimateZakah(input);
  const titles = ["Before you begin", "Enter your amounts", "Set your assumptions", "Review every input", "Your educational estimate"];
  const row = (label: string, value: string, editStep: number) => <div key={label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border py-3">
    <div className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words text-sm font-semibold">{value}</dd></div>
    <Button type="button" variant="ghost" size="sm" aria-label={`Edit ${label}`} onClick={() => go(editStep)}>Edit</Button>
  </div>;

  return <section aria-labelledby="estimate-title" className="rounded-2xl border border-primary/30 bg-card p-5 shadow-soft sm:p-6">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 id="estimate-title" className="font-display text-xl font-bold">Educational zakah estimate</h2>
      <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">Zakah al-mal · not a ruling</span>
    </div>
    <p className="mb-5 text-sm text-muted-foreground">A guided monetary-wealth example, separate from your virtual balance and giving records. Inputs stay only on this open page; they are not saved or sent to a coach.</p>
    <ol aria-label="Estimate progress" className="mb-6 flex flex-wrap gap-2 text-xs">
      {["Scope", "Amounts", "Assumptions", "Review", "Estimate"].map((title, index) => <li key={title} aria-current={step === index ? "step" : undefined} className={`rounded-full px-3 py-2 ${step === index ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>{index + 1}. {title}</li>)}
    </ol>
    <h3 ref={heading} tabIndex={-1} className="mb-4 text-lg font-bold focus-visible:outline-2 focus-visible:outline-ring">{titles[step]}</h3>
    {step === 0 && <div className="space-y-4 text-sm leading-relaxed">
      <p>This simplified flow uses a <strong>2.5% lunar-year rate</strong> on net qualifying monetary wealth, when it meets your supplied nisab and the applicable hawl conditions are met. It is not a calculation for zakah al-fitr, crops or livestock.</p>
      <p>You choose a gold, silver or scholar-advised nisab and supply its USD value, source and valuation date. We do not fetch live prices or decide which standard applies to you.</p>
      <p>Jewellery, pensions, shares, business assets, receivables, changing balances and liability deductions can need different treatment. Personal-use essentials are generally excluded. Consult a qualified scholar about your assets, ownership and the rules you follow.</p>
      <p>Use fictional amounts to learn, or carefully reviewed values. No estimate here establishes an obligation, makes a donation or fulfils zakah.</p>
      <Button onClick={() => go(1)}>Start educational estimate</Button>
    </div>}
    {step === 1 && <form className="space-y-5" onSubmit={e => { e.preventDefault(); if (!amountsValid(input)) { setError("Enter every amount, including 0 where none applies. Use non-negative USD amounts with at most two decimal places, up to 10 billion."); return; } go(2); }}>
      <p className="text-sm text-muted-foreground">Enter each amount explicitly, using 0 where none applies. All values must use USD at a consistent valuation date.</p>
      <div className="grid gap-5 sm:grid-cols-2">{AMOUNTS.map(([key, label, hint]) => <div key={key}>
        <Label htmlFor={`estimate-${key}`}>{label}</Label>
        <Input id={`estimate-${key}`} className="mt-2" type="text" inputMode="decimal" required value={input[key]} aria-describedby={`hint-${key}`} onChange={e => change(key, e.target.value)} />
        <p id={`hint-${key}`} className="mt-2 text-xs leading-relaxed text-muted-foreground">{hint}</p>
      </div>)}</div>
      <p className="text-xs text-muted-foreground">If you are unsure what qualifies or is deductible, mark that uncertainty in the next step. The flow will direct you to a scholar rather than present an amount as due.</p>
      <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => go(0)}>Back to scope</Button><Button type="submit">Continue to assumptions</Button></div>
    </form>}
    {step === 2 && <form className="space-y-5" onSubmit={e => { e.preventDefault(); if (!assumptionsValid(input)) { setError("Complete all assumptions with a positive nisab, a source and a valid valuation date."); return; } go(3); }}>
      <div className="grid gap-5 sm:grid-cols-2">
        <div><Label htmlFor="estimate-standard">Nisab standard</Label><select id="estimate-standard" className="mt-2 w-full rounded-md border border-input bg-background p-2 text-sm" required value={input.standard} onChange={e => change("standard", e.target.value)}><option value="">Choose a standard</option>{Object.entries(STANDARDS).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></div>
        <div><Label htmlFor="estimate-nisab">Nisab threshold (USD)</Label><Input id="estimate-nisab" className="mt-2" type="text" inputMode="decimal" required value={input.nisab} onChange={e => change("nisab", e.target.value)} /></div>
        <div><Label htmlFor="estimate-source">Threshold source or example note</Label><Input id="estimate-source" className="mt-2" required maxLength={250} value={input.source} onChange={e => change("source", e.target.value)} placeholder="Name your source, or label a fictional example" /></div>
        <div><Label htmlFor="estimate-date">Valuation date</Label><Input id="estimate-date" className="mt-2" type="date" required value={input.valuationDate} onChange={e => change("valuationDate", e.target.value)} /></div>
      </div>
      <p className="text-xs text-muted-foreground">Gold and silver thresholds differ and prices change. Verify the standard, valuation and date with your source; an example note is not a verified nisab.</p>
      <div><Label htmlFor="estimate-hawl">Have the applicable lunar-year (hawl) conditions been met?</Label><select id="estimate-hawl" className="mt-2 w-full rounded-md border border-input bg-background p-2 text-sm" required value={input.hawl} onChange={e => change("hawl", e.target.value)}><option value="">Choose an answer</option>{Object.entries(HAWL).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select><p className="mt-2 text-xs text-muted-foreground">This flow does not track wealth over a lunar year or decide how changes around nisab affect hawl.</p></div>
      <div><Label htmlFor="estimate-complex">Any complex assets or uncertainty about eligibility or deductions?</Label><select id="estimate-complex" className="mt-2 w-full rounded-md border border-input bg-background p-2 text-sm" required value={input.complex} onChange={e => change("complex", e.target.value)}><option value="">Choose an answer</option>{Object.entries(COMPLEX).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></div>
      <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => go(1)}>Back to amounts</Button><Button type="submit">Review my inputs</Button></div>
    </form>}
    {(step === 3 || step === 4) && result && <>
      <dl className="grid gap-x-8 sm:grid-cols-2">
        {AMOUNTS.map(([key, label]) => row(label, money2(Number(input[key])), 1))}
        {row("Nisab standard", STANDARDS[input.standard] ?? "", 2)}
        {row("Nisab threshold (USD)", money2(Number(input.nisab)), 2)}
        {row("Threshold source or example note", input.source, 2)}
        {row("Valuation date", input.valuationDate, 2)}
        {row("Lunar-year conditions", HAWL[input.hawl] ?? "", 2)}
        {row("Complex assets or uncertainty", COMPLEX[input.complex] ?? "", 2)}
      </dl>
      <div className="my-5 rounded-xl bg-secondary/60 p-4 text-sm leading-relaxed">
        <p>Assets {money2(result.assets)} − supplied deductible liabilities {money2(result.liabilities)} = net qualifying wealth {money2(result.net)} (minimum zero).</p>
        <p className="mt-2">Assumed rate: 2.5% for a lunar year. Nisab comparison: net wealth {result.aboveNisab ? "meets or exceeds" : "is below"} your supplied {money2(Number(input.nisab))} threshold. When applicable, the rate applies to all net qualifying wealth, not just the excess above nisab; the final amount is rounded to cents.</p>
      </div>
      {step === 3 && <div className="space-y-4">
        <label className="flex items-start gap-3 text-sm"><input className="mt-1 size-4 shrink-0 accent-primary" type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)} />I have reviewed every input and understand this is an educational estimate, not a personal ruling.</label>
        <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => go(2)}>Back to assumptions</Button><Button disabled={!reviewed} onClick={() => go(4)}>Show educational estimate</Button></div>
      </div>}
      {step === 4 && <div role="status" className="space-y-4">
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-5">
          <h4 className="font-bold">{result.needsGuidance ? "Scholar guidance needed — estimate withheld" : "Illustrative amount under your assumptions"}</h4>
          {result.estimate !== null && <p className="my-2 text-3xl font-extrabold text-primary">{money2(result.estimate)}</p>}
          <p className="mt-2 text-sm leading-relaxed">{result.needsGuidance ? "Your hawl answer or asset uncertainty prevents this simplified flow from giving an estimate. This does not mean no zakah is due." : result.aboveNisab ? `${money2(result.net)} × 2.5% = ${money2(result.estimate ?? 0)}. This is not a declaration of what you personally owe.` : "Your net wealth is below the nisab you entered, so this model gives zero. This does not establish that you are exempt from zakah."}</p>
        </div>
        <div className="text-sm leading-relaxed"><h4 className="font-bold">Discuss your circumstances with a qualified scholar</h4><p className="mt-2">Bring this input review, your valuation source and date, ownership details, wealth history through the lunar year, asset types and liabilities. Ask which nisab standard and deductions apply, how your hawl is assessed, and who is eligible to receive your zakah. Do not rely on this estimate as a personal ruling.</p></div>
        <p className="text-sm">Nothing has been deducted from your SmartSave balance, recorded as giving, or donated.</p>
        <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => go(3)}>Review inputs again</Button><Button variant="outline" onClick={() => { setInput({ ...emptyZakahInputs }); setReviewed(false); go(0); }}>Clear and start again</Button></div>
      </div>}
    </>}
    {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
    <p className="mt-6 text-xs leading-relaxed text-muted-foreground">Learning reference: <a className="underline" href="https://islamic-relief.org/zakat-calculator/" target="_blank" rel="noreferrer">Islamic Relief: monetary-wealth calculation and nisab</a>. This reference is not an endorsement of SmartSave or a substitute for a qualified scholar.</p>
  </section>;
}
