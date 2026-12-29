const nf = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** 18500 fils becomes "185.00". */
export const amount = (fils: number) => nf.format(fils / 100);
export const aed = (fils: number) => "AED " + amount(fils);
/** "1,250.5" becomes 125050. Empty or invalid input becomes null, never 0. */
export function toFils(text: string): number | null {
  const t = text.replace(/[,\s]|AED/gi, "");
  return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null;
}
