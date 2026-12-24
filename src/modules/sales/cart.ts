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
  /** Unit price charged: the one the server resolved, unless the seller may change prices. */
  preco_venda: string;
  quantidade: string;
  /** Price the server resolved for this customer and quantity, when it differs from the charged one. */
  preco_tabela?: string;
  preco_justificativa?: string;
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
/** What the server answered for a line; `preco` is null when the product cannot be sold. */
export type LineQuote = {
  produto_id: string;
  quantidade?: string;
  situacao: string;
  mensagem: string;
  preco: string | null;
  origem?: string;
};
const quoteOf = (quotes: readonly LineQuote[], line: CartItem) =>
  quotes.find(
    (item) =>
      item.produto_id === line.produto_id &&
      quantity(item.quantidade ?? "") === quantity(line.quantidade),
  );
/** Applies the prices the server resolved; a price typed by an authorised seller is kept. */
export function applyQuotes(draft: Draft, quotes: readonly LineQuote[]): Draft {
  let changed = false;
  const itens = draft.itens.map((line) => {
    const price = quoteOf(quotes, line)?.preco;
    if (!price) return line;
    if (line.preco_tabela !== undefined) {
      if (line.preco_tabela === price) return line;
      changed = true;
      return { ...line, preco_tabela: price };
    }
    if (parseAmount(line.preco_venda, 2) === parseAmount(price, 2)) return line;
    changed = true;
    return { ...line, preco_venda: price };
  });
  return changed ? { ...draft, itens } : draft;
}
/** Price typed by a seller who may change prices; typing the table price goes back to it. */
export const setPrice = (draft: Draft, id: string, value: string): Draft => ({
  ...draft,
  itens: draft.itens.map((line) =>
    line.produto_id === id
      ? { ...line, preco_tabela: line.preco_tabela ?? line.preco_venda, preco_venda: value }
      : line,
  ),
});
export const resetPrice = (draft: Draft, id: string): Draft => ({
  ...draft,
  itens: draft.itens.map((line) => {
    if (line.produto_id !== id || line.preco_tabela === undefined) return line;
    const { preco_tabela, preco_justificativa: _reason, ...rest } = line;
    return { ...rest, preco_venda: preco_tabela };
  }),
});
export const setReason = (draft: Draft, id: string, value: string): Draft => ({
  ...draft,
  itens: draft.itens.map((line) =>
    line.produto_id === id ? { ...line, preco_justificativa: value } : line,
  ),
});
export const isManual = (line: CartItem) =>
  line.preco_tabela !== undefined &&
  parseAmount(line.preco_venda, 2) !== parseAmount(line.preco_tabela, 2);
/** Why the server's answer does not let the cart be sent; "" when every line has a valid price. */
export function quoteIssue(draft: Draft, quotes: readonly LineQuote[]) {
  for (const line of draft.itens) {
    const quote = quoteOf(quotes, line);
    if (quote && quote.situacao !== "ok") return `${line.descricao}: ${quote.mensagem}`;
    if (
      isManual(line) &&
      quote?.origem !== "cadastro" &&
      (line.preco_justificativa ?? "").trim().length < 5
    )
      return `Informe a justificativa do preço de "${line.descricao}".`;
  }
  return "";
}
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
  // Prices below the table count as discount against the profile limit, as in the database.
  const cut = draft.itens.reduce<bigint>((sum, line, index) => {
    const amount = quantity(line.quantidade);
    const table = line.preco_tabela === undefined ? null : parseAmount(line.preco_tabela, 2);
    if (amount === null || table === null) return sum;
    const less = itemSubtotal(amount, table, 0n, 0n) - (subtotals[index] ?? 0n);
    return less > 0n ? sum + less : sum;
  }, 0n);
  return { subtotals, total, discount, cut, net: total - (discount ?? 0n) };
}
/** Discount as a percentage of the items total, with 2 decimal places (as text). */
export function discountPercent(total: bigint, discount: bigint) {
  if (total <= 0n) return "0";
  const hundredths = (discount * 10000n + total / 2n) / total;
  return toCanonical(hundredths, 2).replace(/\.?0+$/, "").replace(".", ",") || "0";
}
export type DiscountRules = {
  permitir_desconto: boolean;
  limite_desconto: number | null;
  /** "autorizar" accepts a discount above the limit, which then waits for the office. */
  acima_limite?: "bloquear" | "autorizar";
};
/** Whether the discount (including prices below the table) passes the seller's limit. */
export function aboveLimit(draft: Draft, rules: DiscountRules) {
  const { total, discount, cut } = draftTotals(draft);
  const less = (discount ?? 0n) + cut;
  const gross = total + cut;
  if (rules.limite_desconto === null || less <= 0n || gross <= 0n) return false;
  // Same comparison the database makes: percentage rounded to 2 places against the limit.
  return (less * 10000n + gross / 2n) / gross > BigInt(Math.round(rules.limite_desconto * 100));
}
/** Why the cart cannot be sent, in the seller's words; "" when it can. */
export function draftIssue(draft: Draft, rules: DiscountRules) {
  if (!draft.cliente) return "Selecione o cliente.";
  if (!draft.itens.length) return "Adicione ao menos um produto.";
  for (const line of draft.itens) {
    const amount = quantity(line.quantidade);
    if (amount === null || amount <= 0n) return `Informe a quantidade de "${line.descricao}".`;
    if (parseAmount(line.preco_venda, 2) === null) return `Informe o preço de "${line.descricao}".`;
  }
  const { total, discount, cut } = draftTotals(draft);
  if (discount === null) return "Informe o desconto em reais, com até 2 casas decimais.";
  if (discount > 0n) {
    if (!rules.permitir_desconto) return "A empresa não permite desconto nos pedidos.";
    if (discount > total) return "O desconto não pode ser maior que o total dos itens.";
  }
  if (rules.acima_limite !== "autorizar" && aboveLimit(draft, rules))
    return `O desconto de ${discountPercent(total + cut, discount + cut)}% passa do seu limite de ${String(rules.limite_desconto).replace(".", ",")}%. Peça a um responsável para lançar este pedido.`;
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
      preco_manual: isManual(line),
      preco_justificativa: isManual(line) ? (line.preco_justificativa ?? "") : "",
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
          ...(typeof line["preco_tabela"] === "string"
            ? {
                preco_tabela: line["preco_tabela"],
                preco_justificativa: text(line["preco_justificativa"]).slice(0, 300),
              }
            : {}),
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
