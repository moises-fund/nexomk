// Exact money math for the finance screens: canonical decimal strings in, BigInt cents inside.
import { addDays, formatMoney, parseAmount } from "@/modules/orders/money";
import { parseSigned } from "@/modules/stock/amounts";
import type { FlowView } from "./config";
export const cents = (canonical: string) => parseSigned(canonical, 2);
export const signedMoney = (canonical: string | null) =>
  canonical == null ? "—" : formatMoney(cents(canonical));
export type SettleInput = {
  saldo: string;
  valor: string;
  juros: string;
  multa: string;
  desconto: string;
};
export type SettleResult =
  { ok: true; cash: bigint; remaining: bigint; full: boolean } | { ok: false; message: string };
const optional = (text: string) => (text.trim() === "" ? 0n : parseAmount(text, 2));
/**
 * Settlement rule (same as the database): the settled value reduces the installment balance;
 * the money that moves is settled value + interest + fine − discount and must be positive.
 */
export function settlementTotals(input: SettleInput): SettleResult {
  const balance = cents(input.saldo);
  const value = parseAmount(input.valor, 2);
  const interest = optional(input.juros);
  const fine = optional(input.multa);
  const discount = optional(input.desconto);
  if (value === null || interest === null || fine === null || discount === null)
    return { ok: false, message: "Informe valores com até 2 casas decimais." };
  if (value <= 0n) return { ok: false, message: "O valor baixado deve ser maior que zero." };
  if (value > balance)
    return { ok: false, message: "O valor baixado é maior que o saldo da parcela." };
  const cash = value + interest + fine - discount;
  if (cash <= 0n) return { ok: false, message: "O desconto não pode zerar o valor do movimento." };
  const remaining = balance - value;
  return { ok: true, cash, remaining, full: remaining === 0n };
}
export type FlowPeriod = {
  inicio: string;
  entradas: string;
  saidas: string;
  previsto_entradas: string;
  previsto_saidas: string;
};
/** Running balances: realized uses only posted movements; projected also adds what is still open. */
export function cashFlowRows(openingBalance: string, periods: readonly FlowPeriod[]) {
  let realized = cents(openingBalance);
  let projected = realized;
  const totals = { entradas: 0n, saidas: 0n, previstoEntradas: 0n, previstoSaidas: 0n };
  const rows = periods.map((period) => {
    const entradas = cents(period.entradas);
    const saidas = cents(period.saidas);
    const previstoEntradas = cents(period.previsto_entradas);
    const previstoSaidas = cents(period.previsto_saidas);
    realized += entradas - saidas;
    projected += entradas - saidas + previstoEntradas - previstoSaidas;
    totals.entradas += entradas;
    totals.saidas += saidas;
    totals.previstoEntradas += previstoEntradas;
    totals.previstoSaidas += previstoSaidas;
    return {
      inicio: period.inicio,
      entradas,
      saidas,
      previstoEntradas,
      previstoSaidas,
      saldoRealizado: realized,
      saldoProjetado: projected,
    };
  });
  return { rows, totals, opening: cents(openingBalance), realized, projected };
}
const br = (date: string) => {
  const [year = "", month = "", day = ""] = date.split("-");
  return { year, month, day };
};
export function periodLabel(start: string, view: FlowView) {
  const from = br(start);
  if (view === "mensal") return `${from.month}/${from.year}`;
  if (view === "diaria") return `${from.day}/${from.month}/${from.year}`;
  const to = br(addDays(start, 6));
  return `${from.day}/${from.month} a ${to.day}/${to.month}/${to.year}`;
}
/** First and last day of the month of the given ISO date. */
export function monthRange(today: string) {
  const [year = 1970, month = 1] = today.split("-").map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const prefix = `${year}-${String(month).padStart(2, "0")}`;
  return { de: `${prefix}-01`, ate: `${prefix}-${String(last).padStart(2, "0")}` };
}
export type CategoryNode = {
  id: string;
  nome: string;
  tipo: string;
  categoria_pai_id: string | null;
  status: string;
};
/** Orders categories as a tree (parents before children) with depth and full path. */
export function categoryTree<T extends CategoryNode>(list: readonly T[]) {
  const children = new Map<string | null, T[]>();
  const ids = new Set(list.map((item) => item.id));
  for (const item of list) {
    const parent =
      item.categoria_pai_id && ids.has(item.categoria_pai_id) ? item.categoria_pai_id : null;
    children.set(parent, [...(children.get(parent) ?? []), item]);
  }
  const ordered: (T & { depth: number; path: string })[] = [];
  const visit = (parent: string | null, depth: number, prefix: string) => {
    const items = [...(children.get(parent) ?? [])].sort((a, b) =>
      a.nome.localeCompare(b.nome, "pt-BR"),
    );
    for (const item of items) {
      const path = prefix ? `${prefix} › ${item.nome}` : item.nome;
      ordered.push({ ...item, depth, path });
      if (depth < 20) visit(item.id, depth + 1, path);
    }
  };
  visit(null, 0, "");
  return ordered;
}
/** Ids of a category and all its descendants (a category cannot become its own ancestor). */
export function categoryDescendants(list: readonly CategoryNode[], id: string) {
  const found = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const item of list)
      if (item.categoria_pai_id && found.has(item.categoria_pai_id) && !found.has(item.id)) {
        found.add(item.id);
        grew = true;
      }
  }
  return found;
}
