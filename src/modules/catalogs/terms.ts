// Customer payment term: days after the order date, one per installment,
// stored normalized as "30/60/90" ("0" means à vista, "" means no term).
export const maxTermInstallments = 24;
/** Normalizes what the user typed; null when it is not a valid term. */
export function normalizeTerm(input: string): string | null {
  const text = input.trim();
  if (!text) return "";
  if (!/^\d{1,3}(\s*[/,;\s]\s*\d{1,3})*$/.test(text)) return null;
  const days = text.split(/[/,;\s]+/).map(Number);
  if (days.length > maxTermInstallments) return null;
  for (let index = 1; index < days.length; index++)
    if ((days[index] ?? 0) <= (days[index - 1] ?? 0)) return null;
  return days.join("/");
}
export const termDays = (term: string) => (term ? term.split("/").map(Number) : []);
export function termLabel(term: string) {
  const days = termDays(term);
  if (!days.length) return "";
  if (days.length === 1) return days[0] === 0 ? "À vista" : `${days[0]} dias`;
  return `${term} dias`;
}
