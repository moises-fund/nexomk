import type { DashboardPeriod } from "./validation";
const pad = (value: number) => String(value).padStart(2, "0");
export const periodLabels: Record<DashboardPeriod, string> = {
  mes: "Este mês",
  anterior: "Mês anterior",
  ano: "Este ano",
};
/** First and last day of the dashboard period that contains (or precedes) the given ISO date. */
export function periodRange(period: DashboardPeriod, today: string) {
  const [year = 1970, month = 1] = today.split("-").map(Number);
  if (period === "ano") return { de: `${year}-01-01`, ate: `${year}-12-31` };
  const index = year * 12 + (month - 1) - (period === "anterior" ? 1 : 0);
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { de: `${y}-${pad(m)}-01`, ate: `${y}-${pad(m)}-${pad(last)}` };
}
