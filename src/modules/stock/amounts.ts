// Quantities travel as canonical decimal strings and are computed as scaled BigInt (3 places).
import { formatAmount, parseAmount } from "@/modules/orders/money";
export function parseSigned(canonical: string, scale: number): bigint {
  const negative = canonical.startsWith("-");
  const value = parseAmount(negative ? canonical.slice(1) : canonical, scale) ?? 0n;
  return negative ? -value : value;
}
const trim = (text: string) => (text.includes(",") ? text.replace(/,?0+$/, "") : text);
export const qtyText = (canonical: string) => trim(formatAmount(parseSigned(canonical, 3), 3));
export const qtyUnits = (units: bigint) => trim(formatAmount(units, 3));
export function costText(canonical: string) {
  const text = formatAmount(parseSigned(canonical, 4), 4);
  return `R$ ${text.replace(/0{1,2}$/, "")}`;
}
/** Physical count minus system balance; null while the product has not been counted. */
export function countDifference(counted: string, system: string): bigint | null {
  if (counted.trim() === "") return null;
  const value = parseAmount(counted, 3);
  return value === null ? null : value - parseSigned(system, 3);
}
export const signedQty = (units: bigint) => `${units > 0n ? "+" : ""}${qtyUnits(units)}`;
export const dateTimeText = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";
