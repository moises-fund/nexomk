// Cart of the order being assembled on the phone. Money and quantities use the same exact
// arithmetic as the ERP order (BigInt); the database recomputes and validates everything.
import {
  addDays,
  buildInstallments,
  buildTermInstallments,
  itemSubtotal,
  parseAmount,
  toCanonical,
} from "@/modules/orders/money";
import { termDays, termLabel } from "@/modules/catalogs/terms";
import type { PaymentMode } from "./config";
export type CartItem = {
  produto_id: string;
  codigo: string;
  descricao: string;
  unidade: string;
  /** Sale price from the registry at the time it was added; never edited by the seller. */
  preco_venda: string;
  quantidade: string;
};
export type CartClient = { id: string; nome: string; prazo: string };
export type Draft = {
  /** Idempotency key: the same key is sent on every retry of this order. */
  chave: string;
  cliente: CartClient | null;
  itens: CartItem[];
  desconto: string;
  pagamento: PaymentMode;
  parcelas: number;
  forma: string;
  observacoes: string;
  etapa: number;
};
export const emptyDraft = (chave: string, observacoes = ""): Draft => ({
  chave,
  cliente: null,
  itens: [],
  desconto: "",
  pagamento: "avista",
  parcelas: 2,
  forma: "",
  observacoes,
  etapa: 0,
});
export const hasContent = (draft: Draft) => !!draft.cliente || draft.itens.length > 0;
const quantity = (value: string) => parseAmount(value, 3);
/** Adds a product or increases the quantity of the line that already has it. */
export function addItem(draft: Draft, item: Omit<CartItem, "quantidade">, amount = "1"): Draft {
  const add = quantity(amount) ?? 1000n;
  const found = draft.itens.find((line) => line.produto_id === item.produto_id);
  if (!found) return { ...draft, itens: [...draft.itens, { ...item, quantidade: amount }] };
  const total = (quantity(found.quantidade) ?? 0n) + add;
  return setQuantity(draft, item.produto_id, toCanonical(total, 3).replace(/\.?0+$/, ""));
}
export const setQuantity = (draft: Draft, id: string, value: string): Draft => ({
  ...draft,
  itens: draft.itens.map((line) => (line.produto_id === id ? { ...line, quantidade: value } : line)),
});
export const removeItem = (draft: Draft, id: string): Draft => ({
  ...draft,
  itens: draft.itens.filter((line) => line.produto_id !== id),
});
/** Steps a quantity by whole units, never below zero. */
export function stepQuantity(value: string, delta: number) {
  const next = (quantity(value) ?? 0n) + BigInt(delta) * 1000n;
  return toCanonical(next < 0n ? 0n : next, 3).replace(/\.?0+$/, "").replace(".", ",") || "0";
}
export function draftTotals(draft: Draft) {
  const subtotals = draft.itens.map((line) => {
    const amount = quantity(line.quantidade);
    const price = parseAmount(line.preco_venda, 2);
    return amount === null || price === null ? null : itemSubtotal(amount, price, 0n, 0n);
  });
  const total = subtotals.reduce<bigint>((sum, value) => sum + (value ?? 0n), 0n);
  const discount = parseAmount(draft.desconto || "0", 2);
  return { subtotals, total, discount, net: total - (discount ?? 0n) };
}
/** Discount as a percentage of the items total, with 2 decimal places (as text). */
export function discountPercent(total: bigint, discount: bigint) {
  if (total <= 0n) return "0";
  const hundredths = (discount * 10000n + total / 2n) / total;
  return toCanonical(hundredths, 2).replace(/\.?0+$/, "").replace(".", ",") || "0";
}
export type DiscountRules = { permitir_desconto: boolean; limite_desconto: number | null };
/** Why the cart cannot be sent, in the seller's words; "" when it can. */
export function draftIssue(draft: Draft, rules: DiscountRules) {
  if (!draft.cliente) return "Selecione o cliente.";
  if (!draft.itens.length) return "Adicione ao menos um produto.";
  for (const line of draft.itens) {
    const amount = quantity(line.quantidade);
    if (amount === null || amount <= 0n) return `Informe a quantidade de "${line.descricao}".`;
  }
  const { total, discount } = draftTotals(draft);
  if (discount === null) return "Informe o desconto em reais, com até 2 casas decimais.";
  if (discount > 0n) {
    if (!rules.permitir_desconto) return "A empresa não permite desconto nos pedidos.";
    if (discount > total) return "O desconto não pode ser maior que o total dos itens.";
    if (rules.limite_desconto !== null) {
      // Same comparison the database makes: percentage rounded to 2 places against the limit.
      const hundredths = (discount * 10000n + total / 2n) / total;
      if (hundredths > BigInt(Math.round(rules.limite_desconto * 100)))
        return `O desconto de ${discountPercent(total, discount)}% passa do seu limite de ${String(rules.limite_desconto).replace(".", ",")}%. Peça a um responsável para lançar este pedido.`;
    }
  }
  if (draft.pagamento === "prazo" && !termDays(draft.cliente.prazo).length)
    return "Este cliente não tem prazo de pagamento cadastrado.";
  if (draft.pagamento === "parcelado" && !(draft.parcelas >= 2 && draft.parcelas <= 12))
    return "Informe de 2 a 12 parcelas.";
  return "";
}
/** Installments of the cart: due dates count from the order date decided by the server day. */
export function draftInstallments(draft: Draft, today: string) {
  const { net } = draftTotals(draft);
  if (net <= 0n) return [];
  if (draft.pagamento === "prazo" && draft.cliente)
    return buildTermInstallments(net, today, termDays(draft.cliente.prazo));
  if (draft.pagamento === "parcelado")
    return buildInstallments(net, draft.parcelas, addDays(today, 30), "30");
  return buildInstallments(net, 1, today, "30");
}
export function paymentLabel(draft: Draft) {
  if (draft.pagamento === "prazo" && draft.cliente) return termLabel(draft.cliente.prazo);
  if (draft.pagamento === "parcelado") return `${draft.parcelas}x (30 dias entre as parcelas)`;
  return "À vista";
}
/** What is sent to the server; it matches the ERP order payload, so the same save applies. */
export function draftPayload(draft: Draft, today: string) {
  const { discount } = draftTotals(draft);
  return {
    parceiro_id: draft.cliente?.id ?? "",
    parceiro_origem: "clientes" as const,
    data_pedido: today,
    previsao_entrega: "",
    condicao_pagamento: paymentLabel(draft),
    observacoes: draft.observacoes,
    desconto: toCanonical(discount ?? 0n, 2),
    acrescimo: "0",
    itens: draft.itens.map((line) => ({
      produto_id: line.produto_id,
      quantidade: line.quantidade,
      preco_unitario: line.preco_venda,
      desconto: "0",
      acrescimo: "0",
    })),
    parcelas: draftInstallments(draft, today).map((parcel) => ({
      ...parcel,
      forma_pagamento_id: draft.forma,
    })),
  };
}
const text = (value: unknown, fallback = "") => (typeof value === "string" ? value : fallback);
/** Reads a stored draft; anything unexpected is discarded instead of trusted. */
export function parseDraft(raw: string | null): Draft | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    const key = text(data["chave"]);
    if (!/^[0-9a-f-]{36}$/i.test(key) || !Array.isArray(data["itens"])) return null;
    const client = data["cliente"] as Record<string, unknown> | null;
    const mode = text(data["pagamento"]);
    return {
      chave: key,
      cliente:
        client && text(client["id"])
          ? { id: text(client["id"]), nome: text(client["nome"]), prazo: text(client["prazo"]) }
          : null,
      itens: (data["itens"] as Record<string, unknown>[])
        .filter((line) => line && text(line["produto_id"]))
        .slice(0, 200)
        .map((line) => ({
          produto_id: text(line["produto_id"]),
          codigo: text(line["codigo"]),
          descricao: text(line["descricao"]),
          unidade: text(line["unidade"]),
          preco_venda: text(line["preco_venda"], "0"),
          quantidade: text(line["quantidade"], "1"),
        })),
      desconto: text(data["desconto"]),
      pagamento: mode === "prazo" || mode === "parcelado" ? mode : "avista",
      parcelas: Number.isInteger(data["parcelas"]) ? (data["parcelas"] as number) : 2,
      forma: text(data["forma"]),
      observacoes: text(data["observacoes"]).slice(0, 4000),
      etapa: Math.min(Math.max(Number(data["etapa"]) || 0, 0), 4),
    };
  } catch {
    return null;
  }
}
export const draftKey = (userId: string, companyId: string) =>
  `nexo-vendas-rascunho:${userId}:${companyId}`;
/** Removes every stored cart of this browser (used when signing out). */
export function clearDrafts() {
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith("nexo-vendas-rascunho:")) localStorage.removeItem(key);
  } catch {
    /* storage unavailable */
  }
}
