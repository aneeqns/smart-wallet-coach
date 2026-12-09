/** Educational monetary-wealth model only; never establishes a personal obligation. */
export interface ZakahInputs {
  cash: string;
  savings: string;
  other: string;
  liabilities: string;
  nisab: string;
  standard: string;
  source: string;
  valuationDate: string;
  hawl: string;
  complex: string;
}
export const emptyZakahInputs: ZakahInputs = {
  cash: "", savings: "", other: "", liabilities: "", nisab: "", standard: "", source: "", valuationDate: "", hawl: "", complex: "",
};
export function amountCents(value: string): number | null {
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) return null;
  const cents = Math.round(Number(value) * 100);
  return Number.isSafeInteger(cents) && cents <= 1_000_000_000_000 ? cents : null;
}
export function amountsValid(input: ZakahInputs): boolean {
  return [input.cash, input.savings, input.other, input.liabilities].every(v => amountCents(v) !== null);
}
export function assumptionsValid(input: ZakahInputs): boolean {
  const nisab = amountCents(input.nisab);
  const date = new Date(`${input.valuationDate}T00:00:00Z`);
  return nisab !== null && nisab > 0 && ["gold", "silver", "scholar"].includes(input.standard)
    && input.source.trim().length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(input.valuationDate)
    && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === input.valuationDate
    && ["yes", "no", "unsure"].includes(input.hawl) && ["no", "yes", "unsure"].includes(input.complex);
}
export function estimateZakah(input: ZakahInputs) {
  if (!amountsValid(input) || !assumptionsValid(input)) return null;
  const assetsCents = (amountCents(input.cash) ?? 0) + (amountCents(input.savings) ?? 0) + (amountCents(input.other) ?? 0);
  const liabilitiesCents = amountCents(input.liabilities) ?? 0;
  const netCents = Math.max(0, assetsCents - liabilitiesCents);
  const aboveNisab = netCents >= (amountCents(input.nisab) ?? 0);
  const needsGuidance = input.hawl !== "yes" || input.complex !== "no";
  return { assets: assetsCents / 100, liabilities: liabilitiesCents / 100, net: netCents / 100, aboveNisab,
    needsGuidance, estimate: needsGuidance ? null : aboveNisab ? Math.round(netCents / 40) / 100 : 0 };
}
