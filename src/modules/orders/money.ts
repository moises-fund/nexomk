// Exact decimal arithmetic for order values. Amounts are handled as scaled
// integers (BigInt) and travel as canonical decimal strings, never as floats.
const power = (scale: number) => 10n ** BigInt(scale);
export function parseAmount(input: string, scale: number): bigint | null {
  let text = input.trim().replace(/\s/g, "");
  if (text.includes(",")) text = text.replace(/\./g, "").replace(",", ".");
  if (!new RegExp(`^\\d{1,12}(\\.\\d{0,${scale}})?$`).test(text)) return null;
  const [whole = "0", fraction = ""] = text.split(".");
  return BigInt(whole) * power(scale) + BigInt(fraction.padEnd(scale, "0"));
}
export function toCanonical(units: bigint, scale: number) {
  const negative = units < 0n;
  const digits = (negative ? -units : units).toString().padStart(scale + 1, "0");
  return `${negative ? "-" : ""}${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
}
export function formatAmount(units: bigint, scale: number) {
  const negative = units < 0n;
  const digits = (negative ? -units : units).toString().padStart(scale + 1, "0");
  const whole = digits.slice(0, -scale).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negative ? "-" : ""}${whole},${digits.slice(-scale)}`;
}
export const formatMoney = (cents: bigint) => `R$ ${formatAmount(cents, 2)}`;
export const moneyText = (canonical: string) => formatMoney(parseAmount(canonical, 2) ?? 0n);
export function quantityText(canonical: string) {
  const text = formatAmount(parseAmount(canonical, 3) ?? 0n, 3);
  return text.replace(/,?0+$/, "");
}
export const inputText = (canonical: string) => canonical.replace(".", ",");
/** round(quantity × price, 2) − discount + increase, rounding half up like PostgreSQL. */
export function itemSubtotal(quantity: bigint, price: bigint, discount: bigint, increase: bigint) {
  return (quantity * price + 500n) / 1000n - discount + increase;
}
export type TotalsInput = {
  desconto: string;
  acrescimo: string;
  itens: { quantidade: string; preco_unitario: string; desconto: string; acrescimo: string }[];
  parcelas: { valor: string }[];
};
export function orderTotals(input: TotalsInput) {
  const subtotals = input.itens.map((item) => {
    const quantity = parseAmount(item.quantidade, 3);
    const price = parseAmount(item.preco_unitario, 2);
    const discount = parseAmount(item.desconto || "0", 2);
    const increase = parseAmount(item.acrescimo || "0", 2);
    return quantity === null || price === null || discount === null || increase === null
      ? null
      : itemSubtotal(quantity, price, discount, increase);
  });
  const total = subtotals.reduce<bigint>((sum, value) => sum + (value ?? 0n), 0n);
  const discount = parseAmount(input.desconto || "0", 2) ?? 0n;
  const increase = parseAmount(input.acrescimo || "0", 2) ?? 0n;
  const installments = input.parcelas.reduce<bigint>(
    (sum, parcel) => sum + (parseAmount(parcel.valor, 2) ?? 0n),
    0n,
  );
  return { subtotals, total, discount, increase, net: total - discount + increase, installments };
}
/** Splits a value in cents; leftover cents go one by one to the first installments. */
export function splitInstallments(total: bigint, count: number) {
  if (!Number.isInteger(count) || count < 1 || total < 0n) return [];
  const base = total / BigInt(count);
  const rest = total % BigInt(count);
  return Array.from({ length: count }, (_, index) => base + (BigInt(index) < rest ? 1n : 0n));
}
const pad = (value: number) => String(value).padStart(2, "0");
export function addMonths(date: string, months: number) {
  const [year = 1970, month = 1, day = 1] = date.split("-").map(Number);
  const index = year * 12 + (month - 1) + months;
  const nextYear = Math.floor(index / 12);
  const nextMonth = index % 12;
  const last = new Date(Date.UTC(nextYear, nextMonth + 1, 0)).getUTCDate();
  return `${nextYear}-${pad(nextMonth + 1)}-${pad(Math.min(day, last))}`;
}
export function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
export type Interval = "mensal" | "7" | "14" | "15" | "21" | "28" | "30";
export function buildInstallments(
  total: bigint,
  count: number,
  firstDue: string,
  interval: Interval,
) {
  return splitInstallments(total, count).map((value, index) => ({
    vencimento:
      interval === "mensal"
        ? addMonths(firstDue, index)
        : addDays(firstDue, Number(interval) * index),
    valor: toCanonical(value, 2),
  }));
}
/** One installment per term day, due that many days after the order date. */
export function buildTermInstallments(total: bigint, orderDate: string, days: number[]) {
  return splitInstallments(total, days.length).map((value, index) => ({
    vencimento: addDays(orderDate, days[index] ?? 0),
    valor: toCanonical(value, 2),
  }));
}
/** Stock balance after the order (3 decimal places): an entry adds, an exit removes. */
export const stockAfter = (kind: "entrada" | "saida", balance: bigint, quantity: bigint) =>
  kind === "entrada" ? balance + quantity : balance - quantity;
export function dateText(date: string | null) {
  if (!date) return "—";
  const [year = "", month = "", day = ""] = date.slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}
export function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
