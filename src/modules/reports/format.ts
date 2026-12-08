import { addDays, dateText, formatAmount, formatMoney } from "@/modules/orders/money";
import { parseSigned, qtyText } from "@/modules/stock/amounts";
import type { Column, Visao } from "./config";
export type Row = Record<string, string | null>;
export function periodText(start: string, visao: Visao) {
  const [year = "", month = "", day = ""] = start.slice(0, 10).split("-");
  if (visao === "month") return `${month}/${year}`;
  if (visao === "day") return `${day}/${month}/${year}`;
  const end = addDays(start.slice(0, 10), 6).split("-");
  return `${day}/${month} a ${end[2]}/${end[1]}/${end[0]}`;
}
export const percentText = (value: string) => `${formatAmount(parseSigned(value, 2), 2)}%`;
export const moneyValue = (value: string) => formatMoney(parseSigned(value, 2));
/** Text shown for a value, on screen and in the PDF. */
export function cellText(column: Column, value: string | null | undefined, visao: Visao) {
  if (value == null || value === "")
    return column.type === "enum" ? (column.labels?.[""] ?? "—") : "—";
  switch (column.type) {
    case "money":
      return moneyValue(value);
    case "qty":
      return qtyText(value);
    case "percent":
      return percentText(value);
    case "date":
      return dateText(value);
    case "period":
      return periodText(value, visao);
    case "enum":
      return column.labels?.[value] ?? value;
    default:
      return value;
  }
}
export const numeric = (column: Column) =>
  column.type === "money" ||
  column.type === "qty" ||
  column.type === "percent" ||
  column.type === "int";
/** Shortest view that keeps a readable number of periods. */
export function autoVisao(de: string, ate: string): Visao {
  const days = (Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000;
  return days <= 31 ? "day" : days <= 120 ? "week" : "month";
}
